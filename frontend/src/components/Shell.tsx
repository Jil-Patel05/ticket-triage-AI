import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BarChart3, FlaskConical, Inbox, Keyboard, Moon, PanelLeftClose, Play,
  PanelLeftOpen, Search, Sun, Users, LogOut, BookOpen, Megaphone,
} from 'lucide-react'
import { api, type Session, type StaffSession, type StaffUser } from '../api'
import { IndexingProgress } from './IndexingProgress'
import { SearchPalette } from './SearchPalette'
import { ignoreLetterShortcut } from '../shortcuts'
import { NotificationBell } from './NotificationBell'
import { BrandLogo } from './BrandLogo'
import { useDocumentTitle } from './PageMetadata'

const adminSections = [
  { label: 'Analytics', icon: BarChart3, path: '/app/analytics' },
  { label: 'Evaluation', icon: FlaskConical, path: '/app/admin/evaluation' },
  { label: 'Demo', icon: Play, path: '/app/admin/demo' },
  { label: 'Help articles', icon: BookOpen, path: '/app/admin/help' },
  { label: 'Service notices', icon: Megaphone, path: '/app/admin/announcements' },
]

const themePreference = window.matchMedia('(prefers-color-scheme: dark)')
const savedTheme = localStorage.getItem('theme')

if (savedTheme === 'light' || savedTheme === 'dark') {
  document.documentElement.dataset.theme = savedTheme
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme ?? (themePreference.matches ? 'dark' : 'light'),
  )

  useEffect(() => {
    function followSystemTheme(event: MediaQueryListEvent) {
      if (!document.documentElement.dataset.theme) {
        setTheme(event.matches ? 'dark' : 'light')
      }
    }
    themePreference.addEventListener('change', followSystemTheme)
    return () => themePreference.removeEventListener('change', followSystemTheme)
  }, [])

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = nextTheme
    localStorage.setItem('theme', nextTheme)
    setTheme(nextTheme)
  }

  return (
    <button className="icon-button" type="button" onClick={toggleTheme} aria-label="Dark theme" aria-pressed={theme === 'dark'} title="Toggle theme">
      <Moon className="theme-moon" aria-hidden="true" size={18} />
      <Sun className="theme-sun" aria-hidden="true" size={18} />
    </button>
  )
}

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Routewell home"><BrandLogo workspace decorative /></Link>
  )
}

export function Shell({ session, onSignOut, onSessionChange, characterShortcuts, onCharacterShortcutsChange }: {
  session: StaffSession; onSignOut: () => void; onSessionChange: (session: Session) => void
  characterShortcuts: boolean; onCharacterShortcutsChange: (enabled: boolean) => void
}) {
  const { user, token } = session
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 47.999rem)').matches)
  const dialog = useRef<HTMLDialogElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const ticketId = pathname.match(/^\/app\/tickets\/(\d+)$/)?.[1]
  const title = ticketId ? `Ticket #${ticketId}` : pathname === '/app/tickets/new' ? 'New ticket'
    : pathname.startsWith('/app/tickets/') ? 'Edit ticket'
    : pathname === '/app/search' ? 'Search' : pathname === '/app/team' ? 'Team'
    : adminSections.find(section => section.path === pathname)?.label ?? 'Tickets'
  useDocumentTitle(title)
  const previousPath = useRef(pathname)
  const client = useQueryClient()
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  const initials = user.fullName.split(' ').slice(0, 2).map((name) => name[0]).join('')
  const availability = useMutation({
    mutationFn: () => api<StaffUser>('/me/availability', { token, method: 'PATCH', body: { isAvailable: !user.available } }),
  })

  function toggleAvailability() {
    availability.mutate(undefined, { onSuccess: (updated) => {
      onSessionChange({ token, user: updated })
      void client.invalidateQueries({ queryKey: ['members'] })
    } })
  }

  useEffect(() => {
    if (previousPath.current !== pathname) main.current?.focus()
    previousPath.current = pathname
  }, [pathname])

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || help.current?.open) return
      const commandKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      const characterKey = characterShortcuts && !ignoreLetterShortcut(event)
      if (event.key === '?' && characterKey) {
        event.preventDefault()
        help.current?.showModal()
        return
      }
      if ((commandKey && (!document.querySelector('dialog[open]') || dialog.current?.open)) || (event.key === '/' && characterKey)) {
        event.preventDefault()
        if (dialog.current?.open) dialog.current.close()
        else dialog.current?.showModal()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [characterShortcuts])

  return (
    <div className="shell" data-collapsed={collapsed}>
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" id="sidebar">
        <Brand />
        <nav aria-label="Workspace">
          <ul className="nav-list">
            <li>
              <NavLink className="nav-item" aria-label="Tickets" to="/app/tickets" title="Tickets">
                <Inbox size={18} aria-hidden="true" />
                <span className="sidebar-label">Tickets</span>
              </NavLink>
            </li>
            <li>
              <NavLink className="nav-item" aria-label="Search" to="/app/search" title="Search">
                <Search size={18} aria-hidden="true" />
                <span className="sidebar-label">Search</span>
              </NavLink>
            </li>
            {user.role !== 'AGENT' && <li>
              <NavLink className="nav-item" aria-label="Team" to="/app/team" title="Team">
                <Users size={18} aria-hidden="true" /><span className="sidebar-label">Team</span>
              </NavLink>
            </li>}
            {user.role === 'ADMIN' && adminSections.map(({ label, icon: Icon, path }) => (
              <li key={path}>
                <NavLink className="nav-item" aria-label={label} to={path} title={label}>
                  <Icon size={18} aria-hidden="true" /><span className="sidebar-label">{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="topbar">
          <button
            type="button"
            className="icon-button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-controls="sidebar"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <SidebarIcon aria-hidden="true" size={18} />
          </button>
          <button className="command-trigger" type="button" aria-labelledby="command-label command-key"
            onClick={() => dialog.current?.showModal()}>
            <Search size={16} aria-hidden="true" /><span id="command-label">Search tickets or find a command</span>{' '}
            <kbd id="command-key">Ctrl K</kbd>
          </button>
          <div className="top-actions">
            <NotificationBell session={session} />
            <button className="icon-button" type="button" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => help.current?.showModal()}>
              <Keyboard size={18} aria-hidden="true" />
            </button>
            <ThemeToggle />
            <details className="user-menu">
              <summary aria-label={`Account menu for ${initials}`}><span className="avatar">{initials}</span></summary>
              <div className="account-popover">
                <strong>{user.fullName}</strong>
                <p>{user.teamName ?? 'Administrator'}</p>
                <button className="button" type="button" aria-pressed={user.available} disabled={availability.isPending}
                  onClick={toggleAvailability}>Available</button>
                {availability.isError && <p role="alert">{availability.error.message}</p>}
                <p role="status">{user.available ? 'Available for assignment' : 'Away'}</p>
                <button className="button" type="button" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
              </div>
            </details>
          </div>
        </header>
        <IndexingProgress token={token} />
        <main className="workspace mx-auto" id="main" ref={main} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <SearchPalette dialog={dialog} token={token} role={user.role} />
      <dialog className="palette shortcut-dialog" ref={help} aria-labelledby="shortcut-title">
        <h2 id="shortcut-title">Keyboard shortcuts</h2>
        <label className="checkbox-field"><input type="checkbox" checked={characterShortcuts}
          onChange={event => onCharacterShortcutsChange(event.target.checked)} />Enable single-key shortcuts</label>
        <dl className="shortcut-list">
          <div><dt><kbd>Ctrl / ⌘</kbd> + <kbd>K</kbd> or <kbd>/</kbd></dt><dd>Search and commands</dd></div>
          <div><dt><kbd>J</kbd> / <kbd>K</kbd></dt><dd>Next / previous ticket</dd></div>
          <div><dt><kbd>Enter</kbd></dt><dd>Open the focused ticket</dd></div>
          <div><dt><kbd>A</kbd></dt><dd>Accept suggestions</dd></div>
          <div><dt><kbd>M</kbd></dt><dd>Assign to me</dd></div>
          <div><dt><kbd>?</kbd></dt><dd>Show shortcuts</dd></div>
        </dl>
        <form method="dialog"><button className="button">Close</button></form>
      </dialog>
    </div>
  )
}
