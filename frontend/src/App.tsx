import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Session, type User } from './api'
import { AuthPage } from './areas/site/AuthPage'
import { customerHome, LegacyStaffRedirect, SignInRedirect, signedInDestination } from './areas/site/navigation'
import { SiteLayout } from './areas/site/SiteLayout'
import { HomePage } from './areas/site/HomePage'
import { HelpPage } from './areas/site/HelpPage'
import { ContactPage } from './areas/site/ContactPage'
import { AccountPage } from './areas/portal/AccountPage'
import { MyRequestsPage } from './areas/portal/MyRequestsPage'
import { RaiseRequestPage } from './areas/portal/RaiseRequestPage'

const HelpArticlePage = lazy(() => import('./areas/site/HelpArticlePage'))
const RequestDetailPage = lazy(() => import('./areas/portal/RequestDetailPage'))
const StaffWorkspace = lazy(() => import('./areas/app/StaffWorkspace'))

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
      <Route element={<SiteLayout session={session} onSignOut={signOut} />}>
        <Route index element={<HomePage session={session} />} />
        <Route path="/help" element={<HelpPage session={session} />} />
        <Route path="/help/:slug" element={<Suspense fallback={<p role="status">Loading help article…</p>}>
          <HelpArticlePage session={session} />
        </Suspense>} />
        <Route path="/contact" element={<ContactPage session={session} />} />
        <Route path="/login" element={session ? <Navigate replace to={authDestination} /> : <AuthPage key="login" onAuth={signIn} />} />
        <Route path="/signup" element={session ? <Navigate replace to={authDestination} /> : <AuthPage key="signup" signup onAuth={signIn} />} />
        {requester ? (
          <Route path="/portal">
            <Route index element={<MyRequestsPage session={requester} />} />
            <Route path="new" element={<RaiseRequestPage session={requester} />} />
            <Route path="requests/:id" element={<Suspense fallback={<p role="status">Loading your request…</p>}>
              <RequestDetailPage session={requester} />
            </Suspense>} />
            <Route path="account" element={<AccountPage session={requester} onProfileChange={signIn} onSignOut={signOut} />} />
            <Route path="*" element={<Navigate replace to={customerHome} />} />
          </Route>
        ) : <Route path="/portal/*" element={staff ? <Navigate replace to="/app/tickets" /> : <SignInRedirect />} />}
      </Route>
      <Route path="/submit" element={<Navigate replace to="/portal/new" />} />
      {['/tickets/*', '/search', '/team', '/analytics', '/admin/*'].map(path => (
        <Route key={path} path={path} element={<LegacyStaffRedirect />} />
      ))}
      <Route path="/app/*" element={staff ? (
        <Suspense fallback={<p role="status">Loading workspace…</p>}>
          <StaffWorkspace session={staff} onSignOut={signOut} onSessionChange={signIn} />
        </Suspense>
      ) : requester ? <Navigate replace to={customerHome} /> : <SignInRedirect />} />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  )
}
