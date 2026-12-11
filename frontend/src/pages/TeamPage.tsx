import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, type Member, type StaffSession, type Team, type TicketPage } from '../api'
import { PriorityBadge } from '../components/TicketLabels'

export function TeamPage({ session }: { session: StaffSession }) {
  const { user, token } = session
  const [selection, setSelection] = useState<number | null>(user.teamId)
  const options = useQuery({ queryKey: ['teams'], queryFn: () => api<Team[]>('/teams', { token }) })
  const teamId = selection ?? options.data?.[0]?.id
  const team = options.data?.find(item => item.id === teamId)
  const members = useQuery({ queryKey: ['members', teamId], enabled: Boolean(teamId),
    queryFn: () => api<Member[]>(`/teams/${teamId}/members`, { token }), refetchInterval: 10000 })
  const queue = useQuery({ queryKey: ['tickets', 'team', teamId], enabled: Boolean(teamId),
    queryFn: () => api<TicketPage>(`/tickets?teamId=${teamId}&status=ROUTED&assignee=unassigned&size=20`, { token }), refetchInterval: 5000 })
  const client = useQueryClient()
  const assign = useMutation({
    mutationFn: ({ ticketId, assigneeId }: { ticketId: number; assigneeId: number }) =>
      api<void>(`/tickets/${ticketId}/assign`, { token, method: 'POST', body: { assigneeId } }),
    onSuccess: (_, { ticketId }) => Promise.all([
      client.invalidateQueries({ queryKey: ['members'] }), client.invalidateQueries({ queryKey: ['tickets'] }),
      client.invalidateQueries({ queryKey: ['ticket', String(ticketId)] }),
    ]),
  })
  function quickAssign(event: FormEvent<HTMLFormElement>, ticketId: number) {
    event.preventDefault()
    const assigneeId = Number(new FormData(event.currentTarget).get('assignee'))
    if (assigneeId) assign.mutate({ ticketId, assigneeId })
  }
  return <section className="report-page">
    <header className="report-heading"><h1>{team?.name ?? 'Team'}</h1>
      {user.role === 'ADMIN' && <label className="filter-field">Team
        <select className="control" value={teamId ?? ''} onChange={event => { setSelection(Number(event.target.value)); assign.reset() }}>
          {options.data?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </label>}
    </header>
    {options.isPending && <p role="status">Loading teams…</p>}
    {options.isError && <p role="alert">{options.error.message} <button className="button" onClick={() => options.refetch()}>Retry</button></p>}
    <section className="report-card"><h2>Members</h2>
      {teamId && members.isPending && <p role="status">Loading members…</p>}
      {members.isError && <p role="alert">{members.error.message} <button className="button" onClick={() => members.refetch()}>Retry</button></p>}
      {members.data?.length === 0 && <p>No members on this team.</p>}
      {Boolean(members.data?.length) && <div className="report-scroll" role="region" aria-label="Team members" tabIndex={0}><table>
        <thead><tr><th scope="col">Name</th><th scope="col">Availability</th><th scope="col">Open tickets</th></tr></thead>
        <tbody>{members.data?.map(member => <tr key={member.id}><th scope="row">{member.fullName}</th>
          <td>{member.available ? 'Available' : 'Away'}</td><td>{member.openTickets}</td></tr>)}</tbody>
      </table></div>}
    </section>
    <section className="report-card"><h2>Unassigned tickets</h2>
      {teamId && queue.isPending && <p role="status">Loading unassigned tickets…</p>}
      {queue.isError && <p role="alert">{queue.error.message} <button className="button" onClick={() => queue.refetch()}>Retry</button></p>}
      {assign.isError && <p role="alert">{assign.error.message}</p>}
      {assign.isSuccess && <p role="status">Ticket assigned</p>}
      {queue.data?.items.length === 0 && <p>All routed tickets have an assignee.</p>}
      <ul className="related-tickets">{queue.data?.items.map(ticket => <li key={ticket.id}>
        <div className="match-heading"><Link className="match-link" to={`/app/tickets/${ticket.id}`}>#{ticket.id} {ticket.title}</Link>
          <PriorityBadge priority={ticket.priority} urgent={ticket.isUrgent} /></div>
        <form className="button-row" onSubmit={event => quickAssign(event, ticket.id)}>
          <select name="assignee" className="control" aria-label={`Assignee for ticket ${ticket.id}`} required defaultValue=""
            disabled={assign.isPending || !members.data?.length}>
            <option value="">Choose an assignee</option>
            {members.data?.map((member, index) => <option key={member.id} value={member.id}>
              {member.fullName} · {member.openTickets} open{member.available ? '' : ' · Away'}{index === 0 ? ' · Fewest open tickets' : ''}
            </option>)}
          </select>
          <button className="button" disabled={assign.isPending || !members.data?.length}>Assign</button>
        </form>
      </li>)}</ul>
      {queue.data && queue.data.totalElements > 20 && <Link className="text-link" to={`/app/tickets?teamId=${teamId}&assignee=unassigned&status=ROUTED`}>View all {queue.data.totalElements} unassigned tickets</Link>}
    </section>
  </section>
}
