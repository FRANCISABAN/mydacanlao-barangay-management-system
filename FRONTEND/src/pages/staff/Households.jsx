import { useState } from 'react'
import * as api from '../../api/staff/index.js'
import { useQuery } from '../../lib/staff/useQuery.js'
import { useAuth } from '../../lib/staff/auth.js'
import { toast } from '../../lib/staff/toast.js'
import { go } from '../../lib/staff/router.js'
import { announceChange } from '../../lib/staff/dataEvents.js'
import { PAGE_SIZE, PUROKS, TENURE } from '../../lib/staff/constants.js'
import { fmtDate, fmtDateTime } from '../../lib/staff/format.js'
import { checkHousehold, checkPerson, readHousehold, readPerson } from '../../lib/staff/validators.js'
import { Empty, ErrorState, Field, Icon, Link, Loading, PageHeader, Pagination, SearchBox } from '../../components/staff/ui.jsx'
import { RecordPicker } from '../../components/staff/Picker.jsx'
import { PersonFields, emptyPerson } from '../../components/staff/PersonFields.jsx'
import { MoveResidentModal } from '../../components/staff/MoveResident.jsx'

const FIX = 'Fix the highlighted fields and try again.'

/* 2.2.3 / 2.2.2 List with pagination, search, and filter */
export function Households() {
  const { can } = useAuth()
  const [filters, setFilters] = useState({ q: '', purok: '' })
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useQuery('listHouseholds', { ...filters, page, pageSize: PAGE_SIZE })
  const change = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: e.target.value }))
    setPage(1)
  }
  const active = filters.q || filters.purok

  return (
    <>
      <PageHeader
        title="Households"
        sub="Registered households and their members."
        actions={can('household:create') && <Link to="/households/new" className="btn primary"><Icon name="plus" size={16} /> Register household</Link>}
      />
      <div className="toolbar">
        <SearchBox label="Search households" placeholder="Search by household ID, head, or address" value={filters.q} onChange={change('q')} />
        <label className="field compact">
          <span className="field-label">Purok</span>
          <select value={filters.purok} onChange={change('purok')}>
            <option value="">All puroks</option>
            {PUROKS.map((p) => <option key={p} value={p}>Purok {p}</option>)}
          </select>
        </label>
        {active && <button className="btn ghost" onClick={() => { setFilters({ q: '', purok: '' }); setPage(1) }}>Clear filters</button>}
      </div>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <Empty title="No households found">{active ? 'Check the spelling or clear the filters.' : 'No households have been registered yet.'}</Empty>
      ) : (
        <div className={`table-wrap card ${loading ? 'dim' : ''}`}>
          <table className="clickable">
            <caption className="sr-only">Households</caption>
            <thead><tr><th>Household</th><th>Head</th><th>Address</th><th>Purok</th><th>Members</th></tr></thead>
            <tbody>
              {data.items.map((h) => (
                <tr key={h.id} onClick={() => go(`/households/${h.id}`)}>
                  <td><Link to={`/households/${h.id}`} className="link strong" onClick={(e) => e.stopPropagation()}>{h.id}</Link></td>
                  <td>{h.headName}</td>
                  <td>{h.address}</td>
                  <td>{h.purok}</td>
                  <td>{h.memberCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPage={setPage} noun={data.total === 1 ? 'household' : 'households'} />}
    </>
  )
}

/* 2.2.3 Household details and members */
export function HouseholdDetail({ id }) {
  const { can } = useAuth()
  const { data: h, error, reload } = useQuery('getHousehold', { id })
  const [moving, setMoving] = useState(null)
  if (error) return <ErrorState error={error} onRetry={reload} back="/households" />
  if (!h) return <Loading />

  return (
    <>
      <PageHeader
        back={{ to: '/households', label: 'Households' }}
        title={`Household ${h.id}`}
        sub={h.address}
        actions={
          <>
            {can('resident:create') && <Link to={`/residents/new?household=${h.id}`} className="btn"><Icon name="plus" size={16} /> Add member</Link>}
            {can('household:edit') && <Link to={`/households/${h.id}/edit`} className="btn primary"><Icon name="edit" size={16} /> Edit household</Link>}
          </>
        }
      />
      <section className="panel" aria-labelledby="hh-h">
        <h2 id="hh-h">Household details</h2>
        <dl className="kv wide">
          <dt>Household head</dt><dd>{h.headName}</dd>
          <dt>Address</dt><dd>{h.address}</dd>
          <dt>Purok</dt><dd>{h.purok}</dd>
          <dt>Housing tenure</dt><dd>{h.tenure}</dd>
          <dt>Contact number</dt><dd>{h.contact || '—'}</dd>
          {h.createdBy && <><dt>Registered</dt><dd>{h.createdBy}, {fmtDateTime(h.createdAt)}</dd></>}
          {h.updatedBy && <><dt>Last updated</dt><dd>{h.updatedBy}, {fmtDateTime(h.updatedAt)}</dd></>}
        </dl>
        {!can('household:edit') && <p className="note">Your account can view household records but not edit them.</p>}
      </section>
      <section className="panel" aria-labelledby="mem-h">
        <div className="panel-head">
          <h2 id="mem-h">Members ({h.members.length})</h2>
          {can('resident:view') && <Link to={`/residents?household=${h.id}`} className="link">View in Residents</Link>}
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Role in household</th><th>Sex</th><th>Birth date</th>{can('household:assign') && <th><span className="sr-only">Actions</span></th>}</tr></thead>
            <tbody>
              {h.members.map((m) => (
                <tr key={m.id}>
                  <td>
                    {can('resident:view') ? <Link to={`/residents?open=${m.id}`} className="link strong">{m.fullName}</Link> : m.fullName}
                    <div className="muted small">{m.id}</div>
                  </td>
                  <td>{m.id === h.headId ? 'Household head' : m.relationship === 'Head' ? 'Member' : m.relationship}</td>
                  <td>{m.sex}</td>
                  <td>{fmtDate(m.birthDate)}</td>
                  {can('household:assign') && (
                    <td>
                      {m.id === h.headId
                        ? <span className="muted small">Head</span>
                        : <button className="btn small" onClick={() => setMoving(m)}>Move</button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {moving && <MoveResidentModal resident={moving} onClose={() => setMoving(null)} onMoved={reload} />}
    </>
  )
}

/* 2.2.3 Edit household */
export function HouseholdEdit({ id }) {
  const { data: h, error, reload } = useQuery('getHousehold', { id })
  if (error) return <ErrorState error={error} onRetry={reload} back="/households" />
  if (!h) return <Loading />
  return (
    <>
      <PageHeader back={{ to: `/households/${id}`, label: `Household ${id}` }} title="Edit household" sub="Changing the household head also updates the members’ roles. Other details of the residents stay unchanged." />
      {/* A new version means somebody saved first: the form starts again from the latest data. */}
      <HouseholdForm key={h.version} h={h} reload={reload} />
    </>
  )
}

function HouseholdForm({ h, reload }) {
  const [form, setForm] = useState({ headId: h.headId, address: h.address, purok: String(h.purok), tenure: h.tenure, contact: h.contact })
  const [errors, setErrors] = useState({})
  const [formErr, setFormErr] = useState('')
  const [conflict, setConflict] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    const v = readHousehold(form)
    const next = checkHousehold(v)
    if (!form.headId) next.headId = 'Choose the household head from the members.'
    setErrors(next)
    if (Object.keys(next).length) {
      setFormErr(FIX)
      return
    }
    setBusy(true)
    setFormErr('')
    try {
      const res = await api.updateHousehold({ id: h.id, version: h.version, headId: form.headId, ...form })
      toast(res.changed === false ? 'There were no changes to save.' : `Household ${h.id} saved.`)
      if (res.changed !== false) announceChange()
      go(`/households/${h.id}`)
    } catch (err) {
      setErrors(err.fields || {})
      setFormErr(err.message)
      setConflict(err.data?.conflict ?? null)
      toast(err.message, 'error')
      setBusy(false)
    }
  }

  return (
    <form className="panel form" onSubmit={submit} noValidate>
      {conflict ? (
        <div className="note warn" role="alert">
          <strong>This household changed while you were editing.</strong> {formErr}
          <div className="row"><button type="button" className="btn small" onClick={reload}>Load latest version</button></div>
        </div>
      ) : formErr && <p className="note error" role="alert">{formErr}</p>}
      <Field label="Household head" error={errors.headId}>
        <select value={form.headId} onChange={set('headId')}>
          {h.members.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
        </select>
      </Field>
      <HouseholdFields form={form} set={set} errors={errors} />
      <div className="row end">
        <Link to={`/households/${h.id}`} className="btn ghost">Cancel</Link>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  )
}

function HouseholdFields({ form, set, errors }) {
  return (
    <>
      <Field label="Address" error={errors.address}>
        <input value={form.address} onChange={set('address')} autoComplete="off" />
      </Field>
      <div className="form-row">
        <Field label="Purok" error={errors.purok}>
          <select value={form.purok} onChange={set('purok')}>
            <option value="">Select</option>
            {PUROKS.map((p) => <option key={p} value={p}>Purok {p}</option>)}
          </select>
        </Field>
        <Field label="Housing tenure" error={errors.tenure}>
          <select value={form.tenure} onChange={set('tenure')}>
            <option value="">Select</option>
            {TENURE.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Contact number" error={errors.contact} hint="Optional. Example: 09171234567">
        <input inputMode="tel" value={form.contact} onChange={set('contact')} autoComplete="off" />
      </Field>
    </>
  )
}

/* 2.2.1 / 2.2.2 Register a household together with its head */
export function HouseholdRegister() {
  const [form, setForm] = useState({ address: '', purok: '', tenure: '', contact: '' })
  const [mode, setMode] = useState('new') // 'new' resident as head, or an 'existing' registered resident
  const [head, setHead] = useState(emptyPerson)
  const [picked, setPicked] = useState(null)
  const [errors, setErrors] = useState({})
  const [formErr, setFormErr] = useState('')
  const [dup, setDup] = useState(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setDup(null)
    const v = readHousehold(form)
    const next = checkHousehold(v)
    let body = { ...form }
    if (mode === 'existing') {
      if (!picked) next.head = 'Choose the resident who will be the household head.'
      else body = { ...body, headId: picked.id }
    } else {
      // One contact number only: the household's number is also the new head's number.
      const person = { ...readPerson(head), contact: v.contact }
      for (const [k, msg] of Object.entries(checkPerson(person))) next[`head.${k}`] = msg
      body = { ...body, head: person }
    }
    setErrors(next)
    if (Object.keys(next).length) {
      setFormErr(FIX)
      return
    }
    setFormErr('')
    setBusy(true)
    try {
      const res = await api.createHousehold(body)
      toast(`Household ${res.id} registered.`)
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
    setForm({ address: '', purok: '', tenure: '', contact: '' })
    setHead(emptyPerson())
    setPicked(null)
    setMode('new')
    setErrors({})
    setFormErr('')
    setDone(null)
  }

  if (done) {
    return (
      <>
        <PageHeader title="Household registered" back={{ to: '/households', label: 'Households' }} />
        <section className="panel" role="status">
          <h2>Household {done.id}</h2>
          <p>Registered with head <strong>{done.headId}</strong>. You can now add the other members.</p>
          <div className="row">
            <Link to={`/residents/new?household=${done.id}`} className="btn primary">Add a member</Link>
            <Link to={`/households/${done.id}`} className="btn">View household</Link>
            <button className="btn" onClick={another}>Register another household</button>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader back={{ to: '/households', label: 'Households' }} title="Register household" sub="Enter the household details and its head. Other members are added afterwards." />
      <form className="panel form" onSubmit={submit} noValidate>
        {formErr && <p className="note error" role="alert">{formErr}</p>}
        {dup?.id && <p className="note warn" role="alert">Already registered: <Link to={`/households/${dup.id}`} className="link">household {dup.id}</Link>.</p>}
        <HouseholdFields form={form} set={set} errors={errors} />
        <hr className="rule" />
        <fieldset className="choice-set">
          <legend>Household head</legend>
          <label className="choice"><input type="radio" name="head-mode" checked={mode === 'new'} onChange={() => setMode('new')} /> New resident</label>
          <label className="choice"><input type="radio" name="head-mode" checked={mode === 'existing'} onChange={() => setMode('existing')} /> Resident who is already registered</label>
        </fieldset>
        {errors.head && <p className="field-error" role="alert">{errors.head}</p>}
        {mode === 'new' ? (
          <PersonFields form={head} onChange={(k, v) => setHead((x) => ({ ...x, [k]: v }))} errors={errors} prefix="head." hideContact />
        ) : (
          <RecordPicker
            label="Registered resident"
            query="listResidents"
            value={picked}
            onChange={setPicked}
            describe={(r) => [`${r.fullName} (${r.id})`, `Household ${r.householdId}, Purok ${r.purok}`]}
            placeholder="Search by name or resident ID"
            hint="This resident moves into the new household as its head."
          />
        )}
        <div className="row end">
          <Link to="/households" className="btn ghost">Cancel</Link>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Register household'}</button>
        </div>
      </form>
    </>
  )
}
