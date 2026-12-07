import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, ApiError, type Session } from '../../api'
import { helpUrl, topicLabel, type FeedbackCounts, type HelpArticle } from './HelpContent'
import { RaiseLink, usePageMetadata } from './SiteLayout'

const formattedDate = new Intl.DateTimeFormat('en', { dateStyle: 'long' })

function ArticleVote({ article }: { article: HelpArticle }) {
  const key = `acmecloud-help-vote:${article.slug}`
  const [voted, setVoted] = useState(() => {
    try { return localStorage.getItem(key) === 'submitted' } catch { return false }
  })
  const client = useQueryClient()
  const vote = useMutation({
    mutationFn: (helpful: boolean) => api<FeedbackCounts>(`/public/help/articles/${encodeURIComponent(article.slug)}/feedback`,
      { method: 'POST', body: { helpful } }),
    onSuccess: (counts) => {
      setVoted(true)
      try { localStorage.setItem(key, 'submitted') } catch { /* Keep the vote state for this visit. */ }
      client.setQueryData<HelpArticle>(['help-article', article.slug], current => current && { ...current, ...counts })
      void client.invalidateQueries({ queryKey: ['help-articles'] })
    },
  })
  return (
    <section className="help-feedback" aria-labelledby="helpful-title">
      <h2 id="helpful-title">Was this helpful?</h2>
      {voted ? <p role="status">Thanks for the feedback.</p> : (
        <div className="customer-actions">
          <button className="customer-button" type="button" disabled={vote.isPending} onClick={() => vote.mutate(true)}>Yes</button>
          <button className="customer-button" type="button" disabled={vote.isPending} onClick={() => vote.mutate(false)}>No</button>
          {vote.isPending && <span role="status">Sending feedback…</span>}
        </div>
      )}
      {vote.isError && <p className="customer-error" role="alert">{vote.error.message}</p>}
      <p className="customer-muted">{article.helpfulYes} found this helpful · {article.helpfulNo} voted no</p>
    </section>
  )
}

export default function HelpArticlePage({ session }: { session: Session | null }) {
  const { slug = '' } = useParams()
  const detail = useQuery({
    queryKey: ['help-article', slug],
    queryFn: ({ signal }) => api<HelpArticle>(`/public/help/articles/${encodeURIComponent(slug)}`, { signal }),
  })
  const article = detail.data
  usePageMetadata(article?.title ?? 'Help article', article?.summary ?? 'Read an AcmeCloud Support help article.')
  return (
    <div className="help-detail">
      <nav className="help-breadcrumb" aria-label="Breadcrumb">
        <Link to="/help">Help center</Link>
        {article && <><span aria-hidden="true">/</span><Link to={helpUrl('', article.topic)}>{topicLabel(article.topic)}</Link>
          <span aria-hidden="true">/</span><span aria-current="page">{article.title}</span></>}
      </nav>
      {!article ? (
        detail.isPending ? <p role="status">Loading help article…</p> : (
          <section className="customer-card">
            <h1>{detail.error instanceof ApiError && detail.error.status === 404 ? 'Article not found' : 'Help article unavailable'}</h1>
            <p role="alert">{detail.error?.message}</p>
            <div className="customer-actions site-section-link">
              <Link to="/help">Back to help center</Link>
              {!(detail.error instanceof ApiError && detail.error.status === 404) &&
                <button className="customer-button" type="button" onClick={() => detail.refetch()}>Try again</button>}
            </div>
          </section>
        )
      ) : (
        <>
          <article className="customer-card help-prose">
            <h1>{article.title}</h1>
            <p className="help-lead">{article.summary}</p>
            <p className="customer-muted">Last updated <time dateTime={article.updatedAt}>{formattedDate.format(new Date(article.updatedAt))}</time></p>
            <div className="help-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
                a: ({ href, children }) => <a href={href} rel="noopener noreferrer">{children}</a>,
              }}>{article.body}</ReactMarkdown>
            </div>
            <ArticleVote key={article.slug} article={article} />
          </article>
          <section className="site-closing help-cta">
            <h2>Still need help?</h2>
            <RaiseLink session={session} primary />
          </section>
        </>
      )}
    </div>
  )
}
