import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Session, type User } from './api'
import { Shell } from './components/Shell'
import { AuthPage } from './areas/site/AuthPage'
import { customerHome, LegacyStaffRedirect, SignInRedirect, signedInDestination } from './areas/site/navigation'
import { SiteLayout, SiteHome, MyRequests, RaiseRequest } from './areas/site/SiteLayout'
import { AccountPage } from './areas/portal/AccountPage'
import { QueuePage } from './pages/QueuePage'
import { SearchPage } from './pages/SearchPage'
import { TicketDetailPage } from './pages/TicketDetailPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { EvaluationPage } from './pages/EvaluationPage'
import { DemoPage } from './pages/DemoPage'
import { TeamPage } from './pages/TeamPage'

const TicketFormPage = lazy(() => import('./pages/TicketFormPage').then(({ TicketFormPage: page }) => ({ default: page })))

const storageKey = 'ticket-triage-session'

function readSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
  } catch {
    return null
  }
}

export function App() {
  const [stored, setSession] = useState(readSession)
  const client = useQueryClient()
  const location = useLocation()
  const profile = useQuery({
    queryKey: ['session', stored?.token],
    enabled: Boolean(stored),
    queryFn: ({ signal }) => api<User>('/me', { token: stored?.token, signal }),
  })
  const session = stored && profile.data ? { token: stored.token, user: profile.data } : null

  function signIn(next: Session) {
    client.setQueryData(['session', next.token], next.user)
    sessionStorage.setItem(storageKey, JSON.stringify(next))
    setSession(next)
  }
  const signOut = useCallback(() => {
    sessionStorage.removeItem(storageKey)
    setSession(null)
    client.clear()
  }, [client])

  useEffect(() => {
    window.addEventListener('triage-session-expired', signOut)
    return () => window.removeEventListener('triage-session-expired', signOut)
  }, [signOut])

  if (stored && !session) {
    return (
      <div data-area="portal" className="customer-area">
        <main className="customer-container customer-main">
          {profile.error ? (
            <div role="alert">
              <p>{profile.error.message}</p>
              <button className="customer-button" type="button" onClick={() => profile.refetch()}>Try again</button>{' '}
              <button className="customer-button" type="button" onClick={signOut}>Sign out</button>
            </div>
          ) : <p role="status">Signing you in…</p>}
        </main>
      </div>
    )
  }

  const staff = session && session.user.role !== 'REQUESTER' ? { token: session.token, user: session.user } : null
  const requester = session?.user.role === 'REQUESTER' ? session : null
  const authDestination = session ? signedInDestination(session.user.role, location.state?.returnTo) : '/'

  return (
    <Routes>
      <Route element={<SiteLayout session={session} />}>
        <Route index element={<SiteHome session={session} />} />
        <Route path="/login" element={session ? <Navigate replace to={authDestination} /> : <AuthPage key="login" onAuth={signIn} />} />
        <Route path="/signup" element={session ? <Navigate replace to={authDestination} /> : <AuthPage key="signup" signup onAuth={signIn} />} />
        {requester ? (
          <Route path="/portal">
            <Route index element={<MyRequests />} />
            <Route path="new" element={<RaiseRequest />} />
            <Route path="account" element={<AccountPage session={requester} onProfileChange={signIn} onSignOut={signOut} />} />
            <Route path="*" element={<Navigate replace to={customerHome} />} />
          </Route>
        ) : <Route path="/portal/*" element={staff ? <Navigate replace to="/app/tickets" /> : <SignInRedirect />} />}
      </Route>
      <Route path="/submit" element={<Navigate replace to="/portal/new" />} />
      {['/tickets/*', '/search', '/team', '/analytics', '/admin/*'].map(path => (
        <Route key={path} path={path} element={<LegacyStaffRedirect />} />
      ))}
      {staff ? (
        <Route path="/app" element={<Shell session={staff} onSignOut={signOut} onSessionChange={signIn} />}>
          <Route path="search" element={<SearchPage session={staff} />} />
          <Route path="analytics" element={staff.user.role === 'ADMIN' ? <AnalyticsPage session={staff} /> : <Navigate replace to="/app/tickets" />} />
          <Route path="admin/evaluation" element={staff.user.role === 'ADMIN' ? <EvaluationPage session={staff} /> : <Navigate replace to="/app/tickets" />} />
          <Route path="admin/demo" element={staff.user.role === 'ADMIN' ? <DemoPage session={staff} /> : <Navigate replace to="/app/tickets" />} />
          <Route path="team" element={staff.user.role === 'AGENT' ? <Navigate replace to="/app/tickets" /> : <TeamPage session={staff} />} />
          <Route path="tickets" element={<QueuePage session={staff} />} />
          <Route path="tickets/new" element={<Suspense fallback={<p role="status">Loading form…</p>}><TicketFormPage session={staff} /></Suspense>} />
          <Route path="tickets/:id" element={<TicketDetailPage session={staff} />} />
          <Route path="tickets/:id/edit" element={<Suspense fallback={<p role="status">Loading form…</p>}><TicketFormPage session={staff} /></Suspense>} />
          <Route path="*" element={<Navigate replace to="/app/tickets" />} />
        </Route>
      ) : <Route path="/app/*" element={requester ? <Navigate replace to={customerHome} /> : <SignInRedirect />} />}
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  )
}
