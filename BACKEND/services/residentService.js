import { Op } from 'sequelize'
import { Household, Resident, ResidentAudit, sequelize } from '../models/index.js'
import { PUROKS, VERIFICATION_KEYS } from '../config/constants.js'
import { ApiError } from '../utils/ApiError.js'
import { assertFresh } from '../utils/concurrency.js'
import { ageOf, fullName, likePattern, tokens } from '../utils/format.js'
import { nextSerial } from '../utils/idGenerator.js'
import { pageResult, parsePaging } from '../utils/pagination.js'
import {
  PERSON_FIELDS, checkPerson, checkRelationship, checkVerification, clean, diffFields, readPerson,
} from '../utils/validators.js'

export const toResident = (row, hh) => {
  const r = row.get ? row.get({ plain: true }) : row
  return { ...r, fullName: fullName(r), age: ageOf(r.birthDate), purok: hh?.purok, address: hh?.address }
}

// Every word typed must match the first, middle, or last name, the resident ID, or the household ID.
export const nameWhere = (words) =>
  words.map((w) => {
    const like = { [Op.like]: likePattern(w) }
    return { [Op.or]: [{ firstName: like }, { middleName: like }, { lastName: like }, { id: like }, { householdId: like }] }
  })

// 2.1.3 One line in the audit trail. Must run inside the same transaction as the change it records.
export const writeAudit = (transaction, { residentId, action, changes, user }) =>
  ResidentAudit.create(
    { residentId, action, changes: JSON.stringify(changes), userId: user.id, performedBy: user.name, performedAt: new Date() },
    { transaction },
  )

// 2.1.2 Possible duplicate: same first name, last name, and birth date (not case sensitive).
// The middle name is left out on purpose, because it is often missing on one of the two records.
export async function assertNotDuplicate(v, excludeId, transaction) {
  const where = { firstName: v.firstName, lastName: v.lastName, birthDate: v.birthDate }
  if (excludeId) where.id = { [Op.ne]: excludeId }
  const dup = await Resident.findOne({ where, transaction })
  if (!dup) return
  throw new ApiError(
    `${fullName(dup)} (${dup.id}) is already registered with the same name and birth date. Check the existing record before adding another.`,
    409,
    { firstName: 'Possible duplicate record.', lastName: 'Possible duplicate record.', birthDate: 'Possible duplicate record.' },
    { duplicate: { id: dup.id, fullName: fullName(dup), householdId: dup.householdId } },
  )
}

const FIX = 'Fix the highlighted fields and save again.'

/* 2.1.3 / 2.1.2 Paginated list. Search by name, resident ID, or household ID; filter by purok,
   household, or verification status. */
export async function listResidents({ q, purok, householdId, verification, page, pageSize } = {}) {
  const paging = parsePaging({ page, pageSize })
  const and = []

  if (purok) {
    if (!PUROKS.includes(Number(purok))) throw new ApiError('Unknown purok.', 422)
    const ids = (await Household.findAll({ where: { purok: Number(purok) }, attributes: ['id'], raw: true })).map((h) => h.id)
    if (!ids.length) return pageResult([], 0, paging)
    and.push({ householdId: ids })
  }
  if (householdId) and.push({ householdId: clean(householdId) })
  if (verification) {
    if (!VERIFICATION_KEYS.includes(verification)) throw new ApiError('Unknown verification status.', 422)
    and.push({ verificationStatus: verification })
  }
  and.push(...nameWhere(tokens(q)))

  const { count, rows } = await Resident.findAndCountAll({
    where: and.length ? { [Op.and]: and } : {},
    order: [['lastName', 'ASC'], ['firstName', 'ASC'], ['id', 'ASC']],
    limit: paging.pageSize,
    offset: paging.offset,
  })
  const hhs = await Household.findAll({ where: { id: [...new Set(rows.map((r) => r.householdId))] }, raw: true })
  const byId = new Map(hhs.map((h) => [h.id, h]))
  return pageResult(rows.map((r) => toResident(r, byId.get(r.householdId))), count, paging)
}

/* 2.1.3 Single resident. */
export async function getResident({ id }) {
  const r = await Resident.findByPk(id)
  if (!r) throw new ApiError('Resident not found.', 404)
  const hh = await Household.findByPk(r.householdId, { raw: true })
  return { ...toResident(r, hh), isHead: hh?.headId === r.id }
}

/* 2.1.1 / 2.1.2 / 2.2.3 Register a resident in an existing household. */
export async function createResident(body = {}, user) {
  const values = readPerson(body)
  const errors = checkPerson(values)
  const relationship = clean(body.relationship)
  const householdId = clean(body.householdId)
  const relErr = checkRelationship(relationship)
  if (relErr) errors.relationship = relErr
  if (!householdId) errors.householdId = 'Select the household this resident belongs to.'
  if (Object.keys(errors).length) throw new ApiError(FIX, 422, errors)

  return sequelize.transaction(async (transaction) => {
    const hh = await Household.findByPk(householdId, { transaction })
    if (!hh) throw new ApiError(FIX, 422, { householdId: 'This household does not exist.' })
    await assertNotDuplicate(values, null, transaction)

    const id = await nextSerial('RES', Resident, transaction)
    const record = { ...values, id, householdId, relationship, version: 1, createdBy: user.name, createdAt: new Date() }
    await Resident.create(record, { transaction })
    await writeAudit(transaction, {
      residentId: id,
      action: 'create',
      changes: Object.fromEntries([...PERSON_FIELDS, 'householdId', 'relationship'].map((f) => [f, { from: '', to: record[f] }])),
      user,
    })
    return { id, householdId, fullName: fullName(record) }
  })
}

/* 2.1.3 Edit an existing resident. The household is not changed here (see reassignResident). */
export async function updateResident({ id, version, ...body }, user) {
  return sequelize.transaction(async (transaction) => {
    const r = await Resident.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!r) throw new ApiError('Resident not found.', 404)
    assertFresh(r, version, 'This resident record')

    const hh = await Household.findByPk(r.householdId, { transaction })
    const isHead = hh?.headId === r.id // the head's relationship stays "Head"
    const values = readPerson(body)
    const errors = checkPerson(values)
    let relationship = r.relationship
    if (!isHead) {
      relationship = clean(body.relationship)
      const relErr = checkRelationship(relationship)
      if (relErr) errors.relationship = relErr
    }
    if (Object.keys(errors).length) throw new ApiError(FIX, 422, errors)
    await assertNotDuplicate(values, r.id, transaction)

    const next = { ...values, relationship }
    const changes = diffFields(r.get({ plain: true }), next, [...PERSON_FIELDS, 'relationship'])
    if (!Object.keys(changes).length) return { ok: true, changed: false, version: r.version }

    await r.update({ ...next, version: r.version + 1, updatedBy: user.name, updatedAt: new Date() }, { transaction })
    await writeAudit(transaction, { residentId: id, action: 'update', changes, user })
    return { ok: true, changed: true, version: r.version }
  })
}

/* 2.1.2 Record the verification result, the remarks, and who recorded it. */
export async function verifyResident({ id, status, remarks }, user) {
  const v = { status: clean(status), remarks: clean(remarks) }
  const errors = checkVerification(v)
  if (Object.keys(errors).length) throw new ApiError(FIX, 422, errors)

  return sequelize.transaction(async (transaction) => {
    const r = await Resident.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!r) throw new ApiError('Resident not found.', 404)
    const changes = {
      verificationStatus: { from: r.verificationStatus, to: v.status },
      verificationRemarks: { from: r.verificationRemarks, to: v.remarks },
    }
    await r.update({ verificationStatus: v.status, verificationRemarks: v.remarks, verifiedBy: user.name, verifiedAt: new Date() }, { transaction })
    await writeAudit(transaction, { residentId: id, action: 'verify', changes, user })
    return { ok: true, verificationStatus: r.verificationStatus, verifiedBy: r.verifiedBy, verifiedAt: r.verifiedAt }
  })
}

/* 2.2.3 Move a resident to another household (a transfer). */
export async function reassignResident({ id, householdId, relationship, version }, user) {
  const target = clean(householdId)
  const rel = clean(relationship)
  const errors = {}
  if (!target) errors.householdId = 'Select the household to move this resident to.'
  const relErr = checkRelationship(rel)
  if (relErr) errors.relationship = relErr
  if (Object.keys(errors).length) throw new ApiError(FIX, 422, errors)

  return sequelize.transaction(async (transaction) => {
    const r = await Resident.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!r) throw new ApiError('Resident not found.', 404)
    if (version !== undefined && version !== null && version !== '') assertFresh(r, version, 'This resident record')
    if (r.householdId === target) throw new ApiError(FIX, 422, { householdId: 'The resident already belongs to this household.' })

    const to = await Household.findByPk(target, { transaction })
    if (!to) throw new ApiError(FIX, 422, { householdId: 'This household does not exist.' })

    const headed = await Household.findOne({ where: { headId: r.id }, transaction })
    if (headed) {
      throw new ApiError(
        `${fullName(r)} is the head of household ${headed.id}. Choose a new head for that household first (Households > Edit), then move this resident.`,
        422,
        { householdId: 'This resident is the head of their current household.' },
      )
    }

    const changes = {
      householdId: { from: r.householdId, to: target },
      relationship: { from: r.relationship, to: rel },
    }
    await r.update({ householdId: target, relationship: rel, version: r.version + 1, updatedBy: user.name, updatedAt: new Date() }, { transaction })
    await writeAudit(transaction, { residentId: id, action: 'reassign', changes, user })
    return { ok: true, householdId: target, version: r.version }
  })
}

/* 2.1.3 The audit trail of one resident, newest first. */
export async function getHistory({ id }) {
  if (!(await Resident.count({ where: { id } }))) throw new ApiError('Resident not found.', 404)
  const rows = await ResidentAudit.findAll({ where: { residentId: id }, order: [['performedAt', 'DESC'], ['id', 'DESC']], limit: 50 })
  const parse = (text) => {
    try { return JSON.parse(text) } catch { return {} }
  }
  return rows.map((a) => ({ id: a.id, action: a.action, changes: parse(a.changes), performedBy: a.performedBy, performedAt: a.performedAt }))
}
