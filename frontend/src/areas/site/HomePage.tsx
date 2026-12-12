import { Activity, Check, CreditCard, KeyRound, Lightbulb, Plug2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Session } from '../../api'
import { RequestTracker } from '../../components/portal/RequestTracker'
import { HelpSearch, PopularArticles, helpUrl, type Topic } from './HelpContent'
import { ServiceNotices } from './ServiceNotices'
import { RaiseLink, usePageMetadata } from './SiteLayout'
import { HeroLayers, PageRoute, Reveal, RoutePin, RouteSteps } from '../../components/SiteMotion'
import { SiteFaq } from '../../components/SiteFaq'
import skyline from '../../assets/brand/footer/closing-skyline.svg'

const popularTopics: Array<{ label: string; topic: Topic }> = [
  { label: 'Sign-in problems', topic: 'LOGIN_ACCESS' },
  { label: 'Invoices and billing', topic: 'BILLING' },
  { label: 'API keys', topic: 'INTEGRATIONS' },
  { label: 'Slow or down', topic: 'TROUBLESHOOTING' },
]

const services = [
  { title: 'Report a problem', body: 'Something is broken, slow or unavailable. Tell us what you see and we start right away.', icon: Activity, tone: 'brand', topic: 'TROUBLESHOOTING' },
  { title: 'Billing and payments', body: 'Questions about invoices, refunds, plans, or a charge you do not recognise.', icon: CreditCard, tone: 'sky', topic: 'BILLING' },
  { title: 'Account and access', body: 'Passwords, sign-in, permissions and team members.', icon: KeyRound, tone: 'sun', topic: 'LOGIN_ACCESS' },
  { title: 'Integrations and API', body: 'Connect AcmeCloud to your tools, and get help with API keys and webhooks.', icon: Plug2, tone: 'sky', topic: 'INTEGRATIONS' },
  { title: 'Ideas and feedback', body: 'Missing something? Tell us what would make AcmeCloud better.', icon: Lightbulb, tone: 'brand', topic: 'GETTING_STARTED' },
] as const

const steps = [
  ['Raise a request', 'Sign in and describe the problem. Add a screenshot if it helps.'],
  ['We route it', 'Our system reads your request, picks the right team and flags anything urgent. A person checks whatever it is unsure about.'],
  ['Follow along', 'See every status change, reply to our team and attach files on the request page.'],
]

const faq = [
  ['Do I need an account to raise a request?', 'Yes. An account lets you follow your request, reply to our team and see your earlier requests.'],
  ['How quickly will someone reply?', "Our team works Monday to Friday, 9:00 to 18:00 IST. Requests marked 'Blocking my work' or 'Affecting many people' are looked at first."],
  ['What does “Waiting for you” mean?', 'Our team asked you a question. Reply on the request page and we will continue.'],
  ['Can I add screenshots or files?', 'Yes. Images, PDFs, text and log files, up to 5 MB each.'],
  ['How do I reopen a request?', 'Open the request and choose Reopen within 14 days of the resolution.'],
  ['Who can see my request?', 'Only you and our support team.'],
]

export function HomePage({ session }: { session: Session | null }) {
  usePageMetadata('', 'Find answers to common AcmeCloud questions, contact support, and follow your support requests.')
  const staff = session && session.user.role !== 'REQUESTER'
  return (
    <>
      <PageRoute />
      <section className="site-hero">
        <HeroLayers />
        <div className="customer-container site-hero-inner">
          <div className="site-hero-content">
            <h1>Get help, and see exactly where your request stands</h1>
            <p>Tell us what is wrong. We send it to the right team, and you follow every update in one place.</p>
            <HelpSearch example />
            <div className="customer-actions site-hero-actions">
              {staff ? <Link className="customer-button customer-primary" to="/app/tickets">Open agent workspace</Link> : (
                <><RaiseLink session={session} primary /><Link className="customer-button" to="/portal">Track my requests</Link></>
              )}
            </div>
            <ul className="site-topic-links" aria-label="Popular topics">
              {popularTopics.map(({ label, topic }) => <li key={topic}><Link to={helpUrl('', topic)}>{label}</Link></li>)}
            </ul>
          </div>
          <div className="site-hero-preview" aria-hidden="true">
            <div className="site-ticket site-ticket-front">
              <p>Can't sign in after changing my password</p>
              <RequestTracker step={3} animate />
            </div>
            <div className="site-ticket site-ticket-back">
              <p>Charged twice this month</p>
              <RequestTracker step={2} animate />
            </div>
          </div>
        </div>
      </section>

      <div className="customer-container site-home-content">
        <ServiceNotices />

        <section className="site-section" id="services">
          <h2>What we can help with</h2>
          <div className="site-service-grid">
            {services.map(({ title, body, icon: Icon, tone, topic }, index) => (
              <Reveal key={title} delay={index * 0.08} y={20} className="site-service-reveal">
                <article className="site-service" data-tone={tone}>
                  <Icon size={26} aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{body}</p>
                  <div className="customer-actions"><Link to={helpUrl('', topic)}>See help articles</Link><RaiseLink session={session} /></div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="site-section site-how">
          <div>
            <h2>From problem to solution</h2>
            <RouteSteps steps={steps} />
          </div>
          <div className="customer-card site-how-preview"><RequestTracker step={3} /></div>
        </section>

        <section className="site-section site-expect">
          <h2>What you can expect</h2>
          <ul>
            {['A reference number for every request.', 'Every update in one place: on the request page and in the bell menu.',
              'A person reviews anything the system is not sure about.'].map((text, index) =>
              <li key={text}><Reveal delay={index * 0.1}><Check size={18} aria-hidden="true" /><span>{text}</span></Reveal></li>)}
          </ul>
        </section>

        <PopularArticles limit={6} />

        <SiteFaq items={faq} />
      </div>

      {!staff && <section className="site-section site-closing">
        <div className="customer-container site-closing-content">
          <div><h2>Still stuck?</h2><p>Raise a request and we will take it from here.</p></div>
          <RaiseLink session={session} primary />
        </div>
        <Reveal y={16} className="closing-skyline"><img src={skyline} alt="" width="1920" height="180" loading="lazy" /></Reveal>
        <RoutePin closing />
      </section>}
    </>
  )
}
