import { useQuery } from '@tanstack/react-query'
import type { Session } from '../api'
import { api } from '../api'

type Bucket = { label: string; count: number }
type Change = { suggested: string; confirmed: string; count: number }
type Summary = {
  totals: { tickets: number; triaged: number; autoRouted: number; reviewed: number; accepted: number; duplicates: number; averageMs: number }
  categories: Bucket[]; days: Bucket[]; confidence: Bucket[]; confusions: Change[]; teamMoves: Change[]
}

export const percent = (value: number) => new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(value)

export function AnalyticsPage({ session }: { session: Session }) {
  const query = useQuery({ queryKey: ['analytics'], queryFn: () => api<Summary>('/analytics/summary', { token: session.token }), refetchInterval: 30000 })
  const totals = query.data?.totals
  return <section className="report-page">
    <h1>Analytics</h1>
    {query.isPending && <p role="status">Loading analytics…</p>}
    {query.isError && <p role="alert">{query.error.message} <button className="button" onClick={() => query.refetch()}>Retry</button></p>}
    {query.data && totals && <>
      <dl className="metrics">
        <div><dt>Tickets</dt><dd>{totals.tickets}</dd></div>
        <div><dt>Currently AI-routed</dt><dd>{totals.triaged ? percent(totals.autoRouted / totals.triaged) : '—'}</dd></div>
        <div><dt>AI accepted</dt><dd>{totals.reviewed ? percent(totals.accepted / totals.reviewed) : '—'}</dd></div>
        <div><dt>Overridden</dt><dd>{totals.reviewed ? percent(1 - totals.accepted / totals.reviewed) : '—'}</dd></div>
        <div><dt>Average triage time</dt><dd>{totals.triaged ? `${(totals.averageMs / 1000).toFixed(1)} s` : '—'}</dd></div>
        <div><dt>Duplicates caught</dt><dd>{totals.duplicates}</dd></div>
      </dl>
      <div className="report-grid">
        <Bars title="Tickets by category" data={query.data.categories} />
        <Trend data={query.data.days} />
        <Bars title="Prediction confidence" data={query.data.confidence} />
        <Changes title="Top category confusions" data={query.data.confusions} />
        <Changes title="Most common team moves" data={query.data.teamMoves} />
      </div>
    </>}
  </section>
}

function Bars({ title, data }: { title: string; data: Bucket[] }) {
  const max = Math.max(1, ...data.map(({ count }) => count))
  return <section className="report-card">
    <h2>{title}</h2>
    <ul className="report-bars">{data.map(({ label, count }) => <li key={label}>
      <span>{label}</span><span>{count}</span><span className="report-track" aria-hidden="true"><span style={{ width: percent(count / max) }} /></span>
    </li>)}</ul>
  </section>
}

function Trend({ data }: { data: Bucket[] }) {
  const max = Math.max(1, ...data.map(({ count }) => count))
  const points = data.map(({ count }, index) => `${15 + index * 330 / Math.max(1, data.length - 1)},${105 - 90 * count / max}`)
  return <section className="report-card">
    <h2>Tickets per day</h2>
    <svg viewBox="0 0 360 120" role="img" aria-label="Daily ticket totals over the past 14 days">
      <path d="M15 15V105H345" className="chart-axis" />
      <polyline points={points.join(' ')} className="chart-line" />
    </svg>
    <details><summary>View daily counts</summary><ul className="report-values">
      {data.map(({ label, count }) => <li key={label}><time>{label}</time><span>{count}</span></li>)}
    </ul></details>
  </section>
}

function Changes({ title, data }: { title: string; data: Change[] }) {
  return <section className="report-card">
    <h2>{title}</h2>
    {data.length === 0 ? <p>No changes recorded.</p> : <ul className="report-values">{data.map(({ suggested, confirmed, count }) =>
      <li key={`${suggested}-${confirmed}`}><span>{suggested} → {confirmed}</span><span>{count}</span></li>,
    )}</ul>}
  </section>
}
