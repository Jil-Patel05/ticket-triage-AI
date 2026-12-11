import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { api, type StaffSession, type TicketDetail } from '../api'
import { similarityLabel, StatusBadge, TicketTime } from '../components/TicketLabels'
import { TriagePanel, type TicketAction } from '../components/TriagePanel'
import { ignoreLetterShortcut } from '../shortcuts'
import { StaffConversation } from '../areas/app/StaffConversation'
import { AttachmentGallery, AttachmentPicker, useAttachmentUpload } from '../components/Attachments'

export function TicketDetailPage({ session, characterShortcuts }: { session: StaffSession; characterShortcuts: boolean }) {
  const { id } = useParams()
  return <TicketDetail key={id} id={id} session={session} characterShortcuts={characterShortcuts} />
}

function TicketDetail({ id, session, characterShortcuts }: { id?: string; session: StaffSession; characterShortcuts: boolean }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [notes, setNotes] = useState('')
  const [customerMessage, setCustomerMessage] = useState('')
  const [tab, setTab] = useState<'overview' | 'conversation'>('overview')
  const [undoUntil, setUndoUntil] = useState(0)
  const panel = useRef<HTMLElement>(null)
  const notesField = useRef<HTMLTextAreaElement>(null)
  const resolveDialog = useRef<HTMLDialogElement>(null)
  const resolutionUpload = useAttachmentUpload(session)
  useEffect(() => {
    if (!undoUntil) return
    const timer = window.setTimeout(() => setUndoUntil(0), Math.max(0, undoUntil - Date.now()))
    return () => window.clearTimeout(timer)
  }, [undoUntil])
  useEffect(() => {
    if (!characterShortcuts) return
    function shortcut(event: KeyboardEvent) {
      if (ignoreLetterShortcut(event) || event.repeat) return
      const key = event.key.toLowerCase()
      if (key !== 'a' && key !== 'm') return
      const button = panel.current?.querySelector<HTMLButtonElement>(`[data-ticket-shortcut="${key}"]:enabled`)
      if (button) { event.preventDefault(); button.click() }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [characterShortcuts])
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
      if (path === 'resolve') {
        resolutionUpload.clear()
        resolveDialog.current?.close()
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['ticket', id] }),
        client.invalidateQueries({ queryKey: ['tickets'] }),
        client.invalidateQueries({ queryKey: ['members'] }),
        client.invalidateQueries({ queryKey: ['incidents'] }),
        client.invalidateQueries({ queryKey: ['staff-conversation', id] }),
      ])
    },
  })
  const action: TicketAction = (path, success, body) => update.mutate({ path, success, body })
  const result = detail.data
  const ticket = result?.ticket
  const ticketStatus = ticket?.status
  const processing = ticketStatus === 'NEW' || ticketStatus === 'TRIAGING'
  const wasProcessing = useRef(false)
  const [triageAnnouncement, setTriageAnnouncement] = useState('')
  useEffect(() => {
    if (!ticketStatus) return
    if (processing) setTriageAnnouncement('')
    else if (wasProcessing.current) {
      setTriageAnnouncement(ticketStatus === 'TRIAGE_FAILED' ? 'Triage failed.' : 'Triage finished.')
    }
    wasProcessing.current = processing
  }, [processing, ticketStatus])
  const user = session.user
  const sameTeam = user.teamId === ticket?.team?.id
  const admin = user.role === 'ADMIN'
  const canResolve = ticket && ['ROUTED','IN_PROGRESS','WAITING_ON_CUSTOMER'].includes(ticket.status) &&
    (admin || ticket.assignee?.id === user.id || (sameTeam && (!ticket.assignee || user.role === 'TEAM_LEAD')))
  const canMarkDuplicate = ticket && !['RESOLVED','CLOSED','CANCELLED','DUPLICATE'].includes(ticket.status) && (admin || sameTeam || !ticket.team)

  function openResolve(suggestedNotes?: string) {
    if (!customerMessage && result?.prediction?.suggestedReply) setCustomerMessage(result.prediction.suggestedReply.slice(0, 5000))
    if (suggestedNotes) setNotes(suggestedNotes.slice(0, 5000))
    update.reset()
    resolveDialog.current?.showModal()
    if (suggestedNotes) notesField.current?.focus()
  }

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
              <div>
                <div className="detail-meta"><span className="ticket-id">#{ticket.id}</span>
                  <StatusBadge status={ticket.status} /><span className="sr-only" aria-live="polite">{triageAnnouncement}</span></div>
                <h1>{ticket.title}</h1>
              </div>
              <div className="button-row">
                {canResolve && <button className="button primary" type="button" disabled={update.isPending}
                  onClick={() => openResolve()}>Resolve ticket</button>}
                {ticket.status === 'NEW' && !ticket.requesterId && <Link className="button" to={`/app/tickets/${id}/edit`}><Pencil size={16} aria-hidden="true" />Edit ticket</Link>}
                {ticket.status === 'NEW' && !ticket.requesterId && session.user.role === 'ADMIN' &&
                  <button className="button danger" type="button" onClick={() => setConfirmDelete(true)}><Trash2 size={16} aria-hidden="true" />Delete ticket</button>}
              </div>
            </div>
            {result.requester && <section className="queue-panel detail-panel staff-requester" aria-labelledby="requester-title">
              <div>
                <h2 id="requester-title">Requester</h2>
                <strong>{result.requester.fullName}</strong> <span>{result.requester.email}</span>
              </div>
              <div>
                <p>{result.requester.openRequests} {result.requester.openRequests === 1 ? 'open request' : 'open requests'}</p>
                <Link className="text-link" to={`/app/tickets?requesterId=${result.requester.id}`}>View their requests</Link>
              </div>
            </section>}
            <div className="button-row staff-detail-tabs" role="tablist" aria-label="Ticket detail">
              {(['overview', 'conversation'] as const).map(item => <button key={item} className="button" id={`staff-tab-${item}`}
                type="button" role="tab" aria-selected={tab === item} aria-controls={`staff-panel-${item}`}
                tabIndex={tab === item ? 0 : -1} onClick={() => setTab(item)}
                onKeyDown={event => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                  event.preventDefault()
                  const next = event.key === 'Home' ? 'overview' : event.key === 'End' ? 'conversation' :
                    item === 'overview' ? 'conversation' : 'overview'
                  setTab(next)
                  document.getElementById(`staff-tab-${next}`)?.focus()
                }}>{item === 'overview' ? 'Overview' : 'Conversation'}</button>)}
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
            {update.error && update.variables?.path !== 'resolve' && <p className="workflow-notice error-text" role="alert">{update.error.message}</p>}
            <div className="detail-grid">
              <div className="detail-main" role="tabpanel" id="staff-panel-overview" aria-labelledby="staff-tab-overview" hidden={tab !== 'overview'}>
                <section className="queue-panel detail-panel" aria-labelledby="ticket-description">
                  <div className="detail-meta"><TicketTime value={ticket.createdAt} detailed /></div>
                  <h2 id="ticket-description">Description</h2>
                  <p className="ticket-body">{ticket.description}</p>
                  <AttachmentGallery session={session} files={result.attachments} />
                  {!result.requester && ticket.requesterName && <dl className="detail-facts"><div><dt>Requester</dt><dd>{ticket.requesterName}</dd></div>{ticket.requesterEmail && <div><dt>Email</dt><dd>{ticket.requesterEmail}</dd></div>}</dl>}
                </section>
                {ticket.resolutionNotes && <section className="queue-panel detail-panel" aria-labelledby="ticket-resolution"><h2 id="ticket-resolution">Resolution</h2><p className="ticket-body">{ticket.resolutionNotes}</p></section>}
                {ticket.duplicateOfId && <section className="queue-panel detail-panel">
                  <Link className="text-link" to={`/app/tickets/${ticket.duplicateOfId}`}>Original ticket #{ticket.duplicateOfId}</Link>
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
              <div className="detail-main" role="tabpanel" id="staff-panel-conversation" aria-labelledby="staff-tab-conversation"
                hidden={tab !== 'conversation'}>
                {tab === 'conversation' && <StaffConversation key={id} session={session} ticket={ticket} />}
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
                          {canResolve && <button className="button" type="button" onClick={() => openResolve(resolution.notes)}>Use this</button>}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </aside>
            </div>
            <dialog className="queue-panel detail-panel staff-resolution-dialog" ref={resolveDialog} aria-labelledby="resolve-heading"
              onCancel={event => { if (update.isPending) event.preventDefault() }}>
              <h2 id="resolve-heading">Resolve ticket</h2>
              <form className="form-stack" onPaste={update.isPending ? undefined : resolutionUpload.paste} onSubmit={event => {
                event.preventDefault()
                if (!update.isPending && !resolutionUpload.pending && customerMessage.trim()) {
                  action('resolve', 'Ticket resolved', { customerMessage: customerMessage.trim(), resolutionNotes: notes.trim(),
                    attachmentIds: resolutionUpload.files.map(file => file.id) })
                }
              }}>
                <label className="field">Message to customer<textarea className="control" value={customerMessage}
                  aria-describedby="resolution-public-hint"
                  autoFocus required maxLength={5000} rows={4} readOnly={update.isPending}
                  onChange={event => setCustomerMessage(event.target.value)} /></label>
                <p id="resolution-public-hint" className="report-meta">Linked duplicate requests also receive this public message.</p>
                <label className="field">Internal resolution notes<textarea className="control" ref={notesField} value={notes}
                  maxLength={5000} rows={4} readOnly={update.isPending} onChange={event => setNotes(event.target.value)} /></label>
                <AttachmentPicker upload={resolutionUpload} session={session} disabled={update.isPending} />
                {update.error && update.variables?.path === 'resolve' && <p className="error-text" role="alert">{update.error.message}</p>}
                <div className="button-row">
                  <button className="button" type="button" disabled={update.isPending} onClick={() => resolveDialog.current?.close()}>Cancel</button>
                  <button className="button primary" type="submit" disabled={update.isPending || resolutionUpload.pending || !customerMessage.trim()}>
                    {update.isPending ? 'Resolving…' : 'Resolve and send'}
                  </button>
                </div>
              </form>
            </dialog>
          </>
        )}
    </>
  )
}
