import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, CircleAlert } from 'lucide-react'
import { api, ApiError, type Session } from '../../api'
import { ConversationMarkdown } from '../../components/ConversationMarkdown'
import { RequestStatus } from '../../components/portal/RequestStatus'
import { RequestTracker } from '../../components/portal/RequestTracker'
import { TicketTime } from '../../components/TicketLabels'
import { usePageMetadata } from '../site/SiteLayout'
import { impacts, requestUrl, type PortalRequest } from './requests'

export default function RequestDetailPage({ session }: { session: Session }) {
  const { id = '' } = useParams()
  return <RequestDetail key={id} id={id} session={session} />
}

function RequestDetail({ id, session }: { id: string; session: Session }) {
  const location = useLocation()
  const focusReply = useRef(Boolean(location.state?.focusReply))
  const replyField = useRef<HTMLTextAreaElement>(null)
  const cancelDialog = useRef<HTMLDialogElement>(null)
  const [body, setBody] = useState('')
  const client = useQueryClient()
  const key = ['portal-requests', session.user.id, 'detail', id]
  const detail = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<PortalRequest>(requestUrl(id), { token: session.token, signal }),
    refetchInterval: 10000,
  })
  const request = detail.data
  const canReply = Boolean(request?.allowedActions.includes('COMMENT'))
  usePageMetadata(request?.title ?? 'Request details', 'See the status and conversation for your AcmeCloud support request.')

  useEffect(() => {
    if (focusReply.current && canReply && replyField.current) {
      focusReply.current = false
      replyField.current.focus()
    }
  }, [canReply])

  function refresh() {
    return client.invalidateQueries({ queryKey: ['portal-requests', session.user.id] })
  }

  const send = useMutation({
    mutationFn: (message: string) => api<void>(`${requestUrl(id)}/comments`, {
      token: session.token, method: 'POST', body: { body: message },
    }),
    onMutate: async (message) => {
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<PortalRequest>(key)
      if (previous) client.setQueryData<PortalRequest>(key, {
        ...previous, timeline: [...previous.timeline, {
          type: 'COMMENT', author: { name: 'You', role: 'REQUESTER' }, body: message, at: new Date().toISOString(),
        }],
      })
      return previous
    },
    onError: (_, __, previous) => { if (previous) client.setQueryData(key, previous) },
    onSuccess: () => setBody(''),
    onSettled: refresh,
  })
  const cancel = useMutation({
    mutationFn: () => api<void>(`${requestUrl(id)}/cancel`, { token: session.token, method: 'POST' }),
    onSuccess: async () => {
      cancelDialog.current?.close()
      await refresh()
    },
  })

  function reply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (body.trim() && !send.isPending && !cancel.isPending) send.mutate(body.trim())
  }

  return (
    <section className="portal-page">
      <Link className="portal-back" to="/portal"><ArrowLeft size={16} aria-hidden="true" />My requests</Link>
      {detail.isPending ? <p className="customer-card" role="status">Loading your request…</p> :
        detail.isError ? <div className="customer-card" role="alert">
          <h1>{detail.error instanceof ApiError && detail.error.status === 404 ? 'Request not found' : 'Request unavailable'}</h1>
          <p>{detail.error.message}</p>
          {!(detail.error instanceof ApiError && detail.error.status === 404) &&
            <button className="customer-button" type="button" onClick={() => detail.refetch()}>Try again</button>}
        </div> : request && (
          <>
            <header className="portal-detail-heading">
              <div><span className="portal-ref">#{request.id}</span><h1>{request.title}</h1></div>
              <RequestStatus status={request.status} />
            </header>
            {request.status.code === 'CANCELLED' ? <p className="portal-cancelled">
              Cancelled · <TicketTime value={request.updatedAt} detailed />
            </p> : <div className="customer-card portal-tracker">
              <RequestTracker steps={request.tracker} closed={request.status.code === 'CLOSED'} />
              {request.status.code === 'LINKED' && <p>We are already working on this issue. Updates appear here.</p>}
            </div>}
            <div className="portal-detail-grid">
              <div className="portal-activity">
                {request.status.code === 'WAITING_ON_YOU' && <div className="portal-waiting">
                  <CircleAlert size={23} aria-hidden="true" />
                  <p>We need more information from you. Reply below so we can continue.</p>
                  <button className="customer-button" type="button" onClick={() => replyField.current?.focus()}>Write a reply</button>
                </div>}
                <section className="customer-card" aria-labelledby="activity-heading">
                  <h2 id="activity-heading">Activity</h2>
                  <ol className="portal-timeline">
                    <li className="portal-message">
                      <div className="portal-message-meta"><span className="customer-avatar" aria-hidden="true">Y</span>
                        <strong>You</strong><TicketTime value={request.createdAt} detailed /></div>
                      <p className="portal-description">{request.description}</p>
                    </li>
                    {request.timeline.map((item, index) => item.type === 'COMMENT' ? (
                      <li className="portal-message" key={`comment-${index}`}>
                        <div className="portal-message-meta">
                          <span className="customer-avatar" aria-hidden="true">{item.author.name.slice(0, 1).toUpperCase()}</span>
                          <strong>{item.author.name}</strong>{item.author.role === 'SUPPORT' && <span className="portal-support-tag">Support team</span>}
                          <TicketTime value={item.at} detailed />
                        </div>
                        <ConversationMarkdown body={item.body} />
                      </li>
                    ) : <li className="portal-event" key={`event-${index}`}><span>{item.label}</span><TicketTime value={item.at} detailed /></li>)}
                  </ol>
                  {canReply ? (
                    <form className="customer-form" onSubmit={reply}>
                      <div className="portal-field">
                        <label htmlFor="portal-reply">Write a reply</label>
                        <textarea id="portal-reply" ref={replyField} rows={4} maxLength={5000} required value={body}
                          readOnly={send.isPending} onChange={event => setBody(event.target.value)}
                          onKeyDown={event => {
                            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                              event.preventDefault()
                              event.currentTarget.form?.requestSubmit()
                            }
                          }} />
                      </div>
                      <button className="customer-button customer-primary" type="submit" disabled={!body.trim() || send.isPending || cancel.isPending}>
                        {send.isPending ? 'Sending reply…' : 'Send reply'}
                      </button>
                    </form>
                  ) : <p className="portal-replies-closed">{request.status.code === 'CANCELLED' ? 'This request was cancelled.' :
                    request.status.code === 'RESOLVED' ? 'Our team resolved this request.' : 'This request is closed. If you still need help, raise a new request.'}</p>}
                  {send.isSuccess && <p role="status">Reply sent</p>}
                  {send.error && <p className="customer-error" role="alert">{send.error.message}</p>}
                </section>
              </div>
              <aside className="customer-card portal-details">
                <h2>Details</h2>
                <dl>
                  <div><dt>Status</dt><dd>{request.status.label}</dd></div>
                  <div><dt>Reference</dt><dd>#{request.id}</dd></div>
                  <div><dt>Created</dt><dd><TicketTime value={request.createdAt} detailed /></dd></div>
                  <div><dt>Updated</dt><dd><TicketTime value={request.updatedAt} /></dd></div>
                  {request.handledBy && <div><dt>Handled by</dt><dd>{request.handledBy}</dd></div>}
                  {request.impact && <div><dt>Impact</dt><dd>{impacts.find(impact => impact.code === request.impact)?.label}</dd></div>}
                </dl>
                {request.allowedActions.includes('CANCEL') &&
                  <button className="customer-button portal-danger" type="button" disabled={send.isPending}
                    onClick={() => { cancel.reset(); cancelDialog.current?.showModal() }}>Cancel request</button>}
                {cancel.isSuccess && <p role="status">Request cancelled</p>}
              </aside>
            </div>
            <dialog className="customer-card portal-dialog" ref={cancelDialog} aria-labelledby="request-cancel-title"
              onCancel={event => { if (cancel.isPending) event.preventDefault() }}>
              <h2 id="request-cancel-title">Cancel request #{request.id}?</h2>
              <p>This closes the conversation for this request.</p>
              {cancel.error && <p className="customer-error" role="alert">{cancel.error.message}</p>}
              <div className="customer-actions">
                <button className="customer-button" type="button" autoFocus disabled={cancel.isPending}
                  onClick={() => cancelDialog.current?.close()}>Keep request</button>
                <button className="customer-button portal-danger" type="button" disabled={cancel.isPending}
                  onClick={() => cancel.mutate()}>{cancel.isPending ? 'Cancelling…' : 'Cancel request'}</button>
              </div>
            </dialog>
          </>
        )}
    </section>
  )
}
