import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, type Session } from '../api'
import { TicketTime } from './TicketLabels'

type Notice = { id: number; ticketId: number | null; message: string; readAt: string | null; createdAt: string }
type Feed = { items: Notice[]; unreadCount: number }

export function NotificationBell({ session }: { session: Session }) {
  const requester = session.user.role === 'REQUESTER'
  const base = requester ? '/portal/notifications' : '/notifications'
  const key = ['notifications', session.user.id]
  const panel = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const client = useQueryClient()
  const feed = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<Feed>(base, { token: session.token, signal }),
    refetchInterval: 20000,
  })
  const mark = useMutation({
    mutationFn: (id: number | 'all') => api<void>(`${base}/${id === 'all' ? 'read-all' : `${id}/read`}`, {
      token: session.token, method: 'POST',
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  })
  const unread = feed.data?.unreadCount ?? 0
  return (
    <details className="notification-bell" ref={panel} onToggle={event => {
      if (event.currentTarget.open) void feed.refetch()
    }} onKeyDown={event => {
      if (event.key === 'Escape' && panel.current?.open) {
        panel.current.open = false
        trigger.current?.focus()
      }
    }}>
      <summary ref={trigger} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="notification-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </summary>
      <section className="notification-panel" aria-label="Notifications">
        <div className="notification-heading"><strong>Notifications</strong>
          {unread > 0 && <button className="notification-action" type="button" disabled={mark.isPending}
            onClick={() => mark.mutate('all')}>Mark all as read</button>}
        </div>
        {mark.isError && <p className="notification-message" role="alert">{mark.error.message}</p>}
        {feed.isPending ? <p className="notification-message" role="status">Loading notifications…</p>
          : feed.isError ? <p className="notification-message" role="alert">Notifications could not load.{' '}
            <button className="notification-action" type="button" onClick={() => feed.refetch()}>Try again</button></p>
            : !feed.data.items.length ? <p className="notification-message">You are all caught up.</p>
              : <ul className="notification-list">{feed.data.items.map(item => {
                const content = <><span className="notification-dot" data-unread={!item.readAt} aria-hidden="true" />
                  <span>{!item.readAt && <span className="sr-only">Unread. </span>}{item.message}
                    <small><TicketTime value={item.createdAt} /></small></span></>
                return <li key={item.id}>{item.ticketId ? (
                  <Link to={requester ? `/portal/requests/${item.ticketId}` : `/app/tickets/${item.ticketId}`}
                    onClick={() => {
                      if (!item.readAt) mark.mutate(item.id)
                      if (panel.current) panel.current.open = false
                    }}>{content}</Link>
                ) : <button type="button" onClick={() => mark.mutate(item.id)}>{content}</button>}</li>
              })}</ul>}
      </section>
    </details>
  )
}
