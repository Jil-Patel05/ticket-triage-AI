import { Command } from 'cmdk'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Headset, Inbox, Plus, Search } from 'lucide-react'
import { useEffect, useState, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import { searchTickets, type Role } from '../api'
import { similarityLabel } from './TicketLabels'

const commands = [
  { name: 'Open ticket queue', path: '/tickets', icon: Inbox },
  { name: 'Create a ticket', path: '/tickets/new', icon: Plus },
  { name: 'Open requester form', path: '/submit', icon: Headset },
]

export function SearchPalette({ dialog, token, role }: { dialog: RefObject<HTMLDialogElement | null>; token: string; role: Role }) {
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [debounced, setDebounced] = useState('')
  const query = input.trim()
  const searching = query.length >= 2
  const matches = useQuery({
    queryKey: ['palette-search', debounced],
    enabled: searching && debounced === query,
    queryFn: ({ signal }) => searchTickets('semantic', debounced, token, signal),
  })
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 350)
    return () => window.clearTimeout(timer)
  }, [query])

  function open(path: string) {
    dialog.current?.close()
    navigate(path)
  }

  const resultsPath = `/search?${new URLSearchParams({ q: query, ...(matches.isError ? { mode: 'keyword' } : {}) })}`
  const showResults = searching && debounced === query && matches.data !== undefined
  const available = role === 'ADMIN' ? [...commands, { name: 'Go to Analytics', path: '/analytics', icon: BarChart3 }] : commands
  return (
    <dialog className="palette" ref={dialog} aria-labelledby="palette-title" onClose={() => { setInput(''); setDebounced('') }} onClick={(event) => {
      if (event.target === event.currentTarget) event.currentTarget.close()
    }}>
      <h2 id="palette-title" className="sr-only">Find tickets and commands</h2>
      <Command label="Find tickets and commands" shouldFilter={false}>
        <div className="palette-input"><Search size={18} aria-hidden="true" />
          <Command.Input value={input} onValueChange={setInput} maxLength={200} placeholder="Search tickets or find a command…" /><kbd>Esc</kbd>
        </div>
        <Command.List>
          {available.filter((command) => command.name.toLowerCase().includes(query.toLowerCase())).map(({ name, path, icon: Icon }) => (
            <Command.Item key={path} value={name} onSelect={() => open(path)}><Icon size={18} aria-hidden="true" />{name}</Command.Item>
          ))}
          {!searching && <Command.Item value="Search page" onSelect={() => open('/search')}><Search size={18} aria-hidden="true" />Open search</Command.Item>}
          {searching && (debounced !== query || matches.isPending) && <div className="palette-status" role="status">Searching tickets…</div>}
          {searching && debounced === query && matches.isError && <div className="palette-status" role="status">{matches.error.message}</div>}
          {showResults && matches.data?.length === 0 && <div className="palette-status" role="status">No close matches.</div>}
          {showResults && matches.data?.map((ticket) => (
            <Command.Item key={ticket.ticketId} value={`ticket-${ticket.ticketId}`} onSelect={() => open(`/tickets/${ticket.ticketId}`)}>
              <span className="ticket-id">#{ticket.ticketId}</span><span className="palette-ticket-title">{ticket.title}</span>
              <span className="score-chip">{similarityLabel(ticket.score)}</span>
            </Command.Item>
          ))}
          {searching && <Command.Item value="Search all results" onSelect={() => open(resultsPath)}>
            <Search size={18} aria-hidden="true" />{matches.isError ? 'Try keyword search' : 'Open search results'}
          </Command.Item>}
        </Command.List>
      </Command>
    </dialog>
  )
}
