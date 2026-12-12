import type { FormEvent } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { api, type Session } from '../../api'
import { RequestStatus } from '../../components/portal/RequestStatus'
import { TicketTime } from '../../components/TicketLabels'
import { RaiseLink, usePageMetadata } from '../site/SiteLayout'
import { requestTabs, requestUrl, type RequestCounts, type RequestPage } from './requests'

export function MyRequestsPage({ session }: { session: Session }) {
  usePageMetadata('Your requests', 'Follow your Routewell support requests.')
  const [params, setParams] = useSearchParams()
  const tab = requestTabs.find(item => item.key === params.get('tab'))?.key ?? 'open'
  const query = (params.get('q') ?? '').trim().slice(0, 200)
  const sort = params.get('sort') === 'updatedAt,asc' ? 'updatedAt,asc' : 'updatedAt,desc'
  const page = Math.min(1_000_000, Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0))
  const apiParams = new URLSearchParams({ tab, q: query, page: String(page), sort })
  const requests = useQuery({
    queryKey: ['portal-requests', session.user.id, 'list', apiParams.toString()],
    queryFn: ({ signal }) => api<RequestPage>(`/portal/requests?${apiParams}`, { token: session.token, signal }),
    placeholderData: keepPreviousData,
    refetchInterval: 10000,
  })
  const counts = useQuery({
    queryKey: ['portal-requests', session.user.id, 'counts'],
    queryFn: ({ signal }) => api<RequestCounts>('/portal/requests/summary', { token: session.token, signal }),
    refetchInterval: 10000,
  })

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = new URLSearchParams(params)
    const value = String(new FormData(event.currentTarget).get('q')).trim()
    if (value) next.set('q', value)
    else next.delete('q')
    next.delete('page')
    setParams(next)
  }

  function change(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  const rows = requests.data?.items ?? []
  const empty = query ? 'No requests match your search.' :
    counts.data?.all === 0 || tab === 'all' ? 'No requests yet. When you raise one, you can follow it here.' :
      tab === 'open' ? 'Nothing open right now. Your resolved requests are in the Resolved tab.' :
        tab === 'waiting' ? 'No requests are waiting for you.' : 'No requests have been resolved yet.'

  return (
    <section className="portal-page">
      <div className="portal-page-heading"><h1>My requests</h1><RaiseLink session={session} primary /></div>
      <div className="portal-list-tools">
        <form className="help-search" role="search" aria-label="My requests" onSubmit={search}>
          <label className="help-search-field">
            <Search size={18} aria-hidden="true" /><span className="sr-only">Search your requests</span>
            <input key={query} type="search" name="q" defaultValue={query} maxLength={200} placeholder="Search your requests" />
          </label>
          <button type="submit" className="customer-button">Search</button>
        </form>
        <label>Sort by <select value={sort} onChange={event => change('sort', event.target.value)}>
          <option value="updatedAt,desc">Last updated</option><option value="updatedAt,asc">Oldest update</option>
        </select></label>
      </div>
      <nav className="portal-tabs" aria-label="Request status">
        {requestTabs.map(item => <button key={item.key} type="button" aria-current={item.key === tab ? 'page' : undefined}
          onClick={() => change('tab', item.key)}>
          {item.label}{counts.data && <span>{counts.data[item.key]}</span>}
        </button>)}
      </nav>
      {counts.isError && <p className="customer-error" role="alert">
        Request counts could not load.{' '}<button className="customer-button" type="button" onClick={() => counts.refetch()}>Try again</button>
      </p>}
      {requests.isPending ? <p className="customer-card" role="status">Loading your requests…</p> :
        requests.isError ? <div className="customer-card" role="alert"><p>{requests.error.message}</p>
          <button className="customer-button" type="button" onClick={() => requests.refetch()}>Try again</button></div> :
          rows.length ? (
            <ul className="portal-request-list" aria-busy={requests.isPlaceholderData}>
              {rows.map(row => (
                <li key={row.id} data-waiting={row.status.code === 'WAITING_ON_YOU'}>
                  <div className="portal-row-title"><span className="portal-ref">#{row.id}</span>
                    <Link to={requestUrl(row.id)}>{row.title}</Link></div>
                  <RequestStatus status={row.status} />
                  <p className="customer-muted">{row.latestActivity} · <TicketTime value={row.updatedAt} /></p>
                  {row.status.code === 'WAITING_ON_YOU' &&
                    <Link className="customer-button" to={requestUrl(row.id)} state={{ focusReply: true }}>Reply<span className="sr-only"> to request #{row.id}</span></Link>}
                </li>
              ))}
            </ul>
          ) : (
            <div className="customer-card customer-empty">
              <p role="status">{page ? 'There are no requests on this page.' : empty}</p>
              {page ? <button className="customer-button" type="button" onClick={() => change('page', '')}>Back to first page</button> :
                !query && counts.data?.all === 0 && <RaiseLink session={session} primary />}
            </div>
          )}
      {requests.data && requests.data.totalPages > 1 && (
        <nav className="portal-pagination" aria-label="Request pages">
          <button className="customer-button" type="button" disabled={!page || requests.isPlaceholderData}
            onClick={() => change('page', String(page - 1))}><ChevronLeft size={16} aria-hidden="true" />Previous</button>
          <span>Page {page + 1} of {requests.data.totalPages}</span>
          <button className="customer-button" type="button" disabled={page + 1 >= requests.data.totalPages || requests.isPlaceholderData}
            onClick={() => change('page', String(page + 1))}>Next<ChevronRight size={16} aria-hidden="true" /></button>
        </nav>
      )}
    </section>
  )
}
