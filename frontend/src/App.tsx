import { useEffect, useState } from 'react'
import {
  BarChart3, FlaskConical, Headset, Inbox, Moon, PanelLeftClose,
  PanelLeftOpen, Search, Sun, Users,
} from 'lucide-react'

const upcomingSections = [
  { label: 'Search', icon: Search },
  { label: 'Team', icon: Users },
  { label: 'Analytics', icon: BarChart3 },
  { label: 'Evaluation', icon: FlaskConical },
]

const themePreference = window.matchMedia('(prefers-color-scheme: dark)')
const savedTheme = localStorage.getItem('theme')

if (savedTheme === 'light' || savedTheme === 'dark') {
  document.documentElement.dataset.theme = savedTheme
}

function ThemeToggle() {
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

export function App() {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 47.999rem)').matches)
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <div className="shell" data-collapsed={collapsed}>
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" id="sidebar">
        <div className="brand">
          <span className="brand-icon"><Headset size={20} aria-hidden="true" /></span>
          <span className="sidebar-label">AcmeCloud</span>
        </div>
        <nav aria-label="Workspace">
          <ul className="nav-list">
            <li>
              <a className="nav-item" aria-current="page" aria-label="Tickets" href="/" title="Tickets">
                <Inbox size={18} aria-hidden="true" />
                <span className="sidebar-label">Tickets</span>
              </a>
            </li>
            {upcomingSections.map(({ label, icon: Icon }) => (
              <li key={label}>
                <span className="nav-item" role="link" aria-label={label} aria-disabled="true" title={label}>
                  <Icon size={18} aria-hidden="true" />
                  <span className="sidebar-label">{label}</span>
                </span>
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
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <SidebarIcon aria-hidden="true" size={18} />
          </button>
          <span className="topbar-label">Support workspace</span>
          <div className="ml-auto"><ThemeToggle /></div>
        </header>
        <main className="workspace mx-auto" id="main" tabIndex={-1}>
          <h1 id="queue-heading">Tickets</h1>
          <section className="queue-panel" aria-labelledby="queue-heading">
            <div className="queue-empty text-center">
              <span className="empty-icon"><Inbox size={24} aria-hidden="true" /></span>
              <p className="font-semibold">The queue is empty</p>
              <p className="text-ink-muted">Submitted tickets will appear here.</p>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
