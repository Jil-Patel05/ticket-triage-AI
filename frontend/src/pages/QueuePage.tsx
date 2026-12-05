import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Inbox, Plus, Search, TriangleAlert } from 'lucide-react'
import { api, type Category, type Incident, type Member, type Session, type Status, type Team, type Ticket, type TicketPage } from '../api'
import { CategoryBadge, PriorityBadge, StatusBadge, statusLabels, TicketTime, priorities } from '../components/TicketLabels'

const statuses = Object.keys(statusLabels) as Status[]
const tabs = [
  { id: 'review', label: 'Needs review' }, { id: 'mine', label: 'Mine' }, { id: 'team', label: 'My team' },
  { id: 'urgent', label: 'Urgent' }, { id: 'all', label: 'All' },
] as const
type Tab = typeof tabs[number]['id']

function tabFilters(tab: Tab, teamId: number | null): Record<string, string> {
  if (tab === 'review') return { status: 'NEEDS_REVIEW' }
  if (tab === 'mine') return { assignee: 'me' }
  if (tab === 'team' && teamId !== null) return { teamId: String(teamId) }
  if (tab === 'urgent') return { urgent: 'true' }
  return {}
}

function Filter({ label, children, ...props }: {
  label: string; value: string; disabled?: boolean; onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void; children: ReactNode
}) {
  return <label className="filter-field">{label}<select className="control" {...props}>{children}</select></label>
}

function TicketRow({ ticket }: { ticket: Ticket }) {
  return (
    <tr data-priority={ticket.priority ?? undefined}>
      <td className="ticket-cell">
        <Link className="ticket-link" to={`/tickets/${ticket.id}`}>
          <span className="ticket-id">#{ticket.id}</span><span>{ticket.title}</span>
        </Link>
        <span className="ticket-preview">{ticket.status === 'TRIAGING' ? 'Triaging…' : ticket.aiSummary ?? ticket.description}</span>
      </td>
      <td><StatusBadge status={ticket.status} />{ticket.confidence !== null && ticket.confidence !== undefined && <span className="ticket-confidence">{Math.round(ticket.confidence * 100)}% confidence</span>}</td>
      <td><CategoryBadge category={ticket.category} /></td>
      <td><PriorityBadge priority={ticket.priority} urgent={ticket.isUrgent} /></td>
      <td className="team-cell">{ticket.team?.name ?? <span className="unassigned">Unrouted</span>}</td>
      <td className="assignee-cell">{ticket.assignee?.fullName ?? <span className="unassigned">Unassigned</span>}</td>
      <td className="time-cell"><TicketTime value={ticket.createdAt} /></td>
    </tr>
  )
}

export function QueuePage({ session }: { session: Session }) {
  const [params, setParams] = useSearchParams()
  const availableTabs = tabs.filter((tab) => tab.id !== 'team' || session.user.teamId !== null)
  const tab = availableTabs.find(({ id }) => id === params.get('tab'))?.id ?? 'all'
  const imposed = tabFilters(tab, session.user.teamId)
  const filters = new URLSearchParams(params)
  filters.delete('tab')
  for (const [key, value] of Object.entries(imposed)) filters.set(key, value)
  const queryString = filters.toString()
  const teamId = filters.get('teamId')
  const queryText = params.get('q') ?? ''
  const [search, setSearch] = useState(queryText)

  useEffect(() => { setSearch(queryText) }, [queryText])

  function update(changes: Record<string, string>, keepPage = false) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key))
    if (!keepPage) next.delete('page')
    setParams(next)
  }

  function searchTitles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    update({ q: search.trim() })
  }

  const queue = useQuery({
    queryKey: ['tickets', queryString],
    queryFn: ({ signal }) => api<TicketPage>(`/tickets?${queryString}`, { token: session.token, signal }),
    refetchInterval: ({ state }) => state.data?.items.some(ticket => ['NEW','TRIAGING'].includes(ticket.status)) ? 2000 : 10000,
  })
  const incidents = useQuery({ queryKey: ['incidents'], queryFn: ({signal}) =>
    api<Incident[]>('/incidents/active',{token:session.token,signal}), refetchInterval: 4000, staleTime: 2000 })
  const incident = incidents.data?.[0]
  const categories = useQuery({ queryKey: ['categories'], queryFn: ({ signal }) => api<Category[]>('/categories', { token: session.token, signal }) })
  const teams = useQuery({ queryKey: ['teams'], queryFn: ({ signal }) => api<Team[]>('/teams', { token: session.token, signal }) })
  const members = useQuery({ queryKey: ['members', teamId], enabled: Boolean(teamId),
    queryFn: ({ signal }) => api<Member[]>(`/teams/${teamId}/members`, { token: session.token, signal }) })
  const counts = useQueries({
    queries: availableTabs.map(({ id }) => {
      const countFilters = new URLSearchParams({ ...tabFilters(id, session.user.teamId), size: '1' })
      return { queryKey: ['tickets', 'count', id, session.user.id],
        queryFn: async ({ signal }: { signal: AbortSignal }) => (await api<TicketPage>(`/tickets?${countFilters}`, { token: session.token, signal })).totalElements,
      }
    }),
  })
  const referencesFailed = categories.isError || teams.isError || members.isError
  const result = queue.data
  return (
    <>
      <div className="page-heading">
        <h1>Tickets</h1>
        <Link className="button primary" to="/tickets/new"><Plus size={18} aria-hidden="true" />New ticket</Link>
      </div>
      {(incident || params.has('incidentId')) && <div className="incident-banner">
        <TriangleAlert size={20} aria-hidden="true" />
        <span>{incident ? `Possible incident: ${incident.ticketIds.length} similar tickets in ${incident.windowMinutes} minutes` : 'Incident filter'}</span>
        {params.has('incidentId') ? <button className="button" type="button" onClick={() => setParams({})}>Clear incident filter</button> :
          incident && <button className="button" type="button" onClick={() => setParams({incidentId:String(incident.anchorId)})}>View tickets</button>}
      </div>}
      <section className="queue-panel" aria-label="Ticket queue" aria-busy={queue.isPending}>
        <nav className="queue-tabs" aria-label="Queue views">
          {availableTabs.map(({ id, label }, index) => (
            <button className="queue-tab" type="button" key={id} aria-pressed={id === tab}
              onClick={() => update({ tab: id === 'all' ? '' : id, status: '', assignee: '', teamId: '' })}>
              {label}{counts[index].data !== undefined && <span>{counts[index].data}</span>}
            </button>
          ))}
        </nav>
        <div className="queue-toolbar">
          <form className="queue-search" role="search" onSubmit={searchTitles}>
            <label className="filter-field">Title<input className="control" type="search" placeholder="Search ticket titles" maxLength={200} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
            <button className="button" type="submit" aria-label="Search ticket titles"><Search size={16} aria-hidden="true" /></button>
          </form>
          <Filter label="Category" value={filters.get('categoryId') ?? ''} onChange={(e) => update({ categoryId: e.target.value })}>
            <option value="">All categories</option>
            {categories.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Filter>
          <Filter label="Priority" value={filters.get('priority') ?? ''} onChange={(e) => update({ priority: e.target.value })}>
            <option value="">All priorities</option>{priorities.map((priority) => <option key={priority}>{priority}</option>)}
          </Filter>
          <Filter label="Team" value={teamId ?? ''} disabled={tab === 'team'} onChange={(e) => update({ teamId: e.target.value, assignee: '' })}>
            <option value="">All teams</option>{teams.data?.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </Filter>
          <Filter label="Assignee" value={filters.get('assignee') ?? ''} disabled={tab === 'mine'} onChange={(e) => update({ assignee: e.target.value })}>
            <option value="">Anyone</option><option value="me">Me</option><option value="unassigned">Unassigned</option>
            {members.data?.map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
          </Filter>
          <Filter label="Status" value={filters.get('status') ?? ''} disabled={tab === 'review'} onChange={(e) => update({ status: e.target.value })}>
            <option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </Filter>
          <Filter label="Sort" value={filters.get('sort') ?? 'createdAt,desc'} onChange={(e) => update({ sort: e.target.value })}>
            <option value="createdAt,desc">Newest first</option><option value="createdAt,asc">Oldest first</option><option value="title,asc">Title A–Z</option>
          </Filter>
        </div>
        {referencesFailed && <div className="reference-error" role="alert">Some filter options could not load. <button className="text-link" type="button" onClick={() => { void categories.refetch(); void teams.refetch(); if (teamId) void members.refetch() }}>Try again</button></div>}
        {queue.isPending ? (
          <div className="queue-loading" role="status"><span className="sr-only">Loading tickets</span>{Array.from({ length: 5 }, (_, index) => <span key={index} aria-hidden="true" />)}</div>
        ) : queue.isError ? (
          <div className="queue-empty" role="alert"><p>{queue.error.message}</p><button className="button" type="button" onClick={() => queue.refetch()}>Try again</button></div>
        ) : result && result.items.length ? (
          <div className="table-scroll">
            <table className="queue-table" aria-label="Tickets">
              <thead><tr>{['Ticket', 'Status', 'Category', 'Priority', 'Team', 'Assignee', 'Created'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{result.items.map((ticket) => <TicketRow key={ticket.id} ticket={ticket} />)}</tbody>
            </table>
          </div>
        ) : (
          <div className="queue-empty">
            <span className="empty-icon"><Inbox size={24} aria-hidden="true" /></span>
            <p className="font-semibold">{tab === 'review' ? 'Nothing to review' : 'No tickets found'}</p>
            <p className="text-ink-muted">{tab === 'review' ? 'Tickets the AI is unsure about will appear here.' : 'Change the filters or search for a different title.'}</p>
            {queryString && <button className="button" type="button" onClick={() => setParams({})}>Clear filters</button>}
          </div>
        )}
        {result && (
          <div className="queue-footer">
            <span aria-live="polite">{result.items.length ? `${result.page * result.size + 1}–${result.page * result.size + result.items.length} of ` : ''}{result.totalElements} tickets</span>
            <div className="button-row">
              <button type="button" className="icon-button" aria-label="Previous page" disabled={result.page === 0} onClick={() => update({ page: String(result.page - 1) }, true)}><ChevronLeft size={18} aria-hidden="true" /></button>
              <button type="button" className="icon-button" aria-label="Next page" disabled={result.page + 1 >= result.totalPages} onClick={() => update({ page: String(result.page + 1) }, true)}><ChevronRight size={18} aria-hidden="true" /></button>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
