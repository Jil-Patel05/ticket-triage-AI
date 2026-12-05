import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from './api'
import { Shell } from './components/Shell'
import { LoginPage } from './pages/LoginPage'
import { QueuePage } from './pages/QueuePage'
import { SearchPage } from './pages/SearchPage'
import { TicketDetailPage } from './pages/TicketDetailPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { EvaluationPage } from './pages/EvaluationPage'
import { DemoPage } from './pages/DemoPage'
import { TeamPage } from './pages/TeamPage'

const PublicSubmitPage = lazy(() => import('./pages/TicketFormPage').then(({ PublicSubmitPage: page }) => ({ default: page })))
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
  const [session, setSession] = useState(readSession)
  const client = useQueryClient()
  function signIn(next: Session) {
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

  return (
    <Routes>
      <Route path="/" element={<Navigate replace to="/tickets" />} />
      <Route path="/login" element={session ? <Navigate replace to="/tickets" /> : <LoginPage onLogin={signIn} />} />
      <Route path="/submit" element={<Suspense fallback={<p className="standalone-card" role="status">Loading form…</p>}><PublicSubmitPage /></Suspense>} />
      {session ? (
        <Route element={<Shell session={session} onSignOut={signOut} onSessionChange={signIn} />}>
          <Route path="/search" element={<SearchPage session={session} />} />
          <Route path="/analytics" element={session.user.role === 'ADMIN' ? <AnalyticsPage session={session} /> : <Navigate replace to="/tickets" />} />
          <Route path="/admin/evaluation" element={session.user.role === 'ADMIN' ? <EvaluationPage session={session} /> : <Navigate replace to="/tickets" />} />
          <Route path="/admin/demo" element={session.user.role === 'ADMIN' ? <DemoPage session={session} /> : <Navigate replace to="/tickets" />} />
          <Route path="/team" element={session.user.role === 'AGENT' ? <Navigate replace to="/tickets" /> : <TeamPage session={session} />} />
          <Route path="/tickets" element={<QueuePage session={session} />} />
          <Route path="/tickets/new" element={<Suspense fallback={<p role="status">Loading form…</p>}><TicketFormPage session={session} /></Suspense>} />
          <Route path="/tickets/:id" element={<TicketDetailPage session={session} />} />
          <Route path="/tickets/:id/edit" element={<Suspense fallback={<p role="status">Loading form…</p>}><TicketFormPage session={session} /></Suspense>} />
        </Route>
      ) : (
        <>
          <Route path="/tickets/*" element={<Navigate replace to="/login" />} />
          <Route path="/search" element={<Navigate replace to="/login" />} />
          <Route path="/analytics" element={<Navigate replace to="/login" />} />
          <Route path="/team" element={<Navigate replace to="/login" />} />
          <Route path="/admin/*" element={<Navigate replace to="/login" />} />
        </>
      )}
      <Route path="*" element={<Navigate replace to="/tickets" />} />
    </Routes>
  )
}
