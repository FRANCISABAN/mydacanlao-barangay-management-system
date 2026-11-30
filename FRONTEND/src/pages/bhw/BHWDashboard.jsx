import { useEffect } from 'react'
import { useQuery } from '../../lib/staff/useQuery.js'
import { BARANGAY, VERIFICATION, VERIFICATION_KEYS } from '../../lib/staff/constants.js'
import { useAuth } from '../../lib/staff/auth.js'
import { onRecordsChanged } from '../../lib/staff/dataEvents.js'
import { useAutoRefresh } from '../../lib/staff/useAutoRefresh.js'
import { ErrorState, Icon, Link, Loading, PageHeader } from '../../components/staff/ui.jsx'

/* 2.3.1 BHW dashboard: totals of residents and households. The numbers refresh by themselves
   when a record is created or changed (even from another tab), when the tab regains focus,
   and every 30 seconds. */
export default function BhwDashboard() {
  const { can } = useAuth()
  const { data, error, reload } = useQuery('getBhwSummary')
  useAutoRefresh(reload)
  useEffect(() => onRecordsChanged(reload))

  if (error && !data) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <Loading />

  return (
    <>
      <PageHeader
        title="Dashboard"
        sub={`Residents and households registered in ${BARANGAY}.`}
        actions={
          <>
            {can('resident:create') && <Link to="/residents/new" className="btn primary"><Icon name="plus" size={16} /> Register resident</Link>}
            {can('household:create') && <Link to="/households/new" className="btn"><Icon name="plus" size={16} /> Register household</Link>}
          </>
        }
      />

      <ul className="summary-cards" aria-label="Totals">
        <li>
          <Link to="/residents" className="summary-card">
            <Icon name="users" size={26} />
            <span className="summary-num" data-testid="total-residents">{data.residents}</span>
            <span className="summary-label">Registered residents</span>
          </Link>
        </li>
        <li>
          <Link to="/households" className="summary-card alt">
            <Icon name="home" size={26} />
            <span className="summary-num" data-testid="total-households">{data.households}</span>
            <span className="summary-label">Registered households</span>
          </Link>
        </li>
      </ul>

      <section className="panel" aria-labelledby="ver-h">
        <div className="panel-head">
          <h2 id="ver-h">Resident verification</h2>
          <Link to="/residents" className="link">View all residents</Link>
        </div>
        <ul className="status-cards">
          {VERIFICATION_KEYS.map((k) => (
            <li key={k}>
              <Link to={`/residents?verification=${k}`} className={`status-card tone-${VERIFICATION[k].tone}`}>
                <span className="status-count">{data.verification[k]}</span>
                <span>{VERIFICATION[k].label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
