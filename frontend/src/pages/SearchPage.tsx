import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { searchTickets, type SearchMode, type Session } from '../api'
import { similarityLabel, StatusBadge } from '../components/TicketLabels'

export function SearchPage({ session }: { session: Session }) {
  const [params, setParams] = useSearchParams()
  const mode: SearchMode = params.get('mode') === 'keyword' ? 'keyword' : 'semantic'
  const query = params.get('q')?.trim() ?? ''
  const [input, setInput] = useState(query)
  useEffect(() => { setInput(query) }, [query])

  const results = useQuery({
    queryKey: ['search', mode, query],
    enabled: Boolean(query),
    queryFn: ({ signal }) => searchTickets(mode, query, session.token, signal),
  })

  function search(value: string, nextMode: SearchMode) {
    const selection = new URLSearchParams()
    if (value.trim()) selection.set('q', value.trim())
    if (nextMode === 'keyword') selection.set('mode', nextMode)
    if (value.trim() === query && nextMode === mode && query) void results.refetch()
    else setParams(selection)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    search(input, mode)
  }

  return (
    <>
      <h1>Search tickets</h1>
      <section className="queue-panel search-panel" aria-label="Ticket search">
        <form onSubmit={submit} role="search" className="search-form">
          <label className="field">Describe the issue
            <input className="control" type="search" maxLength={200} value={input} onChange={(event) => setInput(event.target.value)} />
          </label>
          <button type="submit" className="button primary"><Search size={17} aria-hidden="true" />Search</button>
        </form>
        <div className="button-row search-modes" role="group" aria-label="Search method">
          <button className="button" type="button" aria-pressed={mode === 'semantic'} onClick={() => search(input, 'semantic')}>Semantic</button>
          <button className="button" type="button" aria-pressed={mode === 'keyword'} onClick={() => search(input, 'keyword')}>Keyword</button>
        </div>
        {!query ? <p className="search-state">Enter a phrase to search ticket titles and descriptions.</p> :
          results.isPending ? <p className="search-state" role="status">Searching tickets…</p> :
          results.isError ? <div className="search-state" role="alert">
            <p>{results.error.message}</p>
            <div className="button-row">
              <button className="button" type="button" onClick={() => results.refetch()}>Try again</button>
              {mode === 'semantic' && <button className="button" type="button" onClick={() => search(query, 'keyword')}>Switch to keyword</button>}
            </div>
          </div> : !results.data.length ? <p className="search-state" role="status">
            {mode === 'semantic' ? 'No close matches. Try describing the problem in different words.' : 'No keyword matches. Try different terms.'}
          </p> : (
            <ol className="search-results" aria-label={mode === 'semantic' ? 'Semantic results' : 'Keyword results'}>
              {results.data.map((ticket) => (
                <li key={ticket.ticketId}>
                  <div className="match-heading">
                    <Link className="match-link" to={`/app/tickets/${ticket.ticketId}`}><span className="ticket-id">#{ticket.ticketId}</span>{ticket.title}</Link>
                    {mode === 'semantic' && <span className="score-chip">{similarityLabel(ticket.score)}</span>}
                  </div>
                  <p>{ticket.excerpt}</p>
                  <div className="detail-meta"><StatusBadge status={ticket.status} />{ticket.category && <span>{ticket.category}</span>}</div>
                </li>
              ))}
            </ol>
          )}
      </section>
    </>
  )
}
