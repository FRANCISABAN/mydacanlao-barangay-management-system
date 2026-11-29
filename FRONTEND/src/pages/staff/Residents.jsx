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
          </>
        )}
      </Modal>
    </>
  )
}

/* 2.1.2 Record the result of checking the resident's information. */

/* 2.1.3 Audit trail: what changed, who changed it, and when. */
