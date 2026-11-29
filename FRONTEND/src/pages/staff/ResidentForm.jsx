import { useState } from 'react'
import * as api from '../../api/staff/index.js'
import { useQuery } from '../../lib/staff/useQuery.js'
import { RELATIONSHIPS } from '../../lib/staff/constants.js'
import { fmtDate } from '../../lib/staff/format.js'
import { go, parseHash } from '../../lib/staff/router.js'
import { toast } from '../../lib/staff/toast.js'
import { announceChange } from '../../lib/staff/dataEvents.js'
import { checkPerson, checkRelationship, clean, readPerson } from '../../lib/staff/validators.js'
import { ErrorState, Field, Link, Loading, Modal, PageHeader } from '../../components/staff/ui.jsx'
import { RecordPicker } from '../../components/staff/Picker.jsx'
import { PersonFields, emptyPerson } from '../../components/staff/PersonFields.jsx'
import { describeHousehold } from '../../components/staff/MoveResident.jsx'

const FIX = 'Fix the highlighted fields and try again.'
const LABELS = {
  firstName: 'First name', middleName: 'Middle name', lastName: 'Last name', sex: 'Sex', birthDate: 'Birth date',
  civilStatus: 'Civil status', occupation: 'Occupation', contact: 'Contact number', relationship: 'Relationship',
}
const show = (k, v) => (v === '' || v == null ? '—' : k === 'birthDate' ? fmtDate(v) : String(v))

function RelationshipSelect({ value, onChange, error, current }) {
  const options = current && current !== 'Head' && !RELATIONSHIPS.includes(current) ? [...RELATIONSHIPS, current] : RELATIONSHIPS
  return (
    <Field label="Relationship to the household head" error={error}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select</option>
        {options.map((x) => <option key={x}>{x}</option>)}
      </select>
    </Field>
  )
}

/* ---------------- 2.1.1 / 2.1.2 Register a resident ---------------- */
export function ResidentRegister() {
  const pre = parseHash().params.get('household')
  return pre ? <PreloadHousehold id={pre} /> : <RegisterForm household={null} />
}

// Opened from a household ("Add member"): the household is already chosen.
function PreloadHousehold({ id }) {
  const { data, error } = useQuery('getHousehold', { id })
  if (!data && !error) return <Loading />
  return <RegisterForm household={data ? { ...data, memberCount: data.members.length } : null} />
}

function RegisterForm({ household: initialHousehold }) {
  const [form, setForm] = useState(emptyPerson)
  const [household, setHousehold] = useState(initialHousehold)
  const [relationship, setRelationship] = useState('')
  const [errors, setErrors] = useState({})
  const [formErr, setFormErr] = useState('')
  const [dup, setDup] = useState(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const onChange = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    setDup(null)
    const values = readPerson(form)
    const next = checkPerson(values)
    const relErr = checkRelationship(relationship)
    if (relErr) next.relationship = relErr
    if (!household) next.householdId = 'Select the household this resident belongs to.'
    setErrors(next)
    if (Object.keys(next).length) {
      setFormErr(FIX)
      return
    }
    setFormErr('')
    setBusy(true)
    try {
      const res = await api.createResident({ ...values, householdId: household.id, relationship: clean(relationship) })
      toast(`${res.fullName} registered as ${res.id}.`)
      announceChange()
      setDone(res)
    } catch (err) {
      setErrors(err.fields || {})
      setFormErr(err.message)
      setDup(err.data?.duplicate ?? null)
    }
    setBusy(false)
  }

  function another() {
    setForm(emptyPerson())
    setRelationship('')
    setErrors({})
    setFormErr('')
    setDone(null)
  }

  if (done) {
    return (
      <>
        <PageHeader title="Resident registered" back={{ to: '/residents', label: 'Residents' }} />
        <section className="panel" role="status">
          <h2>{done.fullName}</h2>
          <p>Registered as <strong>{done.id}</strong> in household <strong>{done.householdId}</strong>.</p>
          <div className="row">
            <button className="btn primary" onClick={another}>Register another resident</button>
            <Link to={`/residents?open=${done.id}`} className="btn">View resident</Link>
            <Link to={`/households/${done.householdId}`} className="btn">Open household</Link>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader back={{ to: '/residents', label: 'Residents' }} title="Register resident" sub="Enter the resident’s details and choose their household." />
      <form className="panel form" onSubmit={submit} noValidate>
        {formErr && <p className="note error" role="alert">{formErr}</p>}
        {dup && (
          <p className="note warn" role="alert">
            Already registered: <Link to={`/residents?open=${dup.id}`} className="link">{dup.fullName} ({dup.id})</Link> in household {dup.householdId}.
          </p>
        )}
        <PersonFields form={form} onChange={onChange} errors={errors} />
        <hr className="rule" />
        <RecordPicker
          label="Household"
          query="listHouseholds"
          value={household}
          onChange={setHousehold}
          describe={describeHousehold}
          placeholder="Search by household ID, head, or address"
          error={errors.householdId}
          hint="Not listed yet? Register the household first."
        />
        <RelationshipSelect value={relationship} onChange={setRelationship} error={errors.relationship} />
        <p className="muted small">The household head is set when the household is registered. To register a new head, use Households &gt; Register household.</p>
        <div className="row end">
          <Link to="/residents" className="btn ghost">Cancel</Link>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Register resident'}</button>
        </div>
      </form>
    </>
  )
}

/* ---------------- 2.1.3 Edit a resident ---------------- */
export function ResidentEdit({ id }) {
  const { data: r, error, reload } = useQuery('getResident', { id })
  if (error) return <ErrorState error={error} onRetry={reload} back="/residents" />
  if (!r) return <Loading />
  return (
    <>
      <PageHeader back={{ to: `/residents?open=${id}`, label: r.fullName }} title="Edit resident" sub={`${r.id}. Check the changes before saving.`} />
      {/* A new version means somebody saved first: the form starts again from the latest data. */}
      <EditForm key={r.version} r={r} reload={reload} />
    </>
  )
}

function EditForm({ r, reload }) {
  const [form, setForm] = useState(() => ({
    firstName: r.firstName, middleName: r.middleName, lastName: r.lastName, sex: r.sex, birthDate: r.birthDate,
    civilStatus: r.civilStatus, occupation: r.occupation, contact: r.contact,
  }))
  const [relationship, setRelationship] = useState(r.isHead || r.relationship === 'Head' ? '' : r.relationship)
  const [errors, setErrors] = useState({})
  const [formErr, setFormErr] = useState('')
  const [dup, setDup] = useState(null)
  const [conflict, setConflict] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const onChange = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  function review(e) {
    e.preventDefault()
    setDup(null)
    const values = readPerson(form)
    const next = checkPerson(values)
    const rel = r.isHead ? r.relationship : clean(relationship)
    if (!r.isHead) {
      const relErr = checkRelationship(rel)
      if (relErr) next.relationship = relErr
    }
    setErrors(next)
    if (Object.keys(next).length) {
      setFormErr(FIX)
      return
    }
    setFormErr('')

    const after = { ...values, relationship: rel }
    const changes = Object.keys(LABELS).filter((k) => String(r[k] ?? '') !== String(after[k] ?? '')).map((k) => ({ key: k, from: r[k], to: after[k] }))
    if (!changes.length) {
      toast('There are no changes to save.')
      return
    }
    setConfirm({ values, rel, changes })
  }

  async function save() {
    setBusy(true)
    try {
      await api.updateResident({ id: r.id, version: r.version, ...confirm.values, relationship: confirm.rel })
      toast(`${r.id} saved.`)
      announceChange()
      go(`/residents?open=${r.id}`)
    } catch (err) {
      setConfirm(null)
      setErrors(err.fields || {})
      setFormErr(err.message)
      setConflict(err.data?.conflict ?? null)
      setDup(err.data?.duplicate ?? null)
      toast(err.message, 'error')
      setBusy(false)
    }
  }

  return (
    <>
      <form className="panel form" onSubmit={review} noValidate>
        {conflict ? (
          <div className="note warn" role="alert">
            <strong>This record changed while you were editing.</strong> {formErr}
            <div className="row"><button type="button" className="btn small" onClick={reload}>Load latest version</button></div>
          </div>
        ) : formErr && <p className="note error" role="alert">{formErr}</p>}
        {dup && <p className="note warn" role="alert">Already registered: <Link to={`/residents?open=${dup.id}`} className="link">{dup.fullName} ({dup.id})</Link>.</p>}

        <PersonFields form={form} onChange={onChange} errors={errors} />
        <hr className="rule" />
        <dl className="kv wide">
          <dt>Household</dt>
          <dd>
            <Link to={`/households/${r.householdId}`} className="link">{r.householdId}</Link> · {r.address}
            <div className="muted small">To move this resident to another household, open the resident and choose Change household. To change the address, edit the household.</div>
          </dd>
        </dl>
        {r.isHead ? (
          <p className="muted small">This resident is the household head. To change the head, edit the household.</p>
        ) : (
          <RelationshipSelect value={relationship} onChange={setRelationship} error={errors.relationship} current={r.relationship} />
        )}
        <div className="row end">
          <Link to={`/residents?open=${r.id}`} className="btn ghost">Cancel</Link>
          <button className="btn primary">Review changes</button>
        </div>
      </form>

      {confirm && (
        <Modal
          title="Save these changes?"
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setConfirm(null)} disabled={busy}>Keep editing</button>
              <button className="btn primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
            </>
          }
        >
          <p className="muted">The change is recorded in the resident’s history with your name.</p>
          <ul className="diff">
            {confirm.changes.map((c) => (
              <li key={c.key}><strong>{LABELS[c.key]}</strong><span className="muted">{show(c.key, c.from)}</span><span aria-hidden="true">→</span><strong>{show(c.key, c.to)}</strong></li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  )
}
