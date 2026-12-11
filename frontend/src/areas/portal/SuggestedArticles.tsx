import { useEffect, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type Session } from '../../api'
import type { ArticleSummary } from '../site/HelpContent'

type Suggestion = ArticleSummary & { strong: boolean }

export function SuggestedArticles({ title, session, disabled, answerError, onAnswer, children }: {
  title: string; session: Session; disabled: boolean; answerError?: string; onAnswer: (slug: string) => void; children: ReactNode
}) {
  const summary = title.trim()
  const [query, setQuery] = useState('')
  const [dismissed, dismiss] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(summary), 450)
    return () => window.clearTimeout(timer)
  }, [summary])
  const suggestions = useQuery({
    queryKey: ['help-suggestions', session.user.id, query],
    queryFn: ({ signal }) => api<Suggestion[]>(`/public/help/suggest?${new URLSearchParams({ q: query })}`, { signal }),
    enabled: query.length >= 6 && query === summary,
    staleTime: 60000,
    retry: false,
  })
  const visible = query.length >= 6 && query === summary && query !== dismissed
  const matches = visible ? suggestions.data ?? [] : []
  const featured = matches[0]?.strong ? matches[0] : undefined
  const remaining = featured ? matches.slice(1) : matches
  return (
    <div className="portal-raise-grid">
      <div className="portal-featured-article" aria-live="polite">
        {featured && <section className="customer-card" aria-labelledby="featured-article-heading">
          <h2 id="featured-article-heading">This article may answer your question</h2>
          <SuggestionDetails article={featured} disabled={disabled} onAnswer={onAnswer} onDismiss={() => dismiss(query)} />
        </section>}
      </div>
      {children}
      <aside className="customer-card portal-suggestions" aria-labelledby="suggestions-heading">
        <h2 id="suggestions-heading">Suggested help articles</h2>
        <div aria-live="polite">
          {!remaining.length ? (
            <p className="customer-muted">{featured ? 'See the suggested article above.'
              : query === dismissed && query ? 'Suggestions dismissed for this summary.'
              : summary.length < 6 ? 'Add a summary to see related help.'
              : !visible || suggestions.isPending ? 'Looking for related help…'
              : suggestions.isError ? 'Suggestions are unavailable. You can still send your request.'
              : 'No close matches for this summary.'}</p>
          ) : <ul>
            {remaining.map(article => <li key={article.slug}>
              <SuggestionDetails article={article} disabled={disabled} onAnswer={onAnswer} />
            </li>)}
          </ul>}
          {answerError && <p className="customer-error" role="alert">{answerError}</p>}
        </div>
      </aside>
    </div>
  )
}

function SuggestionDetails({ article, disabled, onAnswer, onDismiss }: {
  article: Suggestion; disabled: boolean; onAnswer: (slug: string) => void; onDismiss?: () => void
}) {
  return (
    <>
      <strong>{article.title}</strong>
      <p>{article.summary}</p>
      <div className="customer-actions">
        <Link className="customer-button" to={`/help/${article.slug}`}>Read the article<span className="sr-only">: {article.title}</span></Link>
        <button className="customer-button" type="button" disabled={disabled}
          onClick={() => onAnswer(article.slug)}>This answered my question<span className="sr-only">: {article.title}</span></button>
        {onDismiss && <button className="customer-button" type="button" disabled={disabled} onClick={onDismiss}>No, continue</button>}
      </div>
    </>
  )
}
