import { useState } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type Category, type Session, type Team, type TicketDetail } from '../api'
import { PriorityBadge, StatusBadge } from '../components/TicketLabels'

export function DemoPage({ session }: { session: Session }) {
  const { token } = session
  const client = useQueryClient()
  const [count, setCount] = useState(4)
  const send = useMutation({
    mutationFn: () => api<{ ticketIds: number[] }>('/admin/demo/send', { token, method: 'POST', body: { count } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['tickets'] }),
  })
  const tickets = useQueries({ queries: (send.data?.ticketIds ?? []).map(id => ({
    queryKey: ['ticket', String(id)],
    queryFn: () => api<TicketDetail>(`/tickets/${id}`, { token }),
    refetchInterval: ({ state }: { state: { data?: TicketDetail } }) =>
      !state.data || ['NEW', 'TRIAGING'].includes(state.data.ticket.status) ? 3000 : false as const,
  })) })
  const finished = tickets.filter(query => query.data &&
    !['NEW', 'TRIAGING'].includes(query.data.ticket.status)).length
  return <section className="report-page">
    <h1>Demo</h1>
    <section className="report-card">
      <h2>Send sample tickets</h2>
      <p>Start with four tickets to simulate a burst of dashboard outages.</p>
      <form className="button-row demo-form" onSubmit={event => { event.preventDefault(); send.mutate() }}>
        <label className="filter-field">Ticket count<input className="control" type="number" min={1} max={20}
          required value={count || ''} onChange={event => setCount(Number(event.target.value))} /></label>
        <button className="button primary" disabled={send.isPending}>Send sample tickets</button>
      </form>
      {send.isError && <p role="alert">{send.error.message}</p>}
      {send.data && <>
        <p role="status">{finished} of {tickets.length} tickets finished triage</p>
        <ul className="related-tickets">{send.data.ticketIds.map((id, index) => {
          const query = tickets[index]
          const ticket = query?.data?.ticket
          return <li key={id} className="demo-ticket">
            <Link className="match-link" to={`/app/tickets/${id}`}>#{id}{ticket && ` ${ticket.title}`}</Link>
            {ticket ? <><StatusBadge status={ticket.status} /><PriorityBadge priority={ticket.priority} urgent={ticket.isUrgent} /></>
              : <span>{query?.isError ? 'Status unavailable' : 'Queued'}</span>}
          </li>
        })}</ul>
      </>}
    </section>
    <CategoryMappings token={token} />
  </section>
}

function CategoryMappings({ token }: { token: string }) {
  const client = useQueryClient()
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories', { token }) })
  const teams = useQuery({ queryKey: ['teams'], queryFn: () => api<Team[]>('/teams', { token }) })
  const save = useMutation({
    mutationFn: ({ category, teamId }: { category: Category; teamId: number }) => api<Category>(
      `/admin/categories/${category.id}/team`, { token, method: 'PUT', body: { teamId } }),
    onSuccess: (updated) => client.setQueryData<Category[]>(['categories'], previous =>
      previous?.map(item => item.id === updated.id ? updated : item)),
  })
  return <section className="report-card"><h2>Category routing</h2>
    {(categories.isPending || teams.isPending) && <p role="status">Loading routing rules…</p>}
    {(categories.isError || teams.isError) && <p role="alert">Routing rules could not load. <button className="button"
      onClick={() => { void categories.refetch(); void teams.refetch() }}>Retry</button></p>}
    {save.isError && <p role="alert">{save.error.message}</p>}
    {save.isSuccess && <p role="status">Routing rule updated</p>}
    {teams.data && categories.data && <div className="report-scroll"><table>
      <thead><tr><th scope="col">Category</th><th scope="col">Default team</th></tr></thead>
      <tbody>{categories.data.map(category => <tr key={category.id}><th scope="row">{category.name}</th>
        <td><select className="control" aria-label={`Default team for ${category.name}`} value={category.defaultTeamId}
          disabled={save.isPending} onChange={event => save.mutate({ category, teamId: Number(event.target.value) })}>
          {teams.data.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select></td>
      </tr>)}</tbody>
    </table></div>}
  </section>
}
