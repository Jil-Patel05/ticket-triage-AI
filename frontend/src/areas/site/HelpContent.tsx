import type { FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { api } from '../../api'
import { useReducedMotion } from 'motion/react'
import * as motion from 'motion/react-m'
import { routeEase } from '../../components/SiteMotion'

export const topics = [
  ['GETTING_STARTED', 'Getting started'],
  ['LOGIN_ACCESS', 'Login and access'],
  ['BILLING', 'Billing'],
  ['INTEGRATIONS', 'Integrations and API'],
  ['TROUBLESHOOTING', 'Troubleshooting'],
] as const

export type Topic = typeof topics[number][0]
export type ArticleSummary = { slug: string; title: string; summary: string; topic: Topic }
export type FeedbackCounts = { helpfulYes: number; helpfulNo: number }
export type HelpArticle = ArticleSummary & FeedbackCounts & { body: string; updatedAt: string }

export function topicLabel(topic: Topic) {
  return topics.find(([id]) => id === topic)?.[1]
}

export function helpUrl(query = '', topic?: Topic) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (topic) params.set('topic', topic)
  return params.size ? `/help?${params}` : '/help'
}

export function HelpSearch({ query = '', topic, example = false }: { query?: string; topic?: Topic; example?: boolean }) {
  const navigate = useNavigate()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get('q')).trim()
    navigate(helpUrl(query, topic))
  }
  return (
    <form className="help-search" aria-label="Help articles" role="search" onSubmit={submit}>
      <label className="help-search-field" data-example={example}>
        <Search size={19} aria-hidden="true" />
        <span className="sr-only">Search help articles</span>
        <input key={query} type="search" name="q" maxLength={200} defaultValue={query}
          placeholder={example ? 'Search help articles, for example: reset my password' : 'Search help articles'} />
        {example && <span className="help-search-compact" aria-hidden="true">Search help articles</span>}
      </label>
      <button className="customer-button customer-primary" type="submit">Search</button>
    </form>
  )
}

export function useArticleList(query: string, topic: Topic | undefined, limit: number) {
  const params = new URLSearchParams({ limit: String(limit) })
  if (query) params.set('q', query)
  if (topic) params.set('topic', topic)
  return useQuery({
    queryKey: ['help-articles', query, topic, limit],
    queryFn: ({ signal }) => api<ArticleSummary[]>(`/public/help/${query ? 'search' : 'articles'}?${params}`, { signal }),
  })
}

export function ArticleRows({ articles, showTopic = false }: { articles: ArticleSummary[]; showTopic?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <ul className="help-article-list">
      {articles.map((article, index) => (
        <motion.li key={article.slug} initial={false}
          whileInView={reduced ? undefined : { opacity: [0, 1], y: [12, 0] }} viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: routeEase, delay: Math.min(index, 6) * 0.06 }}>
          <Link className="help-article-row" to={`/help/${article.slug}`}>
            <span><strong>{article.title}</strong><span className="help-article-summary">{article.summary}</span></span>
            {showTopic && <span className="help-topic-label">{topicLabel(article.topic)}</span>}
          </Link>
        </motion.li>
      ))}
    </ul>
  )
}

export function ArticleListState({ query, showTopic = false, filtered = false }: {
  query: ReturnType<typeof useArticleList>; showTopic?: boolean; filtered?: boolean
}) {
  if (!query.data) {
    if (query.isError) {
      return (
        <div className="customer-card" role="alert">
          <p>We could not load the help articles.</p>
          <button className="customer-button" type="button" onClick={() => query.refetch()}>Try again</button>
        </div>
      )
    }
    return <p className="help-list-state" role="status">Loading help articles…</p>
  }
  if (!query.data.length) {
    return <p className="customer-card customer-empty" role="status">{filtered
      ? 'No close matches. Try describing the problem in different words, or raise a request.'
      : 'No help articles are available yet.'}</p>
  }
  return <ArticleRows articles={query.data} showTopic={showTopic} />
}

export function PopularArticles({ limit }: { limit: number }) {
  const results = useArticleList('', undefined, limit)
  return (
    <section className="site-section">
      <h2>Popular help articles</h2>
      <ArticleListState query={results} />
      <Link className="site-section-link" to="/help">Browse the help center</Link>
    </section>
  )
}
