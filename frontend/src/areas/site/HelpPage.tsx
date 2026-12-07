import { Link, useSearchParams } from 'react-router-dom'
import type { Session } from '../../api'
import { ArticleListState, HelpSearch, helpUrl, topicLabel, topics, useArticleList } from './HelpContent'
import { RaiseLink, usePageMetadata } from './SiteLayout'

export function HelpPage({ session }: { session: Session | null }) {
  usePageMetadata('Help center', 'Search AcmeCloud help articles by keyword or browse topics such as billing, account access, and integrations.')
  const [params] = useSearchParams()
  const query = (params.get('q') ?? '').trim().slice(0, 200)
  const topic = topics.find(([id]) => id === params.get('topic'))?.[0]
  const articles = useArticleList(query, topic, 50)
  return (
    <>
      <section className="help-heading">
        <h1>Help center</h1>
        <HelpSearch query={query} topic={topic} />
        <nav aria-label="Help topics">
          <ul className="site-topic-links">
            <li><Link to={helpUrl(query)} aria-current={!topic ? 'page' : undefined}>All topics</Link></li>
            {topics.map(([id, label]) => <li key={id}>
              <Link to={helpUrl(query, id)} aria-current={topic === id ? 'page' : undefined}>{label}</Link>
            </li>)}
          </ul>
        </nav>
      </section>
      <section className="site-section help-results">
        <h2>{query ? 'Search results' : topic ? topicLabel(topic) : 'Popular help articles'}</h2>
        {query && articles.data && <p className="customer-muted" role="status">
          {articles.data.length} {articles.data.length === 1 ? 'article' : 'articles'} for “{query}”
        </p>}
        <ArticleListState query={articles} showTopic filtered={Boolean(topic || query)} />
        {articles.data?.length === 0 && <div className="site-section-link"><RaiseLink session={session} primary /></div>}
      </section>
    </>
  )
}
