import { Bug, CreditCard, Flag, HelpCircle, KeyRound, Lightbulb, Plug, Users, WifiOff, Zap } from 'lucide-react'
import type { Category, Priority, Status } from '../api'

export const statusLabels: Record<Status, string> = {
  NEW: 'New', TRIAGING: 'Triaging', NEEDS_REVIEW: 'Needs review', ROUTED: 'Routed',
  IN_PROGRESS: 'In progress', WAITING_ON_CUSTOMER: 'Waiting on customer', RESOLVED: 'Resolved',
  CLOSED: 'Closed', CANCELLED: 'Cancelled', DUPLICATE: 'Duplicate', TRIAGE_FAILED: 'Triage failed',
}

const categoryStyle = {
  LOGIN_AUTH: { tone: 'login', icon: KeyRound },
  ACCOUNT_MANAGEMENT: { tone: 'account', icon: Users },
  BILLING: { tone: 'billing', icon: CreditCard },
  BUG: { tone: 'bug', icon: Bug },
  INTEGRATION_API: { tone: 'integration', icon: Plug },
  OUTAGE_PERFORMANCE: { tone: 'outage', icon: WifiOff },
  FEATURE_REQUEST: { tone: 'feature', icon: Lightbulb },
  GENERAL_QUESTION: { tone: 'general', icon: HelpCircle },
}

export const priorities: Priority[] = ['P1', 'P2', 'P3', 'P4']

export function similarityLabel(score: number) {
  return `${Math.round(Math.max(0, Math.min(score, 1)) * 100)}% similar`
}

export function categoryTone(code: string) {
  return (categoryStyle[code as keyof typeof categoryStyle] ?? categoryStyle.GENERAL_QUESTION).tone
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className="chip status-chip" data-status={status}>{statusLabels[status]}</span>
}

export function CategoryBadge({ category }: { category: Category | null }) {
  if (!category) return <span className="unassigned">Uncategorized</span>
  const style = categoryStyle[category.code as keyof typeof categoryStyle] ?? categoryStyle.GENERAL_QUESTION
  const Icon = style.icon
  return <span className="chip category-chip" data-category={style.tone}><Icon size={14} aria-hidden="true" />{category.name}</span>
}

export function PriorityBadge({ priority, urgent }: { priority: Priority | null; urgent: boolean }) {
  return (
    <span className="priority-group">
      {priority ? <span className="chip priority-chip" data-priority={priority}><Flag size={14} aria-hidden="true" />{priority}</span> :
        <span className="unassigned">Unset</span>}
      {urgent && <span className="chip urgent-chip"><Zap size={13} aria-hidden="true" />Urgent</span>}
    </span>
  )
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function TicketTime({ value, detailed = false }: { value: string; detailed?: boolean }) {
  const date = new Date(value)
  const minutes = Math.round((date.getTime() - Date.now()) / 60000)
  const label = detailed ? fullDate.format(date) : Math.abs(minutes) < 60 ? relative.format(minutes, 'minute') :
    Math.abs(minutes) < 1440 ? relative.format(Math.round(minutes / 60), 'hour') :
      Math.abs(minutes) < 10080 ? relative.format(Math.round(minutes / 1440), 'day') : fullDate.format(date)
  return <time dateTime={value} title={fullDate.format(date)}>{label}</time>
}
