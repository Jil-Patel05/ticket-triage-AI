import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { api, type Session, type TicketDetail } from '../api'
import { CategoryBadge, PriorityBadge, StatusBadge, TicketTime } from '../components/TicketLabels'

export function TicketDetailPage({ session }: { session: Session }) {
  const { id } = useParams()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const navigate = useNavigate()
  const client = useQueryClient()
  const detail = useQuery({
    queryKey: ['ticket', id],
    queryFn: ({ signal }) => api<TicketDetail>(`/tickets/${id}`, { token: session.token, signal }),
  })
  const remove = useMutation({
    mutationFn: () => api<void>(`/tickets/${id}`, { token: session.token, method: 'DELETE' }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['tickets'] })
      navigate('/tickets', { replace: true })
      client.removeQueries({ queryKey: ['ticket', id] })
    },
  })
  const ticket = detail.data?.ticket

  return (
    <>
      <Link className="back-link" to="/tickets"><ArrowLeft size={16} aria-hidden="true" />Tickets</Link>
      {detail.isPending ? <div className="queue-panel form-panel" role="status">Loading ticket…</div> :
        detail.isError ? <div className="queue-panel form-panel" role="alert">
          <p>{detail.error.message}</p>
          <button type="button" className="button" onClick={() => detail.refetch()}>Try again</button>
        </div> : ticket && (
          <>
            <div className="detail-heading">
              <div><span className="ticket-id">#{ticket.id}</span><h1>{ticket.title}</h1></div>
              <div className="button-row">
                {ticket.status === 'NEW' && <Link className="button" to={`/tickets/${id}/edit`}><Pencil size={16} aria-hidden="true" />Edit ticket</Link>}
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
            <div className="detail-grid">
              <div className="detail-main">
                <section className="queue-panel detail-panel" aria-labelledby="ticket-description">
                  <div className="detail-meta"><StatusBadge status={ticket.status} /><TicketTime value={ticket.createdAt} detailed /></div>
                  <h2 id="ticket-description">Description</h2>
                  <p className="ticket-body">{ticket.description}</p>
                  {ticket.requesterName && <dl className="detail-facts"><div><dt>Requester</dt><dd>{ticket.requesterName}</dd></div>{ticket.requesterEmail && <div><dt>Email</dt><dd>{ticket.requesterEmail}</dd></div>}</dl>}
                </section>
                {ticket.resolutionNotes && <section className="queue-panel detail-panel" aria-labelledby="ticket-resolution"><h2 id="ticket-resolution">Resolution</h2><p className="ticket-body">{ticket.resolutionNotes}</p></section>}
              </div>
              <aside className="detail-side">
                <section className="queue-panel detail-panel" aria-labelledby="ticket-routing">
                  <h2 id="ticket-routing">Ticket fields</h2>
                  <dl className="detail-facts">
                    <div><dt>Category</dt><dd><CategoryBadge category={ticket.category} /></dd></div>
                    <div><dt>Priority</dt><dd><PriorityBadge priority={ticket.priority} urgent={ticket.isUrgent} /></dd></div>
                    <div><dt>Team</dt><dd>{ticket.team?.name ?? 'Unrouted'}</dd></div>
                    <div><dt>Assignee</dt><dd>{ticket.assignee?.fullName ?? 'Unassigned'}</dd></div>
                  </dl>
                </section>
                <section className="queue-panel detail-panel" aria-labelledby="ticket-ai">
                  <h2 id="ticket-ai"><Sparkles size={18} aria-hidden="true" />AI suggestions</h2>
                  <p className="text-ink-muted">There are no suggestions for this ticket yet.</p>
                </section>
              </aside>
            </div>
          </>
        )}
    </>
  )
}
