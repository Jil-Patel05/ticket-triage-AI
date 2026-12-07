import { CircleCheck, CircleDot, Clock3, Inbox, Link2, Users, X } from 'lucide-react'
import type { CustomerStatus } from '../../areas/portal/requests'

const icons = {
  RECEIVED: Inbox, WITH_TEAM: Users, IN_PROGRESS: CircleDot, WAITING_ON_YOU: Clock3,
  RESOLVED: CircleCheck, CLOSED: CircleCheck, CANCELLED: X, LINKED: Link2,
}

export function RequestStatus({ status }: { status: CustomerStatus }) {
  const Icon = icons[status.code]
  return <span className="request-status" data-code={status.code}><Icon size={15} aria-hidden="true" />{status.label}</span>
}
