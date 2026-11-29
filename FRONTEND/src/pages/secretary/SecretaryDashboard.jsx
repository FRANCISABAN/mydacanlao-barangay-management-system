import { useQuery } from '../../lib/staff/useQuery.js'
import { STATUS, STATUS_KEYS, BARANGAY } from '../../lib/staff/constants.js'
import { fmtDate } from '../../lib/staff/format.js'
import { Empty, ErrorState, Link, Loading, PageHeader, StatusBadge } from '../../components/staff/ui.jsx'

/* 1.4.1 Secretary dashboard request summaries */
export default function Dashboard() {
  const { data, error, reload } = useQuery('getSummary')
  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <Loading />

  return (
    <>
      <PageHeader title="Dashboard" sub={`Certification requests received by ${BARANGAY}.`} />

      <section className="panel" aria-labelledby="sum-h">
        <div className="total">
          <span className="total-num">{data.total}</span>
          <h2 id="sum-h">certification requests in total</h2>
        </div>
        {data.total > 0 && (
          <div className="stack" role="img" aria-label={STATUS_KEYS.map((k) => `${STATUS[k].label}: ${data.counts[k]}`).join(', ')}>
            {STATUS_KEYS.filter((k) => data.counts[k] > 0).map((k) => (
              <span key={k} className={`seg tone-${STATUS[k].tone}`} style={{ flexGrow: data.counts[k] }} />
            ))}
          </div>
        )}
        <ul className="status-cards">
          {STATUS_KEYS.map((k) => (
            <li key={k}>
              <Link to={`/requests?status=${k}`} className={`status-card tone-${STATUS[k].tone}`}>
                <span className="status-count">{data.counts[k]}</span>
                <span>{STATUS[k].label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-labelledby="att-h">
        <div className="panel-head">
          <h2 id="att-h">Waiting longest for review</h2>
          <Link to="/requests" className="link">View all requests</Link>
        </div>
        {data.attention.length === 0 ? (
          <Empty title="Nothing waiting">New and in-review requests will show up here.</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Applicant</th><th>Certification</th><th>Submitted</th><th>Status</th></tr></thead>
              <tbody>
                {data.attention.map((r) => (
                  <tr key={r.id}>
                    <td><Link to={`/requests/${r.id}`} className="link strong">{r.applicantName}</Link></td>
                    <td>{r.type}</td>
                    <td>{fmtDate(r.submittedAt)}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
