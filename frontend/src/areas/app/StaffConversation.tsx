import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LockKeyhole } from 'lucide-react'
import { api, type Attachment, type StaffSession, type Status, type Ticket } from '../../api'
import { AttachmentGallery, AttachmentPicker, useAttachmentUpload } from '../../components/Attachments'
import { ConversationMarkdown } from '../../components/ConversationMarkdown'
import { statusLabels, TicketTime } from '../../components/TicketLabels'

type Visibility = 'PUBLIC' | 'INTERNAL'
type StaffEntry = {
  id: number; at: string; type: string; author: string | null; body: string | null
  visibility: Visibility | null; fromStatus: Status | null; toStatus: Status | null; attachments: Attachment[]
}

function eventLabel(entry: StaffEntry) {
  if (entry.type === 'STATUS_CHANGED' && entry.toStatus) return `Status changed to ${statusLabels[entry.toStatus]}`
  const labels: Record<string, string> = {
    CREATED: 'Ticket created', ASSIGNED: 'Assignee changed', TEAM_CHANGED: 'Team changed',
    CATEGORY_CHANGED: 'Category changed', TRIAGED: 'Triage finished', RESOLVED: 'Ticket resolved',
    CANCELLED: 'Request cancelled', CLOSED: 'Request closed', REOPENED: 'Request reopened', RATED: 'Support rated',
  }
  return labels[entry.type] ?? 'Ticket updated'
}

export function StaffConversation({ session, ticket }: { session: StaffSession; ticket: Ticket }) {
  const client = useQueryClient()
  const [visibility, setVisibility] = useState<Visibility>('PUBLIC')
  const [drafts, setDrafts] = useState<Record<Visibility, string>>({ PUBLIC: '', INTERNAL: '' })
  const [wait, setWait] = useState(false)
  const publicUpload = useAttachmentUpload(session)
  const internalUpload = useAttachmentUpload(session)
  const allowed = session.user.role === 'ADMIN' || !ticket.team || session.user.teamId === ticket.team.id
  const publicOpen = !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(ticket.status)
  const mode = publicOpen ? visibility : 'INTERNAL'
  const upload = mode === 'PUBLIC' ? publicUpload : internalUpload
  const body = drafts[mode]
  const canWait = mode === 'PUBLIC' && ticket.status === 'IN_PROGRESS'
  const key = ['staff-conversation', String(ticket.id)]
  const thread = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<StaffEntry[]>(`/tickets/${ticket.id}/conversation`, { token: session.token, signal }),
    refetchInterval: 10000,
  })
  const send = useMutation({
    mutationFn: (message: { body: string; visibility: Visibility; waitForCustomer: boolean; attachmentIds: number[] }) => api<void>(`/tickets/${ticket.id}/comments`, {
      token: session.token, method: 'POST', body: message,
    }),
    onSuccess: async (_, message) => {
      setDrafts(previous => ({ ...previous, [message.visibility]: '' }))
      if (message.visibility === 'PUBLIC') publicUpload.clear()
      else internalUpload.clear()
      setWait(false)
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ['ticket', String(ticket.id)] }),
        client.invalidateQueries({ queryKey: ['tickets'] }),
      ])
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (allowed && body.trim() && !send.isPending && !upload.pending) {
      send.mutate({ body: body.trim(), visibility: mode, waitForCustomer: canWait && wait,
        attachmentIds: upload.files.map(file => file.id) })
    }
  }

  return (
    <section className="queue-panel detail-panel staff-conversation">
      <h2>Conversation</h2>
      {thread.isPending ? <p role="status">Loading conversation…</p> :
        thread.isError ? <div role="alert"><p>{thread.error.message}</p>
          <button className="button" type="button" onClick={() => thread.refetch()}>Try again</button></div> :
          thread.data.length ? <ol className="staff-thread">
            {thread.data.map(entry => entry.type === 'COMMENT_ADDED' && entry.body ? (
              <li key={entry.id} className="staff-message" data-internal={entry.visibility === 'INTERNAL'}>
                <div className="staff-thread-meta"><strong>{entry.author}</strong><TicketTime value={entry.at} detailed /></div>
                {entry.visibility === 'INTERNAL' && <p className="staff-note-label">
                  <LockKeyhole size={14} aria-hidden="true" />Internal note · Staff only
                </p>}
                <ConversationMarkdown body={entry.body} />
                <AttachmentGallery session={session} files={entry.attachments} />
              </li>
            ) : <li key={entry.id} className="staff-thread-event">
              <span>{eventLabel(entry)}{entry.author && ` · ${entry.author}`}</span><TicketTime value={entry.at} detailed />
            </li>)}
          </ol> : <p className="text-ink-muted">No conversation yet.</p>}
      {allowed ? (
        <form className="form-stack" onSubmit={submit} onPaste={send.isPending ? undefined : upload.paste}>
          <div className="button-row" role="group" aria-label="Message visibility">
            <button className="button" type="button" aria-pressed={mode === 'PUBLIC'} disabled={!publicOpen || send.isPending}
              onClick={() => { setVisibility('PUBLIC'); setWait(false) }}>Reply to customer</button>
            <button className="button" type="button" aria-pressed={mode === 'INTERNAL'} disabled={send.isPending}
              onClick={() => { setVisibility('INTERNAL'); setWait(false) }}>Internal note</button>
          </div>
          <div className="field">
            <label htmlFor="staff-reply">{mode === 'INTERNAL' ? 'Write an internal note' : 'Write a public reply'}</label>
            <textarea id="staff-reply" className="control" rows={4} value={body} required maxLength={5000} readOnly={send.isPending}
              onChange={event => setDrafts({ ...drafts, [mode]: event.target.value })} onKeyDown={event => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }} />
          </div>
          {canWait && <label className="staff-wait"><input type="checkbox" checked={wait} disabled={send.isPending}
            onChange={event => setWait(event.target.checked)} />Wait for customer</label>}
          <AttachmentPicker upload={upload} session={session} disabled={send.isPending} />
          {send.isSuccess && <p role="status">Message sent</p>}
          {send.error && <p className="error-text" role="alert">{send.error.message}</p>}
          <div><button className="button primary" type="submit" disabled={!body.trim() || send.isPending || upload.pending}>
            {send.isPending ? 'Sending…' : mode === 'INTERNAL' ? 'Add internal note' : 'Send reply'}
          </button></div>
        </form>
      ) : <p className="text-ink-muted">Only the assigned team can add messages.</p>}
    </section>
  )
}
