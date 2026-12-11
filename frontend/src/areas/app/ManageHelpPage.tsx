import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Session } from '../../api'
import { topicLabel, topics, type Topic } from '../site/HelpContent'

type ArticleInput = { slug: string; title: string; summary: string; body: string; topic: Topic; published: boolean }
type Article = ArticleInput & { id: number }
const endpoint = '/admin/help/articles'
const emptyArticle: ArticleInput = { slug: '', title: '', summary: '', body: '', topic: 'GETTING_STARTED', published: false }

export function ManageHelpPage({ session }: { session: Session }) {
  const [selected, select] = useState<Article | null | undefined>(undefined)
  const articles = useQuery({
    queryKey: ['admin-help'],
    queryFn: ({ signal }) => api<Article[]>(endpoint, { token: session.token, signal }),
  })
  return (
    <section className="report-page">
      <div className="report-heading">
        <h1>Help articles</h1>
        <button className="button primary" type="button" onClick={() => select(null)}>New article</button>
      </div>
      {selected !== undefined && <ArticleEditor key={selected?.id ?? 'new'} session={session} article={selected} close={() => select(undefined)} />}
      <section className="report-card">
        <h2>Article library</h2>
        {articles.isPending ? <p role="status">Loading articles…</p> : articles.isError ? (
          <p role="alert">{articles.error.message} <button className="button" onClick={() => articles.refetch()}>Try again</button></p>
        ) : !articles.data.length ? <p>No articles yet.</p> : (
          <ul className="admin-content-list">
            {articles.data.map(article => <li key={article.id}>
              <div><strong>{article.title}</strong><p className="report-meta">{topicLabel(article.topic)} · {article.published ? 'Published' : 'Draft'}</p></div>
              <button type="button" className="button" onClick={() => select(article)}
                aria-label={`Edit ${article.title}`}>Edit</button>
            </li>)}
          </ul>
        )}
      </section>
    </section>
  )
}

function ArticleEditor({ session, article, close }: { session: Session; article: Article | null; close: () => void }) {
  const [edit, setEdit] = useState<ArticleInput>(article ?? emptyArticle)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (mode: 'save' | 'delete') => api<Article | void>(article ? `${endpoint}/${article.id}` : endpoint, {
      token: session.token, method: mode === 'delete' ? 'DELETE' : article ? 'PUT' : 'POST',
      body: mode === 'save' ? edit : undefined,
    }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['admin-help'] })
      void client.invalidateQueries({ queryKey: ['help-articles'] })
      close()
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!save.isPending) save.mutate('save')
  }
  return (
    <section className="report-card">
      <h2>{article ? 'Edit article' : 'New article'}</h2>
      <form className="admin-content-form" onSubmit={submit}>
        <label>Title<input className="control" autoFocus required maxLength={200} value={edit.title}
          onChange={event => setEdit({ ...edit, title: event.target.value })} /></label>
        <label>Article address<input className="control" required maxLength={120} pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          aria-describedby="article-address-hint" value={edit.slug} onChange={event => setEdit({ ...edit, slug: event.target.value })} />
          <small id="article-address-hint" className="report-meta">Use lowercase letters, numbers, and hyphens.</small>
        </label>
        <label>Topic<select className="control" value={edit.topic} onChange={event => setEdit({ ...edit, topic: event.target.value as Topic })}>
          {topics.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Summary<textarea className="control" required rows={2} maxLength={300} value={edit.summary}
          onChange={event => setEdit({ ...edit, summary: event.target.value })} /></label>
        <label>Article body (Markdown)<textarea className="control" required rows={9} maxLength={20000} value={edit.body}
          onChange={event => setEdit({ ...edit, body: event.target.value })} /></label>
        <label className="admin-content-check"><input type="checkbox" checked={edit.published}
          onChange={event => setEdit({ ...edit, published: event.target.checked })} /> Published in the help center</label>
        {save.isError && <p role="alert">{save.error.message}</p>}
        <div className="admin-content-actions">
          <button className="button primary" type="submit" disabled={save.isPending}>{save.isPending ? 'Working…' : 'Save article'}</button>
          <button className="button" type="button" disabled={save.isPending} onClick={close}>Cancel</button>
          {article && !confirmDelete && <button className="button" type="button" disabled={save.isPending}
            onClick={() => setConfirmDelete(true)}>Delete article</button>}
        </div>
        {confirmDelete && <div role="group" aria-label="Confirm article deletion">
          <p>Delete this article from the help center?</p>
          <div className="admin-content-actions">
            <button className="button" type="button" disabled={save.isPending} onClick={() => save.mutate('delete')}>Confirm deletion</button>
            <button className="button" type="button" disabled={save.isPending} onClick={() => setConfirmDelete(false)}>Keep article</button>
          </div>
        </div>}
      </form>
    </section>
  )
}
