import { useState } from 'react'
import * as api from '../../api/staff/index.js'
import { useAuth } from '../../lib/staff/auth.js'
import { announceChange } from '../../lib/staff/dataEvents.js'
import { RELATIONSHIPS } from '../../lib/staff/constants.js'
import { toast } from '../../lib/staff/toast.js'
import { checkRelationship } from '../../lib/staff/validators.js'
import { Field, Link, Modal } from './ui.jsx'
import { RecordPicker } from './Picker.jsx'

// Many addresses already start with "Purok 2, ...", so the purok is added only when the address does not say it.
export const describeHousehold = (h) => [
  `${h.id} · ${h.headName}`,
  `${/purok/i.test(h.address) ? h.address : `Purok ${h.purok}, ${h.address}`} (${h.memberCount} ${h.memberCount === 1 ? 'member' : 'members'})`,
]

// 2.2.3 Move a resident to another household (for example when they transfer).
export function MoveResidentModal({ resident, onClose, onMoved }) {
  const { can } = useAuth()
  const [household, setHousehold] = useState(null)
  const [relationship, setRelationship] = useState('')
  const [errors, setErrors] = useState({})
  const [formErr, setFormErr] = useState('')
  const [busy, setBusy] = useState(false)
  const isHead = resident.relationship === 'Head'

  async function submit(e) {
    e.preventDefault()
    const next = {}
    if (!household) next.householdId = 'Select the household to move this resident to.'
    const relErr = checkRelationship(relationship)
    if (relErr) next.relationship = relErr
    setErrors(next)
    setFormErr('')
    if (Object.keys(next).length) return

    setBusy(true)
    try {
      await api.reassignResident({ id: resident.id, householdId: household.id, relationship, version: resident.version })
      toast(`${resident.fullName} moved to household ${household.id}.`)
      announceChange()
      onMoved()
      onClose()
    } catch (err) {
      setErrors(err.fields || {})
      setFormErr(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Change household: ${resident.fullName}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          {!isHead && <button className="btn primary" form="move-form" disabled={busy}>{busy ? 'Moving…' : 'Move resident'}</button>}
        </>
      }
    >
      {isHead ? (
        <div className="note warn" role="alert">
          {resident.fullName} is the head of household {resident.householdId}, so they cannot be moved yet. Choose a new head for that household first.
          {can('household:edit') && <> <Link to={`/households/${resident.householdId}/edit`} className="link">Edit household {resident.householdId}</Link></>}
        </div>
      ) : (
        <form id="move-form" className="form" onSubmit={submit} noValidate>
          <p className="muted">Currently in household <strong>{resident.householdId}</strong>. The old household keeps its other members.</p>
          {formErr && <p className="note error" role="alert">{formErr}</p>}
          <RecordPicker
            label="New household"
            query="listHouseholds"
            value={household}
            onChange={setHousehold}
            describe={describeHousehold}
            placeholder="Search by household ID, head, or address"
            exclude={[resident.householdId]}
            error={errors.householdId}
          />
          <Field label="Relationship to the new household head" error={errors.relationship}>
            <select value={relationship} onChange={(e) => setRelationship(e.target.value)}>
              <option value="">Select</option>
              {RELATIONSHIPS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
        </form>
      )}
    </Modal>
  )
}
