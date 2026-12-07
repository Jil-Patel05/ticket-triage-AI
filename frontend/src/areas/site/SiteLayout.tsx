import { useEffect, useState } from 'react'
import { Headset, Menu } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Session } from '../../api'

const raisePath = '/portal/new'

function RaiseLink({ session, primary = false }: { session: Session | null; primary?: boolean }) {
  return <Link className={primary ? 'customer-button customer-primary' : undefined}
    to={session ? raisePath : '/signup'} state={session ? undefined : { returnTo: raisePath }}>Raise a request</Link>
}

export function SiteLayout({ session }: { session: Session | null }) {
  const { key } = useLocation()
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const expanded = openMenu === key
  const requester = session?.user.role === 'REQUESTER' ? session.user : null
  return (
    <div data-area="portal" className="customer-area">
      <a className="skip-link" href="#customer-main">Skip to content</a>
      <header className="customer-header">
        <div className="customer-container customer-nav">
          <Link className="customer-brand" to="/"><Headset size={24} aria-hidden="true" />AcmeCloud Support</Link>
          <button className="customer-button customer-menu" type="button" aria-expanded={expanded} aria-controls="customer-navigation"
            onClick={() => setOpenMenu(expanded ? null : key)}><Menu size={18} aria-hidden="true" /> Menu</button>
          <nav id="customer-navigation" aria-label="Main navigation" data-expanded={expanded}>
            <NavLink to="/" end>Home</NavLink>
            {requester ? (
              <>
                <NavLink to="/portal" end>My requests</NavLink>
                <RaiseLink session={session} primary />
                <NavLink to="/portal/account">Account</NavLink>
              </>
            ) : session ? <Link to="/app/tickets">Agent workspace</Link> : (
              <>
                <Link to="/login">Sign in</Link>
                <Link className="customer-button customer-primary" to="/signup">Get started</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="customer-main" className="customer-container customer-main" tabIndex={-1}><Outlet /></main>
      <footer className="customer-footer">
        <div className="customer-container">
          {(!session || requester) && (
            <nav aria-label="Support"><RaiseLink session={session} /><Link to="/portal">My requests</Link></nav>
          )}
          <p>© 2026 AcmeCloud</p>
        </div>
      </footer>
    </div>
  )
}

export function usePageMetadata(title: string, description: string) {
  useEffect(() => {
    const previousTitle = document.title
    const meta = document.querySelector('meta[name="description"]')
    const previousDescription = meta?.getAttribute('content')
    document.title = `${title} | AcmeCloud Support`
    meta?.setAttribute('content', description)
    return () => {
      document.title = previousTitle
      if (previousDescription != null) meta?.setAttribute('content', previousDescription)
    }
  }, [title, description])
}

export function SiteHome({ session }: { session: Session | null }) {
  usePageMetadata('Home', 'Sign in or create an account for AcmeCloud Support.')
  return (
    <section className="customer-intro">
      <h1>AcmeCloud Support</h1>
      {!session || session.user.role === 'REQUESTER' ? (
        <div className="customer-actions">
          <RaiseLink session={session} primary />
          <Link className="customer-button" to="/portal">Track my requests</Link>
        </div>
      ) : <Link className="customer-button customer-primary" to="/app/tickets">Open agent workspace</Link>}
    </section>
  )
}

export function MyRequests() {
  usePageMetadata('My requests', 'Follow your AcmeCloud support requests.')
  return (
    <>
      <h1>My requests</h1>
      <section className="customer-card customer-empty">
        <p>No requests yet. When you raise one, you can follow it here.</p>
      </section>
    </>
  )
}

export function RaiseRequest() {
  usePageMetadata('Raise a request', 'Raise a request with AcmeCloud Support.')
  return (
    <>
      <h1>Raise a request</h1>
      <section className="customer-card">
        <p>Request submission is coming soon.</p>
        <Link to="/portal">Back to my requests</Link>
      </section>
    </>
  )
}
