import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api'
import type { Session } from '../api'
import { percent } from './AnalyticsPage'

type Scores = { precision: number; recall: number; f1: number }
type Routing = { threshold: number; routed: number; coverage: number; precision: number }
type Duplicate = { threshold: number; predicted: number; actual: number; scores: Scores }
type Latency = { p50: number; p95: number }
type Strategy = {
  strategy: 'KNN_ONLY' | 'LLM_ONLY' | 'HYBRID'; predictions: number; categoryAccuracy: number;
  macroF1: number; teamAccuracy: number; priorityAccuracy: number; priorityWithinOne: number
  urgency: Scores; routing: Routing; routingSweep: Routing[]; perCategory: Record<string, Scores>
  matrix: Record<string, Record<string, number>>
}
type Report = {
  samples: number; llmResults: number; strategies: Strategy[]; duplicates: Duplicate; duplicateSweep: Duplicate[]
  semanticRecall: number; keywordRecall: number; embedding: Latency; llm: Latency | null; total: Latency
}
type Run = {
  id: number; createdAt: string; status: 'RUNNING' | 'COMPLETED' | 'FAILED'; processed: number; total: number
  error: string | null; config: { chatModel: string; embeddingModel: string; k: number; includeLlm?: boolean }; report: Report
}
const strategyName = { KNN_ONLY: 'kNN only', LLM_ONLY: 'LLM only', HYBRID: 'Hybrid' }

export function EvaluationPage({ session }: { session: Session }) {
  const queryClient = useQueryClient()
  const [includeLlm, setIncludeLlm] = useState(true)
  const key = ['evaluation']
  const query = useQuery({
    queryKey: key, queryFn: () => api<Run | null>('/admin/evaluation/latest', { token: session.token }),
    refetchInterval: (query) => query.state.data?.status === 'RUNNING' ? 2500 : false,
  })
  const start = useMutation({
    mutationFn: () => api<Run>('/admin/evaluation/run', { token: session.token, method: 'POST', body: { includeLlm } }),
    onSuccess: (run) => queryClient.setQueryData(key, run),
  })
  const run = query.data
  return <section className="report-page">
    <header className="report-heading">
      <h1>Evaluation</h1>
      <button className="button primary" disabled={start.isPending || run?.status === 'RUNNING'} onClick={() => start.mutate()}>
        Run evaluation
      </button>
    </header>
    <label className="checkbox-field"><input type="checkbox" checked={includeLlm} onChange={event => setIncludeLlm(event.target.checked)}
      disabled={run?.status === 'RUNNING' || start.isPending} />Include the local chat model</label>
    {query.isPending && <p role="status">Loading evaluation…</p>}
    {query.isError && <p role="alert">{query.error.message} <button className="button" onClick={() => query.refetch()}>Retry</button></p>}
    {start.isError && <p role="alert">{start.error.message}</p>}
    {query.isSuccess && !run && <p>Run the benchmark on the held-out tickets to compare triage strategies.</p>}
    {run?.status === 'RUNNING' && <div className="report-card" role="status">
      <label htmlFor="eval-progress">Evaluated {run.processed} of {run.total} tickets</label>
      <progress id="eval-progress" value={run.processed} max={run.total} />
    </div>}
    {run?.status === 'FAILED' && <p role="alert">{run.error}</p>}
    {run?.status === 'COMPLETED' && <>
      <p className="report-meta">{new Date(run.createdAt).toLocaleString()} · {run.report.samples} held-out tickets · {run.config.embeddingModel} · k = {run.config.k}</p>
      {run.config.includeLlm !== false && <p>{run.config.chatModel} produced valid responses for {run.report.llmResults} of {run.report.samples} tickets. Missing predictions count as incorrect.</p>}
      <EvaluationReport report={run.report} />
    </>}
  </section>
}

function EvaluationReport({ report }: { report: Report }) {
  const [mode, setMode] = useState<Strategy['strategy']>('HYBRID')
  const active = report.strategies.find(({ strategy }) => strategy === mode) ?? report.strategies[0]
  const labels = Object.keys(active.matrix)
  const guesses = [...labels, 'NO_PREDICTION']
  return <>
    <section className="report-card">
      <h2>Strategy comparison</h2>
      <div className="report-scroll" tabIndex={0} role="region" aria-label="Strategy comparison table"><table>
        <thead><tr>{['Strategy', 'Category', 'Macro F1', 'Team', 'Priority', 'Priority ±1', 'Urgency precision', 'Urgency recall', 'Urgency F1', 'Auto-route coverage', 'Auto-route team precision'].map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>{report.strategies.map(s => <tr key={s.strategy}><th scope="row">{strategyName[s.strategy]}</th>
          {[s.categoryAccuracy, s.macroF1, s.teamAccuracy, s.priorityAccuracy, s.priorityWithinOne, s.urgency.precision,
            s.urgency.recall, s.urgency.f1, s.routing.coverage, s.routing.precision].map((value, index) =>
            <td key={index}>{index === 9 && !s.routing.routed ? '—' : percent(value)}</td>,
          )}</tr>)}</tbody>
      </table></div>
      <p className="report-meta">Configured auto-route threshold {percent(active.routing.threshold)}</p>
    </section>
    <section className="report-card">
      <header className="report-heading"><h2>Confusion matrix</h2>
        <label>Strategy <select value={active.strategy} onChange={event => setMode(event.target.value as Strategy['strategy'])}>
          {report.strategies.map(({ strategy }) => <option key={strategy} value={strategy}>{strategyName[strategy]}</option>)}
        </select></label>
      </header>
      <div className="report-scroll" tabIndex={0} role="region" aria-label="Confusion matrix table"><table>
        <thead><tr><th scope="col">Actual / Predicted</th>{guesses.map(label => <th scope="col" key={label}>{label.replaceAll('_', ' ')}</th>)}</tr></thead>
        <tbody>{labels.map(label => <tr key={label}><th scope="row">{label.replaceAll('_', ' ')}</th>
          {guesses.map(guess => <td key={guess} className={guess === label ? 'matrix-match' : undefined}>{active.matrix[label][guess]}</td>)}
        </tr>)}</tbody>
      </table></div>
      <details><summary>Category precision and recall</summary><div className="report-scroll"><table>
        <thead><tr><th scope="col">Category</th><th scope="col">Precision</th><th scope="col">Recall</th><th scope="col">F1</th></tr></thead>
        <tbody>{labels.map(label => <tr key={label}><th scope="row">{label.replaceAll('_', ' ')}</th>
          <td>{percent(active.perCategory[label].precision)}</td><td>{percent(active.perCategory[label].recall)}</td><td>{percent(active.perCategory[label].f1)}</td>
        </tr>)}</tbody>
      </table></div></details>
    </section>
    <div className="report-grid">
      <section className="report-card"><h2>Auto-route threshold sweep</h2>
        <p className="report-meta">{strategyName[active.strategy]} · precision measures the mapped team</p>
        <Sweep values={active.routingSweep.map(point => [point.coverage, point.routed ? point.precision : null])}
          label="Auto-route coverage and precision by threshold" legend="Coverage · Team precision" />
        <div className="report-scroll"><table><thead><tr><th scope="col">Threshold</th><th scope="col">Coverage</th><th scope="col">Precision</th></tr></thead>
          <tbody>{active.routingSweep.map(point => <tr key={point.threshold}><th scope="row">{percent(point.threshold)}</th>
            <td>{percent(point.coverage)}</td><td>{point.routed ? percent(point.precision) : '—'}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section className="report-card"><h2>Duplicate threshold sweep</h2>
        <p className="report-meta">Configured threshold {percent(report.duplicates.threshold)} · F1 {percent(report.duplicates.scores.f1)}</p>
        <Sweep values={report.duplicateSweep.map(point => [point.scores.recall, point.predicted ? point.scores.precision : null])}
          label="Duplicate recall and precision by threshold" legend="Recall · Precision" />
        <div className="report-scroll sweep-scroll" tabIndex={0} role="region" aria-label="Duplicate thresholds"><table>
          <thead><tr><th scope="col">Threshold</th><th scope="col">Precision</th><th scope="col">Recall</th><th scope="col">F1</th></tr></thead>
          <tbody>{report.duplicateSweep.map(point => <tr key={point.threshold}><th scope="row">{percent(point.threshold)}</th>
            <td>{point.predicted ? percent(point.scores.precision) : '—'}</td><td>{percent(point.scores.recall)}</td><td>{percent(point.scores.f1)}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section className="report-card"><h2>Duplicate retrieval</h2>
        <p className="report-meta">Both methods search with the same held-out ticket titles.</p>
        <dl className="metrics"><div><dt>Semantic recall @5</dt><dd>{percent(report.semanticRecall)}</dd></div>
          <div><dt>PostgreSQL keyword recall @5</dt><dd>{percent(report.keywordRecall)}</dd></div></dl>
      </section>
      <section className="report-card"><h2>Latency</h2>
        <table><thead><tr><th scope="col">Stage</th><th scope="col">p50</th><th scope="col">p95</th></tr></thead>
          <tbody>{([['Embedding', report.embedding], ['LLM', report.llm], ['Total', report.total]] as const).map(([name, time]) =>
            time && <tr key={name}><th scope="row">{name}</th><td>{time.p50} ms</td><td>{time.p95} ms</td></tr>)}</tbody>
        </table>
      </section>
    </div>
  </>
}

function Sweep({ values, label, legend }: { values: [number, number | null][]; label: string; legend: string }) {
  const coordinates = (column: 0 | 1) => values.flatMap((row, index) => row[column] == null ? [] :
    [`${10 + 300 * index / Math.max(1, values.length - 1)},${92 - 82 * row[column]}`]).join(' ')
  return <figure className="sweep-chart">
    <svg viewBox="0 0 320 100" role="img" aria-label={label}>
      <path d="M10 10V92H310" className="chart-axis" />
      <polyline className="chart-line" points={coordinates(0)} />
      <polyline className="chart-line chart-dashed" points={coordinates(1)} />
    </svg>
    <figcaption className="report-meta">Solid · Dashed {legend}</figcaption>
  </figure>
}
