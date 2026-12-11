import { lazy, Suspense, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import '../../styles/tickets.css'
import '../../styles/search.css'
import '../../styles/triage.css'
import '../../styles/reports.css'
import '../../styles/staff-conversation.css'
import type { Session, StaffSession } from '../../api'
import { Shell } from '../../components/Shell'
import { QueuePage } from '../../pages/QueuePage'
import { SearchPage } from '../../pages/SearchPage'
import { TicketDetailPage } from '../../pages/TicketDetailPage'
import { AnalyticsPage } from '../../pages/AnalyticsPage'
import { EvaluationPage } from '../../pages/EvaluationPage'
import { DemoPage } from '../../pages/DemoPage'
import { TeamPage } from '../../pages/TeamPage'
import { ManageHelpPage } from './ManageHelpPage'
import { ManageNoticesPage } from './ManageNoticesPage'

const TicketFormPage = lazy(() => import('../../pages/TicketFormPage').then(({ TicketFormPage: page }) => ({ default: page })))

export default function StaffWorkspace({ session, onSignOut, onSessionChange }: {
  session: StaffSession; onSignOut: () => void; onSessionChange: (session: Session) => void
}) {
  const [characterShortcuts, setCharacterShortcuts] = useState(() => localStorage.getItem('staff-character-shortcuts') !== 'off')
  const [demoTicketIds, setDemoTicketIds] = useState<number[]>([])
  function changeCharacterShortcuts(enabled: boolean) {
    localStorage.setItem('staff-character-shortcuts', enabled ? 'on' : 'off')
    setCharacterShortcuts(enabled)
  }
  const queue = <Navigate replace to="/app/tickets" />
  const ticketForm = <Suspense fallback={<p role="status">Loading form…</p>}><TicketFormPage session={session} /></Suspense>
  const admin = session.user.role === 'ADMIN'
  return (
    <Routes>
      <Route element={<Shell session={session} onSignOut={onSignOut} onSessionChange={onSessionChange}
        characterShortcuts={characterShortcuts} onCharacterShortcutsChange={changeCharacterShortcuts} />}>
        <Route path="search" element={<SearchPage session={session} />} />
        <Route path="analytics" element={admin ? <AnalyticsPage session={session} /> : queue} />
        <Route path="admin/evaluation" element={admin ? <EvaluationPage session={session} /> : queue} />
        <Route path="admin/demo" element={admin ? <DemoPage session={session} ticketIds={demoTicketIds} onBatchSent={setDemoTicketIds} /> : queue} />
        <Route path="admin/help" element={admin ? <ManageHelpPage session={session} /> : queue} />
        <Route path="admin/announcements" element={admin ? <ManageNoticesPage session={session} /> : queue} />
        <Route path="team" element={session.user.role === 'AGENT' ? queue : <TeamPage session={session} />} />
        <Route path="tickets" element={<QueuePage session={session} characterShortcuts={characterShortcuts} />} />
        <Route path="tickets/new" element={ticketForm} />
        <Route path="tickets/:id" element={<TicketDetailPage session={session} characterShortcuts={characterShortcuts} />} />
        <Route path="tickets/:id/edit" element={ticketForm} />
        <Route path="*" element={queue} />
      </Route>
    </Routes>
  )
}
