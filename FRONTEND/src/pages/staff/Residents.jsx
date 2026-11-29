import { useState } from 'react'
import * as api from '../../api/staff/index.js'
import { useQuery } from '../../lib/staff/useQuery.js'
import { PAGE_SIZE, PUROKS, VERIFICATION, VERIFICATION_KEYS, VERIFY_RESULTS } from '../../lib/staff/constants.js'
import { fmtDate, fmtDateTime } from '../../lib/staff/format.js'
import { useAuth } from '../../lib/staff/auth.js'
import { parseHash } from '../../lib/staff/router.js'
import { toast } from '../../lib/staff/toast.js'
import { announceChange } from '../../lib/staff/dataEvents.js'
import { checkVerification, clean } from '../../lib/staff/validators.js'
import { Empty, ErrorState, Field, Icon, Link, Loading, Modal, PageHeader, Pagination, SearchBox, VerificationBadge } from '../../components/staff/ui.jsx'
import { MoveResidentModal } from '../../components/staff/MoveResident.jsx'

/* 2.1.3 / 2.1.2 Resident records: list with pagination, search, and filters. Details open in a window.
   The Secretary sees the same list read-only; the BHW also gets register, edit, verify, and move. */
export default function Residents() {
  const { can } = useAuth()
  const params = parseHash().params
  const [filters, setFilters] = useState({ q: '', purok: '', verification: params.get('verification') || '', householdId: params.get('household') || '' })
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(params.get('open'))
  const { data, error, loading, reload } = useQuery('listResidents', { ...filters, page, pageSize: PAGE_SIZE })
  const change = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: e.target.value }))
    setPage(1)
  }
  const clear = () => {
    setFilters({ q: '', purok: '', verification: '', householdId: '' })
    setPage(1)
  }
  const active = filters.q || filters.purok || filters.verification || filters.householdId
  const readOnly = !can('resident:edit')

  return (
    <>
      <PageHeader
        title="Residents"
        sub={readOnly ? 'Registered residents of the barangay. Records are read-only here.' : 'Register, search, and update the barangay’s residents.'}
        actions={can('resident:create') && <Link to="/residents/new" className="btn primary"><Icon name="plus" size={16} /> Register resident</Link>}
      />
      <div className="toolbar">
        <SearchBox label="Search residents" placeholder="Search by name, resident ID, or household" value={filters.q} onChange={change('q')} />
        <label className="field compact">
          <span className="field-label">Purok</span>
          <select value={filters.purok} onChange={change('purok')}>
            <option value="">All puroks</option>
            {PUROKS.map((p) => <option key={p} value={p}>Purok {p}</option>)}
          </select>
        </label>
        <label className="field compact">
          <span className="field-label">Verification</span>
          <select value={filters.verification} onChange={change('verification')}>
            <option value="">All</option>
            {VERIFICATION_KEYS.map((k) => <option key={k} value={k}>{VERIFICATION[k].label}</option>)}
          </select>
        </label>
        {active && <button className="btn ghost" onClick={clear}>Clear filters</button>}
      </div>
      {filters.householdId && <p className="note">Showing the members of household <strong>{filters.householdId}</strong>. <Link to={`/households/${filters.householdId}`} className="link">Open household</Link></p>}

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <Empty title="No residents found">{active ? 'Check the spelling or clear the filters.' : 'No residents have been registered yet.'}</Empty>
      ) : (
        <div className={`table-wrap card ${loading ? 'dim' : ''}`}>
          <table className="clickable">
            <caption className="sr-only">Residents</caption>
            <thead><tr><th>Name</th><th>Sex</th><th>Age</th><th>Purok</th><th>Household</th><th>Verification</th><th>Contact</th></tr></thead>
            <tbody>
              {data.items.map((r) => (
                <tr key={r.id} onClick={() => setOpenId(r.id)}>
                  <td>
                    <button className="link strong as-link" onClick={(e) => { e.stopPropagation(); setOpenId(r.id) }}>{r.fullName}</button>
                    <div className="muted small">{r.id}</div>
                  </td>
                  <td>{r.sex}</td>
                  <td>{r.age}</td>
                  <td>{r.purok}</td>
                  <td>{r.householdId}</td>
                  <td><VerificationBadge status={r.verificationStatus} /></td>
                  <td>{r.contact || <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPage={setPage} noun={data.total === 1 ? 'resident' : 'residents'} />}
      {openId && <ResidentModal id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  )
}

const FIELD_LABELS = {
  firstName: 'First name', middleName: 'Middle name', lastName: 'Last name', sex: 'Sex', birthDate: 'Birth date', civilStatus: 'Civil status',
  occupation: 'Occupation', contact: 'Contact number', householdId: 'Household', relationship: 'Relationship',
  verificationStatus: 'Verification', verificationRemarks: 'Remarks',
}
const ACTIONS = { create: 'Registered', update: 'Edited', verify: 'Verification recorded', reassign: 'Moved to another household' }
const showValue = (field, v) => {
  if (v === '' || v == null) return '—'
  if (field === 'verificationStatus') return VERIFICATION[v]?.label ?? v
  if (field === 'birthDate') return fmtDate(v)
  return String(v)
}

function ResidentModal({ id, onClose, onChanged }) {
  const { can } = useAuth()
  const { data: r, error, reload } = useQuery('getResident', { id })
  const [moving, setMoving] = useState(false)
  const refresh = () => {
    reload()
    onChanged()
  }

  return (
    <>
      <Modal
        title={r ? r.fullName : 'Resident details'}
        onClose={onClose}
        wide
        footer={
          <>
            <button className="btn ghost" onClick={onClose}>Close</button>
            {r && can('household:assign') && <button className="btn" onClick={() => setMoving(true)}>Change household</button>}
            {r && can('resident:edit') && <Link to={`/residents/${r.id}/edit`} className="btn primary" onClick={onClose}><Icon name="edit" size={16} /> Edit resident</Link>}
          </>
        }
      >
        {error ? <p className="field-error" role="alert">{error.message}</p> : !r ? <Loading /> : (
          <>
            <dl className="kv wide">
              <dt>Resident ID</dt><dd>{r.id}</dd>
              <dt>Sex</dt><dd>{r.sex}</dd>
              <dt>Birth date</dt><dd>{fmtDate(r.birthDate)} (age {r.age})</dd>
              <dt>Civil status</dt><dd>{r.civilStatus}</dd>
              <dt>Occupation</dt><dd>{r.occupation || '—'}</dd>
              <dt>Contact number</dt><dd>{r.contact || '—'}</dd>
              <dt>Address</dt><dd>{r.address}</dd>
              <dt>Household</dt>
              <dd>
                {can('household:view') ? <Link to={`/households/${r.householdId}`} className="link" onClick={onClose}>{r.householdId}</Link> : r.householdId}
                {' '}({r.relationship})
              </dd>
              <dt>Verification</dt>
              <dd>
                <VerificationBadge status={r.verificationStatus} />
                {r.verifiedBy && <span className="muted small"> by {r.verifiedBy}, {fmtDateTime(r.verifiedAt)}</span>}
                {r.verificationRemarks && <div className="small">{r.verificationRemarks}</div>}
              </dd>
              {r.createdBy && <><dt>Registered</dt><dd>{r.createdBy}, {fmtDateTime(r.createdAt)}</dd></>}
              {r.updatedBy && <><dt>Last updated</dt><dd>{r.updatedBy}, {fmtDateTime(r.updatedAt)}</dd></>}
            </dl>
            {!can('resident:edit') && <p className="note">Resident records cannot be edited from this account.</p>}
            {can('resident:verify') && <VerifyPanel key={`${r.verificationStatus}|${r.verifiedAt}`} r={r} onSaved={refresh} />}
            {can('resident:edit') && <History id={r.id} stamp={`${r.version}|${r.verifiedAt}|${r.householdId}`} />}
          </>
        )}
      </Modal>
      {moving && r && <MoveResidentModal resident={r} onClose={() => setMoving(false)} onMoved={refresh} />}
    </>
  )
}

/* 2.1.2 Record the result of checking the resident's information. */
function VerifyPanel({ r, onSaved }) {
  const [status, setStatus] = useState(VERIFY_RESULTS.includes(r.verificationStatus) ? r.verificationStatus : 'verified')
  const [remarks, setRemarks] = useState(r.verificationRemarks)
  const [errors, setErrors] = useState({})
  const [formErr, setFormErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const v = { status, remarks: clean(remarks) }
    const next = checkVerification(v)
    setErrors(next)
    setFormErr('')
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      await api.verifyResident({ id: r.id, ...v })
      toast(`${r.fullName}: ${VERIFICATION[status].label.toLowerCase()}.`)
      announceChange()
      onSaved()
    } catch (err) {
      setErrors(err.fields || {})
      setFormErr(err.message)
    }
    setBusy(false)
  }

  return (
    <form className="subpanel form" onSubmit={submit} noValidate aria-labelledby={`vf-${r.id}`}>
      <h3 id={`vf-${r.id}`}>Verify this resident’s information</h3>
      <p className="muted small">Compare the record with the supporting documents or the household masterlist, then record the result.</p>
      {formErr && <p className="note error" role="alert">{formErr}</p>}
      <Field label="Result" error={errors.status}>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {VERIFY_RESULTS.map((k) => <option key={k} value={k}>{VERIFICATION[k].label}</option>)}
        </select>
      </Field>
      <Field label="Remarks" error={errors.remarks} hint={status === 'needs_correction' ? 'Required. Say what needs to be corrected.' : 'Optional. For example, which document you checked.'}>
        <textarea rows={2} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </Field>
      <div className="row end">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save verification'}</button>
      </div>
    </form>
  )
}

/* 2.1.3 Audit trail: what changed, who changed it, and when. */
function History({ id, stamp }) {
  const { data, error } = useQuery('getResidentHistory', { id, stamp })
  return (
    <section className="subpanel" aria-labelledby={`hist-${id}`}>
      <h3 id={`hist-${id}`}>Change history</h3>
      {error ? <p className="field-error" role="alert">{error.message}</p> : !data ? <Loading /> : data.length === 0 ? (
        <p className="muted small">No recorded changes yet.</p>
      ) : (
        <ol className="history">
          {data.map((a) => (
            <li key={a.id}>
              <div><strong>{ACTIONS[a.action] ?? a.action}</strong> <span className="muted small">by {a.performedBy}, {fmtDateTime(a.performedAt)}</span></div>
              {a.action !== 'create' && (
                <ul>
                  {Object.entries(a.changes).map(([k, c]) => (
                    <li key={k} className="small">{FIELD_LABELS[k] ?? k}: <span className="muted">{showValue(k, c.from)}</span> → <strong>{showValue(k, c.to)}</strong></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
