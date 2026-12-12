import type { Session } from '../../api'
import { PopularArticles } from './HelpContent'
import { RaiseLink, supportEmail, supportHours, usePageMetadata } from './SiteLayout'

export function ContactPage({ session }: { session: Session | null }) {
  usePageMetadata('Contact', 'Find Routewell contact details, opening hours, and ways to get help.')
  return (
    <>
      <div className="public-page-band" aria-hidden="true" />
      <div className="site-contact">
        <section>
          <h1>Contact us</h1>
          <p>The fastest way to get help is to raise a request, because you can follow it and reply in one place.</p>
          <RaiseLink session={session} primary />
        </section>
        <dl className="customer-card site-contact-details">
          <div><dt>Email</dt><dd><a href={`mailto:${supportEmail}`}>{supportEmail}</a></dd></div>
          <div><dt>Phone</dt><dd>+91 00000 00000</dd></div>
          <div><dt>Hours</dt><dd>{supportHours}</dd></div>
          <div><dt>Address</dt><dd>Routewell, 1 Example Street, Mumbai (placeholder)</dd></div>
        </dl>
      </div>
      <p className="site-contact-note">Something urgent? Choose 'Blocking my work' or 'Affecting many people' when you raise the request so we see it first.</p>
      <PopularArticles limit={3} />
    </>
  )
}
