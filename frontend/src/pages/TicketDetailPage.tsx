import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { api, type StaffSession, type TicketDetail } from '../api'
import { similarityLabel, StatusBadge, TicketTime } from '../components/TicketLabels'
import { TriagePanel, type TicketAction } from '../components/TriagePanel'
import { ignoreLetterShortcut } from '../shortcuts'

export function TicketDetailPage({ session }: { session: StaffSession }) {
  const { id } = useParams()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [notes, setNotes] = useState('')
  const [undoUntil, setUndoUntil] = useState(0)
  const panel = useRef<HTMLElement>(null)
  const notesField = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { setNotes(''); setConfirmDelete(false); setUndoUntil(0) }, [id])
  useEffect(() => {
    if (!undoUntil) return
    const timer = window.setTimeout(() => setUndoUntil(0), Math.max(0, undoUntil - Date.now()))
    return () => window.clearTimeout(timer)
  }, [undoUntil])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (ignoreLetterShortcut(event) || event.repeat) return
      const key = event.key.toLowerCase()
      if (key !== 'a' && key !== 'm') return
      const button = panel.current?.querySelector<HTMLButtonElement>(`[data-ticket-shortcut="${key}"]:enabled`)
      if (button) { event.preventDefault(); button.click() }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const navigate = useNavigate()
  const client = useQueryClient()
  const detail = useQuery({
    queryKey: ['ticket', id],
    queryFn: ({ signal }) => api<TicketDetail>(`/tickets/${id}`, { token: session.token, signal }),
    refetchInterval: ({ state }) => ['NEW', 'TRIAGING'].includes(state.data?.ticket.status ?? '') ? 2000 : 10000,
  })
  const remove = useMutation({
    mutationFn: () => api<void>(`/tickets/${id}`, { token: session.token, method: 'DELETE' }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['tickets'] })
      navigate('/app/tickets', { replace: true })
      client.removeQueries({ queryKey: ['ticket', id] })
    },
  })
  const update = useMutation({
    mutationFn: async ({ path, success, body }: { path: string; success: string; body?: unknown }) => {
      await api<void>(`/tickets/${id}/${path}`, { token: session.token, method: 'POST', body })
      return success
    },
    onSuccess: async (_, { path }) => {
      setUndoUntil(path === 'accept' ? Date.now() + 5000 : 0)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['ticket', id] }),
        client.invalidateQueries({ queryKey: ['tickets'] }),
        client.invalidateQueries({ queryKey: ['members'] }),
        client.invalidateQueries({ queryKey: ['incidents'] }),
      ])
    },
  })
  const action: TicketAction = (path, success, body) => update.mutate({ path, success, body })
  const result = detail.data
  const ticket = result?.ticket
  const user = session.user
  const sameTeam = user.teamId === ticket?.team?.id
  const admin = user.role === 'ADMIN'
  const canResolve = ticket && ['ROUTED','IN_PROGRESS'].includes(ticket.status) &&
    (admin || ticket.assignee?.id === user.id || (sameTeam && (!ticket.assignee || user.role === 'TEAM_LEAD')))
  const canMarkDuplicate = ticket && !['RESOLVED','DUPLICATE'].includes(ticket.status) && (admin || sameTeam || !ticket.team)

  return (
    <>
      <Link className="back-link" to="/app/tickets"><ArrowLeft size={16} aria-hidden="true" />Tickets</Link>
      {detail.isPending ? <div className="queue-panel form-panel" role="status">Loading ticket…</div> :
        detail.isError ? <div className="queue-panel form-panel" role="alert">
          <p>{detail.error.message}</p>
          <button type="button" className="button" onClick={() => detail.refetch()}>Try again</button>
        </div> : ticket && result && (
          <>
            <div className="detail-heading">
              <div><span className="ticket-id">#{ticket.id}</span><h1>{ticket.title}</h1></div>
              <div className="button-row">
                {ticket.status === 'NEW' && <Link className="button" to={`/app/tickets/${id}/edit`}><Pencil size={16} aria-hidden="true" />Edit ticket</Link>}
                {ticket.status === 'NEW' && session.user.role === 'ADMIN' &&
                  <button className="button danger" type="button" onClick={() => setConfirmDelete(true)}><Trash2 size={16} aria-hidden="true" />Delete ticket</button>}
              </div>
            </div>
            {confirmDelete && (
              <div className="delete-confirmation" role="alert">
                <p>Delete ticket #{ticket.id}? This removes it from the queue.</p>
                <div className="button-row">
                  <button className="button danger" type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>Confirm deletion</button>
                  <button className="button" type="button" disabled={remove.isPending} onClick={() => { setConfirmDelete(false); remove.reset() }}>Cancel</button>
                </div>
                {remove.error && <p className="error-text">{remove.error.message}</p>}
              </div>
            )}
            {update.data && <div className="workflow-notice button-row">
              <span role="status">{update.data}</span>
              {undoUntil > 0 && <button className="button" type="button" onClick={() => action('accept/undo','Acceptance undone')}>Undo</button>}
            </div>}
            {update.error && <p className="workflow-notice error-text" role="alert">{update.error.message}</p>}
            <div className="detail-grid">
              <div className="detail-main">
                <section className="queue-panel detail-panel" aria-labelledby="ticket-description">
                  <div className="detail-meta"><span aria-live="polite"><StatusBadge status={ticket.status} /></span><TicketTime value={ticket.createdAt} detailed /></div>
                  <h2 id="ticket-description">Description</h2>
                  <p className="ticket-body">{ticket.description}</p>
                  {ticket.requesterName && <dl className="detail-facts"><div><dt>Requester</dt><dd>{ticket.requesterName}</dd></div>{ticket.requesterEmail && <div><dt>Email</dt><dd>{ticket.requesterEmail}</dd></div>}</dl>}
                </section>
                {ticket.resolutionNotes && <section className="queue-panel detail-panel" aria-labelledby="ticket-resolution"><h2 id="ticket-resolution">Resolution</h2><p className="ticket-body">{ticket.resolutionNotes}</p></section>}
                {ticket.duplicateOfId && <section className="queue-panel detail-panel">
                  <Link className="text-link" to={`/app/tickets/${ticket.duplicateOfId}`}>Original ticket #{ticket.duplicateOfId}</Link>
                </section>}
                {canResolve && <section className="queue-panel detail-panel" aria-labelledby="resolve-heading">
                  <h2 id="resolve-heading">Resolution</h2>
                  <form className="form-stack" onSubmit={event => { event.preventDefault(); action('resolve','Ticket resolved',{resolutionNotes:notes.trim()}) }}>
                    <label className="field">Resolution notes<textarea className="control" ref={notesField} value={notes}
                      required maxLength={5000} onChange={event => setNotes(event.target.value)} /></label>
                    <div><button className="button primary" type="submit" disabled={update.isPending || !notes.trim()}>Resolve ticket</button></div>
                  </form>
                </section>}
                <section className="queue-panel detail-panel" aria-labelledby="ticket-similar">
                  <h2 id="ticket-similar">Similar tickets</h2>
                  {result.similar.length ? (
                    <ul className="related-tickets">
                      {result.similar.map((match) => (
                        <li key={match.ticketId}>
                          <div className="match-heading">
                            <Link className="match-link" to={`/app/tickets/${match.ticketId}`}><span className="ticket-id">#{match.ticketId}</span>{match.title}</Link>
                            <span className="score-chip">{similarityLabel(match.score)}</span>
                          </div>
                          <div className="detail-meta">
                            <StatusBadge status={match.status} />
                            {match.kind === 'DUPLICATE' && <span className="chip duplicate-match">Likely duplicate</span>}
                          </div>
                          {match.resolutionSnippet && <p>{match.resolutionSnippet}</p>}
                          {match.kind === 'DUPLICATE' && canMarkDuplicate && <div className="button-row workflow-actions">
                            <button className="button" type="button" disabled={update.isPending}
                              onClick={() => action('duplicate','Marked as duplicate',{duplicateOfId:match.ticketId})}>Mark as duplicate</button>
                            <button className="button" type="button" disabled={update.isPending}
                              onClick={() => action(`similar/${match.ticketId}/dismiss`,'Duplicate suggestion dismissed')}>Not a duplicate</button>
                          </div>}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-ink-muted">No close matches yet.</p>}
                </section>
                {result.feedback.length > 0 && <section className="queue-panel detail-panel"><h2>Review history</h2>
                  <ul className="related-tickets">{result.feedback.map(item => <li key={item.id}>
                    {item.field.toLowerCase()} {item.accepted ? 'accepted' : 'changed'} by {item.agent ?? 'an agent'}
                    <p><TicketTime value={item.createdAt} detailed /></p>
                  </li>)}</ul>
                </section>}
              </div>
              <aside className="detail-side" ref={panel}>
                <TriagePanel key={`${ticket.id}-${ticket.updatedAt}`} ticket={ticket} prediction={result.prediction}
                  session={session} action={action} busy={update.isPending} />
                {result.suggestedResolutions.length > 0 && (
                  <section className="queue-panel detail-panel" aria-labelledby="suggested-resolutions">
                    <h2 id="suggested-resolutions">Past resolutions</h2>
                    <ul className="related-tickets">
                      {result.suggestedResolutions.map((resolution) => (
                        <li key={resolution.fromTicketId}>
                          <div className="match-heading">
                            <Link className="match-link" to={`/app/tickets/${resolution.fromTicketId}`}><span className="ticket-id">#{resolution.fromTicketId}</span>{resolution.title}</Link>
                            <span className="score-chip">{similarityLabel(resolution.score)}</span>
                          </div>
                          <p>{resolution.notes}</p>
                          {canResolve && <button className="button" type="button" onClick={() => {
                            setNotes(resolution.notes)
                            notesField.current?.focus()
                          }}>Use this</button>}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </aside>
            </div>
          </>
        )}
    </>
  )
}
