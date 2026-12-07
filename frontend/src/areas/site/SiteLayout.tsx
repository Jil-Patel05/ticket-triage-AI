import { useEffect, useState } from 'react'
import { ChevronDown, Headset, Menu } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Session } from '../../api'
import { ServiceNotices } from './ServiceNotices'

const raisePath = '/portal/new'
export const supportEmail = 'support@acmecloud.example'
export const supportHours = 'Monday to Friday, 9:00 to 18:00 IST'

export function RaiseLink({ session, primary = false }: { session: Session | null; primary?: boolean }) {
  if (session && session.user.role !== 'REQUESTER') return null
  return <Link className={primary ? 'customer-button customer-primary' : undefined}
    to={session ? raisePath : '/signup'} state={session ? undefined : { returnTo: raisePath }}>Raise a request</Link>
}

export function SiteLayout({ session, onSignOut }: { session: Session | null; onSignOut: () => void }) {
  const { key, pathname, hash } = useLocation()
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const expanded = openMenu === key
  const requester = session?.user.role === 'REQUESTER' ? session.user : null
  const portal = pathname === '/portal' || pathname.startsWith('/portal/')

  useEffect(() => {
    if (hash === '#services') document.getElementById('services')?.scrollIntoView()
    else if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])

  return (
    <div data-area="portal" className="customer-area">
      <a className="skip-link" href="#customer-main">Skip to content</a>
      <header className="customer-header">
        <div className="customer-container customer-nav">
          <Link className="customer-brand" to="/"><Headset size={24} aria-hidden="true" />AcmeCloud Support</Link>
          <button className="customer-button customer-menu" type="button" aria-expanded={expanded} aria-controls="customer-navigation"
            onClick={() => setOpenMenu(expanded ? null : key)}><Menu size={18} aria-hidden="true" /> Menu</button>
          <nav id="customer-navigation" aria-label="Main navigation" data-expanded={expanded}>
            <div className="customer-nav-links">
              <Link to="/" aria-current={pathname === '/' && !hash ? 'page' : undefined}>Home</Link>
              <Link to="/#services" aria-current={pathname === '/' && hash === '#services' ? 'location' : undefined}
                onClick={() => {
                  if (pathname === '/' && hash === '#services') document.getElementById('services')?.scrollIntoView()
                  setOpenMenu(null)
                }}>Services</Link>
              <NavLink to="/help">Help center</NavLink>
              <NavLink to="/contact">Contact</NavLink>
            </div>
            <div className="customer-nav-links customer-nav-account">
              {requester ? (
                <>
                  <NavLink to="/portal" end>My requests</NavLink>
                  <RaiseLink session={session} primary />
                  <details className="customer-avatar-menu" key={key}>
                    <summary aria-label="Account menu">
                      <span className="customer-avatar">{requester.fullName.trim().split(/\s+/, 2).map(name => name[0]).join('')}</span>
                      <ChevronDown size={15} aria-hidden="true" />
                    </summary>
                    <div className="customer-avatar-popover">
                      <Link to="/portal/account">Account</Link>
                      <button type="button" onClick={onSignOut}>Sign out</button>
                    </div>
                  </details>
                </>
              ) : session ? <Link to="/app/tickets">Agent workspace</Link> : (
                <>
                  <NavLink to="/login">Sign in</NavLink>
                  <Link className="customer-button customer-primary" to="/signup">Get started</Link>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>
      <main id="customer-main" className="customer-container customer-main" tabIndex={-1}>
        {portal && requester && <ServiceNotices />}
        <Outlet />
      </main>
      <footer className="customer-footer">
        <div className="customer-container">
          <div className="customer-footer-columns">
            <nav aria-label="Support"><strong>Support</strong><RaiseLink session={session} />
              {(!session || requester) && <Link to="/portal">My requests</Link>}
              <Link to="/help">Help center</Link>
            </nav>
            <nav aria-label="Company"><strong>Company</strong><Link to="/#services">Services</Link><Link to="/contact">Contact</Link></nav>
            <div className="customer-footer-legal"><strong>Legal</strong><span>Privacy</span><span>Terms</span></div>
          </div>
          <div className="customer-footer-bottom">
            <p><a href={`mailto:${supportEmail}`}>{supportEmail}</a> · {supportHours}</p>
            <p>© 2026 AcmeCloud</p>
          </div>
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
