import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3, FlaskConical, Headset, Inbox, Moon, PanelLeftClose,
  PanelLeftOpen, Search, Sun, Users, LogOut,
} from 'lucide-react'
import type { Session } from '../api'
import { IndexingProgress } from './IndexingProgress'
import { SearchPalette } from './SearchPalette'

const upcomingSections = [
  { label: 'Team', icon: Users },
]

const adminSections = [
  { label: 'Analytics', icon: BarChart3, path: '/analytics' },
  { label: 'Evaluation', icon: FlaskConical, path: '/admin/evaluation' },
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
    <div className="brand">
      <span className="brand-icon"><Headset size={20} aria-hidden="true" /></span>
      <span className="sidebar-label">AcmeCloud</span>
    </div>
  )
}

export function Shell({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const { user, token } = session
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 47.999rem)').matches)
  const dialog = useRef<HTMLDialogElement>(null)
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  const initials = user.fullName.split(' ').slice(0, 2).map((name) => name[0]).join('')

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      const editing = event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
      const commandKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      const searchKey = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !editing && !dialog.current?.open
      if (commandKey || searchKey) {
        event.preventDefault()
        if (dialog.current?.open) dialog.current.close()
        else dialog.current?.showModal()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  return (
    <div className="shell" data-collapsed={collapsed}>
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" id="sidebar">
        <Brand />
        <nav aria-label="Workspace">
          <ul className="nav-list">
            <li>
              <NavLink className="nav-item" aria-label="Tickets" to="/tickets" title="Tickets">
                <Inbox size={18} aria-hidden="true" />
                <span className="sidebar-label">Tickets</span>
              </NavLink>
            </li>
            <li>
              <NavLink className="nav-item" aria-label="Search" to="/search" title="Search">
                <Search size={18} aria-hidden="true" />
                <span className="sidebar-label">Search</span>
              </NavLink>
            </li>
            {upcomingSections.filter(({ label }) => (label === 'Team' && user.role !== 'AGENT') || user.role === 'ADMIN').map(({ label, icon: Icon }) => (
              <li key={label}>
                <span className="nav-item" role="link" aria-label={label} aria-disabled="true" title={label}>
                  <Icon size={18} aria-hidden="true" />
                  <span className="sidebar-label">{label}</span>
                </span>
              </li>
            ))}
            {user.role === 'ADMIN' && adminSections.map(({ label, icon: Icon, path }) => (
              <li key={path}>
                <NavLink className="nav-item" aria-label={label} to={path} title={label}>
                  <Icon size={18} aria-hidden="true" /><span className="sidebar-label">{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Link className="nav-item requester-link" to="/submit" title="Requester form" aria-label="Requester form">
          <Headset size={18} aria-hidden="true" /><span className="sidebar-label">Requester form</span>
        </Link>
      </aside>

      <div className="min-w-0">
        <header className="topbar">
          <button
            type="button"
            className="icon-button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-controls="sidebar"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <SidebarIcon aria-hidden="true" size={18} />
          </button>
          <button className="command-trigger" type="button" aria-label="Open ticket search and commands" onClick={() => dialog.current?.showModal()}>
            <Search size={16} aria-hidden="true" /><span>Search tickets or find a command</span><kbd>Ctrl K</kbd>
          </button>
          <div className="top-actions">
            <ThemeToggle />
            <details className="user-menu">
              <summary aria-label="Account menu"><span className="avatar">{initials}</span></summary>
              <div className="account-popover">
                <strong>{user.fullName}</strong>
                <p>{user.teamName ?? 'Administrator'}</p>
                <button className="button" type="button" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
              </div>
            </details>
          </div>
        </header>
        <IndexingProgress token={token} />
        <main className="workspace mx-auto" id="main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <SearchPalette dialog={dialog} token={token} />
    </div>
  )
}
