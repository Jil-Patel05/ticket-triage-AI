import { Suspense, useEffect, useRef, useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'
import { useMotionValueEvent, useScroll } from 'motion/react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { Session } from '../../api'
import { ServiceNotices } from './ServiceNotices'
import { NotificationBell } from '../../components/NotificationBell'
import { BrandLogo } from '../../components/BrandLogo'
export { usePageMetadata } from '../../components/PageMetadata'

const raisePath = '/portal/new'
export const supportEmail = 'support@routewell.example'
export const supportHours = 'Monday to Friday, 9:00 to 18:00 IST'

export function RaiseLink({ session, primary = false }: { session: Session | null; primary?: boolean }) {
  if (session && session.user.role !== 'REQUESTER') return null
  return <Link className={primary ? 'customer-button customer-primary' : undefined}
    to={session ? raisePath : '/signup'} state={session ? undefined : { returnTo: raisePath }}>Raise a request</Link>
}

export function SiteLayout({ session, onSignOut }: { session: Session | null; onSignOut: () => void }) {
  const { key, pathname, hash } = useLocation()
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const { scrollY } = useScroll()
  useMotionValueEvent(scrollY, 'change', y => setScrolled(y > 24))
  const expanded = openMenu === key
  const requester = session?.user.role === 'REQUESTER' ? session.user : null
  const portal = pathname === '/portal' || pathname.startsWith('/portal/')

  useEffect(() => {
    if (hash === '#services') document.getElementById('services')?.scrollIntoView()
    else if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])

  useEffect(() => {
    function closeMenu(event: KeyboardEvent) {
      if (event.key === 'Escape' && expanded) {
        setOpenMenu(null)
        menuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', closeMenu)
    return () => window.removeEventListener('keydown', closeMenu)
  }, [expanded])

  return (
    <div data-area="site" className="customer-area">
      <a className="skip-link" href="#customer-main">Skip to content</a>
      <header className="customer-header" data-scrolled={scrolled}>
        <div className="customer-container customer-nav">
          <Link className="customer-brand" to="/" onClick={() => setOpenMenu(null)}><BrandLogo /></Link>
          <button ref={menuButton} className="customer-button customer-menu" type="button" aria-expanded={expanded} aria-controls="customer-navigation"
            onClick={() => setOpenMenu(expanded ? null : key)}>{expanded ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />} Menu</button>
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
                  {session && <NotificationBell session={session} />}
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
              ) : session ? (
                <>
                  <Link to="/app/tickets">Agent workspace</Link>
                  <button className="customer-button" type="button" onClick={onSignOut}>Sign out</button>
                </>
              ) : (
                <>
                  <NavLink to="/login">Sign in</NavLink>
                  <Link className="customer-button customer-primary" to="/signup">Get Started</Link>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>
      <main id="customer-main" className="customer-container customer-main" data-home={pathname === '/'} data-portal={portal} tabIndex={-1}>
        {portal && requester && <ServiceNotices />}
        <Suspense fallback={<p className="customer-card" role="status">Loading…</p>}><Outlet /></Suspense>
      </main>
      <footer className="customer-footer">
        <div className="customer-container">
          <Link className="customer-footer-brand" to="/" aria-label="Routewell home"><BrandLogo decorative /></Link>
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
            <p>© 2026 Routewell</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
