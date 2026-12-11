import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Session } from '../../api'

const levels = ['INFO', 'WARNING', 'INCIDENT'] as const
type NoticeInput = { message: string; severity: typeof levels[number]; active: boolean }
type Notice = NoticeInput & { id: number; endedAt: string | null }
const endpoint = '/admin/announcements'
const emptyNotice: NoticeInput = { message: '', severity: 'INFO', active: false }
const levelLabel = (level: NoticeInput['severity']) => level[0] + level.slice(1).toLowerCase()

export function ManageNoticesPage({ session }: { session: Session }) {
  const [selected, select] = useState<Notice | null | undefined>(undefined)
  const client = useQueryClient()
  const list = useQuery({
    queryKey: ['admin-notices'],
    queryFn: ({ signal }) => api<Notice[]>(endpoint, { token: session.token, signal }),
  })
  const toggle = useMutation({
    mutationFn: ({ id, message, severity, active }: Notice) => api<Notice>(`${endpoint}/${id}`, {
      token: session.token, method: 'PUT', body: { message, severity, active: !active },
    }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['admin-notices'] }) },
  })
  return (
    <section className="report-page">
      <div className="report-heading">
        <h1>Service notices</h1>
        <button className="button primary" type="button" onClick={() => select(null)}>New notice</button>
      </div>
      {selected !== undefined && <NoticeEditor key={selected?.id ?? 'new'} notice={selected} session={session} close={() => select(undefined)} />}
      <section className="report-card">
        <h2>Notices</h2>
        {toggle.isError && <p role="alert">{toggle.error.message}</p>}
        {list.isPending ? <p role="status">Loading notices…</p> : list.isError ? (
          <p role="alert">{list.error.message} <button className="button" onClick={() => list.refetch()}>Try again</button></p>
        ) : !list.data.length ? <p>No notices yet.</p> : (
          <ul className="admin-content-list">
            {list.data.map(notice => <li key={notice.id}>
              <div><strong>{notice.message}</strong><p className="report-meta">{levelLabel(notice.severity)} · {notice.active ? 'Active' : notice.endedAt ? 'Ended' : 'Draft'}</p></div>
              <div className="admin-content-actions">
                <button className="button" type="button" onClick={() => select(notice)} aria-label={`Edit notice: ${notice.message}`}>Edit</button>
                <button className="button" type="button" disabled={toggle.isPending || selected?.id === notice.id}
                  onClick={() => toggle.mutate(notice)} aria-label={`${notice.active ? 'End' : 'Activate'} notice: ${notice.message}`}>
                  {notice.active ? 'End notice' : 'Activate'}
                </button>
              </div>
            </li>)}
          </ul>
        )}
      </section>
    </section>
  )
}

function NoticeEditor({ notice, session, close }: { notice: Notice | null; session: Session; close: () => void }) {
  const [edit, setEdit] = useState<NoticeInput>(notice ?? emptyNotice)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (mode: 'save' | 'delete') => api<Notice | void>(notice ? `${endpoint}/${notice.id}` : endpoint, {
      token: session.token, method: mode === 'delete' ? 'DELETE' : notice ? 'PUT' : 'POST',
      body: mode === 'save' ? edit : undefined,
    }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['admin-notices'] })
      close()
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!save.isPending) save.mutate('save')
  }
  return (
    <section className="report-card">
      <h2>{notice ? 'Edit notice' : 'New notice'}</h2>
      <form className="admin-content-form" onSubmit={submit}>
        <label>Message<textarea className="control" autoFocus required rows={3} maxLength={300} value={edit.message}
          onChange={event => setEdit({ ...edit, message: event.target.value })} /></label>
        <label>Severity<select className="control" value={edit.severity}
          onChange={event => setEdit({ ...edit, severity: event.target.value as NoticeInput['severity'] })}>
          {levels.map(level => <option key={level} value={level}>{levelLabel(level)}</option>)}
        </select></label>
        <label className="admin-content-check"><input type="checkbox" checked={edit.active}
          onChange={event => setEdit({ ...edit, active: event.target.checked })} /> Show notice on the public site</label>
        {save.isError && <p role="alert">{save.error.message}</p>}
        <div className="admin-content-actions">
          <button className="button primary" type="submit" disabled={save.isPending}>{save.isPending ? 'Working…' : 'Save notice'}</button>
          <button className="button" type="button" disabled={save.isPending} onClick={close}>Cancel</button>
          {notice && !confirmDelete && <button className="button" type="button" disabled={save.isPending}
            onClick={() => setConfirmDelete(true)}>Delete notice</button>}
        </div>
        {confirmDelete && <div role="group" aria-label="Confirm notice deletion">
          <p>Permanently delete this service notice?</p>
          <div className="admin-content-actions">
            <button className="button" type="button" disabled={save.isPending} onClick={() => save.mutate('delete')}>Confirm deletion</button>
            <button className="button" type="button" disabled={save.isPending} onClick={() => setConfirmDelete(false)}>Keep notice</button>
          </div>
        </div>}
      </form>
    </section>
  )
}
