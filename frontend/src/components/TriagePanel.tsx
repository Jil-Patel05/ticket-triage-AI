import { useQuery } from '@tanstack/react-query'
import { Check, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Category, type Member, type Neighbor, type Prediction, type Priority, type StaffSession, type Team, type Ticket } from '../api'
import { CategoryBadge, categoryTone, priorities, PriorityBadge, similarityLabel } from './TicketLabels'

export type TicketAction = (path: string, success: string, body?: unknown) => void

function Evidence({ prediction, categories }: { prediction: Prediction; categories: Category[] }) {
  const [selected, setSelected] = useState<Neighbor | null>(null)
  const drawer = useRef<HTMLDialogElement>(null)
  const evidence = prediction.knn
  if (!evidence?.neighbours.length) return null
  const { code: winner, neighbours: neighbors } = evidence
  const categoryName = (code: string) => categories.find((category) => category.code === code)?.name ?? code
  const low = neighbors[0].similarity < 0.55
  const agreed = neighbors.filter((neighbor) => neighbor.category === winner).length
  const label = (neighbor: Neighbor) => `${neighbor.title}, ${categoryName(neighbor.category)}, ${similarityLabel(neighbor.similarity)}`
  return (
    <div className="evidence">
      <div className="evidence-bars" aria-label="Nearest labeled tickets" data-low={low}>
        {neighbors.map((neighbor) => (
          <button key={neighbor.ticketId} type="button" title={label(neighbor)} aria-label={label(neighbor)}
            onClick={() => { setSelected(neighbor); drawer.current?.showModal() }}>
            <span data-category={categoryTone(neighbor.category)} data-winning={neighbor.category === winner}
              style={{ height: `${Math.max(4, Math.min(neighbor.similarity, 1) * 100)}%` }} />
          </button>
        ))}
      </div>
      <p>{low ? 'No close matches. This looks like a new kind of ticket.' : `${agreed} of ${neighbors.length} similar tickets were ${categoryName(winner)}.`}</p>
      {prediction.llm && <span className="chip">{prediction.llm.code === winner
        ? 'AI model agrees' : `AI model suggests ${categoryName(prediction.llm.code)}`}</span>}
      <details><summary>Show the {neighbors.length} tickets</summary>
        <ul>{neighbors.map(neighbor => <li key={neighbor.ticketId}><Link className="text-link" to={`/app/tickets/${neighbor.ticketId}`}>{neighbor.title}</Link> · {categoryName(neighbor.category)} · {similarityLabel(neighbor.similarity)}</li>)}</ul>
      </details>
      <dialog ref={drawer} className="evidence-drawer" aria-label="Evidence ticket">
        <button className="button" type="button" onClick={() => drawer.current?.close()}>Close</button>
        {selected && <><h2>{selected.title}</h2>
          <p>{categoryName(selected.category)} · {similarityLabel(selected.similarity)}</p>
          <Link className="text-link" to={`/app/tickets/${selected.ticketId}`} onClick={() => drawer.current?.close()}>Open ticket #{selected.ticketId}</Link></>}
      </dialog>
    </div>
  )
}

export function TriagePanel({ ticket, prediction, session, action, busy }: {
  ticket: Ticket; prediction: Prediction | null; session: StaffSession; action: TicketAction; busy: boolean
}) {
  const { user, token } = session
  const admin = user.role === 'ADMIN'
  const ownsTeam = admin || ticket.team?.id === user.teamId
  const changeable = (!ticket.team || ownsTeam) && ['NEEDS_REVIEW', 'ROUTED', 'IN_PROGRESS', 'TRIAGE_FAILED'].includes(ticket.status)
  const defaultCategory = ticket.category?.id ?? prediction?.categoryId ?? 0
  const defaultPriority = ticket.priority ?? prediction?.priority ?? 'P3'
  const defaultTeam = ticket.team?.id ?? prediction?.teamId ?? 0
  const defaultUrgent = ticket.category ? ticket.isUrgent : prediction?.isUrgent ?? false
  const [categoryId, setCategory] = useState(defaultCategory)
  const [priority, setPriority] = useState<Priority>(defaultPriority)
  const [teamId, setTeam] = useState(defaultTeam)
  const [urgent, setUrgent] = useState(defaultUrgent)
  const categories = useQuery({ queryKey: ['categories'], queryFn: ({signal}) => api<Category[]>('/categories', {token, signal}), enabled: changeable || Boolean(prediction) })
  const teams = useQuery({ queryKey: ['teams'], queryFn: ({signal}) => api<Team[]>('/teams', {token, signal}), enabled: changeable })
  const canAssign = ownsTeam && user.role !== 'AGENT' && Boolean(ticket.team) && ['ROUTED', 'IN_PROGRESS'].includes(ticket.status)
  const members = useQuery({ queryKey: ['members', ticket.team?.id], enabled: canAssign,
    queryFn: ({signal}) => api<Member[]>(`/teams/${ticket.team?.id}/members`, {token, signal}) })
  const dirty = categoryId !== defaultCategory || priority !== defaultPriority || teamId !== defaultTeam || urgent !== defaultUrgent
  const canAccept = changeable && prediction && !dirty && !ticket.isLabeled
  const canClaim = ownsTeam && ticket.status === 'ROUTED'
  const canRelease = ticket.status === 'IN_PROGRESS' && (ticket.assignee?.id === user.id || canAssign)
  const submitChanges = () => action('override', 'Changes confirmed', { categoryId, priority, isUrgent: urgent, teamId: teamId || undefined })
  return (
    <>
      <section className="queue-panel detail-panel" aria-labelledby="ticket-routing">
        <h2 id="ticket-routing">Ticket fields</h2>
        <dl className="detail-facts">
          <div><dt>Category</dt><dd><CategoryBadge category={ticket.category} /></dd></div>
          <div><dt>Priority</dt><dd><PriorityBadge priority={ticket.priority} urgent={ticket.isUrgent} /></dd></div>
          <div><dt>Team</dt><dd>{ticket.team?.name ?? 'Unrouted'}</dd></div>
          <div><dt>Assignee</dt><dd>{ticket.assignee?.fullName ?? 'Unassigned'}</dd></div>
        </dl>
        {ticket.routingSource && <p className={ticket.routingSource === 'AI' ? 'ai-field' : 'confirmed-field'}>
          {ticket.routingSource === 'AI' ? 'Routed by AI' : <><Check size={14} aria-hidden="true" /> Confirmed by a person</>}
        </p>}
        {canAssign && <label className="field assignment-field">Assign within {ticket.team?.name}
          <select className="control" value={ticket.assignee?.id ?? ''} disabled={busy || !members.data?.length}
            onChange={event => { if (event.target.value) action('assign', 'Ticket assigned', { assigneeId: Number(event.target.value) }) }}>
            <option value="">{members.isPending ? 'Loading members…' : members.data?.length ? 'Choose an assignee' : 'No assignees available'}</option>
            {members.data?.map((member, index) => <option key={member.id} value={member.id}>
              {member.fullName} · {member.openTickets} open{member.available ? '' : ' · Away'}{index === 0 ? ' · Fewest open tickets' : ''}
            </option>)}
          </select>
        </label>}
        {members.isError && <p role="alert">{members.error.message} <button className="text-link" type="button" onClick={() => members.refetch()}>Try again</button></p>}
        {(canClaim || canRelease) && <div className="button-row workflow-actions">
          {canClaim && session.user.teamId === ticket.team?.id && <button className="button" type="button"
            data-ticket-shortcut="m" disabled={busy} onClick={() => action('claim','Assigned to you')}>Assign to me</button>}
          {canRelease && <button className="button" type="button" disabled={busy} onClick={() => action('release',`Released to ${ticket.team?.name ?? 'team'}`)}>Release to team</button>}
        </div>}
      </section>
      <section className="queue-panel detail-panel" aria-labelledby="ticket-ai">
        <h2 id="ticket-ai"><Sparkles size={18} aria-hidden="true" />AI suggestions</h2>
        {['NEW', 'TRIAGING'].includes(ticket.status) && <p role="status">Triaging ticket…</p>}
        {ticket.status === 'TRIAGE_FAILED' && <div role="alert">
          <p>{ticket.triageError ?? 'Triage did not finish. Run triage again, or set the fields yourself.'}</p>
          {changeable && <button className="button" type="button" disabled={busy} onClick={() => action('triage','Triage queued')}>Run triage again</button>}
        </div>}
        {!prediction && !['NEW','TRIAGING','TRIAGE_FAILED'].includes(ticket.status) && <p className="text-ink-muted">No AI suggestions have been recorded.</p>}
        {prediction && <>
          <p className="ai-field">{categories.data?.find(item => item.id === prediction.categoryId)?.name ?? prediction.category.code} · {Math.round(prediction.category.confidence * 100)}% confidence</p>
          <Evidence prediction={prediction} categories={categories.data ?? []} />
          <p className="suggested-team">Suggested team: {prediction.suggestedTeam}</p>
          {prediction.category.confidence < .7 && <p className="text-ink-muted">Check the category before accepting.</p>}
          {prediction.fallback && <p className="text-ink-muted">Category came from similar tickets because the AI model was unavailable.</p>}
          <div className="detail-meta"><PriorityBadge priority={prediction.priority} urgent={prediction.isUrgent} /><span>{prediction.sentiment.toLowerCase()} sentiment</span></div>
          {prediction.urgencyReasons.length > 0 && <ul className="reason-list">{prediction.urgencyReasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
        </>}
        {changeable && <div className="form-stack workflow-fields">
          {(categories.isPending || teams.isPending) && <p role="status">Loading categories and teams…</p>}
          {(categories.isError || teams.isError) && <p role="alert">Categories or teams could not load.{' '}
            <button className="text-link" type="button" onClick={() => {
              if (categories.isError) void categories.refetch()
              if (teams.isError) void teams.refetch()
            }}>Try again</button></p>}
          <label className="field">Category<select className="control" value={categoryId} disabled={!categories.data?.length} onChange={event => {
            const id = Number(event.target.value)
            setCategory(id)
            setTeam(categories.data?.find(category => category.id === id)?.defaultTeamId ?? 0)
          }}>
            <option value={0}>Choose a category</option>
            {categories.data?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select></label>
          <label className="field">Priority<select className="control" value={priority} onChange={event => setPriority(event.target.value as Priority)}>
            {priorities.map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label className="field">Team<select className="control" value={teamId} disabled={!teams.data?.length} onChange={event => setTeam(Number(event.target.value))}>
            <option value={0}>Use category mapping</option>
            {teams.data?.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select></label>
          <label className="checkbox-field"><input type="checkbox" checked={urgent} onChange={event => setUrgent(event.target.checked)} />Urgent</label>
          {canAccept ? <div className="button-row">
            <button className="button primary" type="button" data-ticket-shortcut="a" disabled={busy} onClick={() => action('accept','Suggestions accepted')}>Accept suggestions</button>
            {teamId === user.teamId && (!ticket.assignee || ticket.assignee.id === user.id) && <button className="button" type="button" disabled={busy}
              onClick={() => action('accept','Suggestions accepted and assigned to you',{assignToMe:true})}>Accept and assign to me</button>}
          </div> : <button className="button primary" type="button" disabled={busy || !categoryId || (!dirty && ticket.isLabeled)}
            onClick={submitChanges}>Confirm changes</button>}
        </div>}
      </section>
    </>
  )
}
