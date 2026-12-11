import type { Attachment } from '../../api'

export type CustomerCode = 'RECEIVED' | 'WITH_TEAM' | 'IN_PROGRESS' | 'WAITING_ON_YOU' | 'RESOLVED' | 'CLOSED' | 'CANCELLED' | 'LINKED'
export type CustomerStatus = { code: CustomerCode; label: string }
export type TrackerStep = {
  key: CustomerCode; label: string; state: 'done' | 'current' | 'upcoming'; reachedAt?: string; tag?: string
}
export const impacts = [
  { code: 'QUESTION', label: 'Just a question', description: 'I need information or advice.' },
  { code: 'MINOR', label: 'Minor problem', description: 'I can keep working.' },
  { code: 'BLOCKING', label: 'Blocking my work', description: 'I cannot continue my work.' },
  { code: 'WIDESPREAD', label: 'Affecting many people', description: 'Several people are affected.' },
] as const
export type Impact = typeof impacts[number]['code']
export type Activity =
  | { type: 'STATUS'; at: string; label: string }
  | { type: 'COMMENT'; at: string; author: { name: string; role: 'REQUESTER' | 'SUPPORT' }; body: string; attachments?: Attachment[] }
export type Rating = { rating: number; comment: string | null; createdAt: string }
export type PortalRequest = {
  id: number; title: string; description: string; impact?: Impact; status: CustomerStatus
  tracker: TrackerStep[]; createdAt: string; updatedAt: string; handledBy?: string
  allowedActions: Array<'COMMENT' | 'CANCEL' | 'CONFIRM_RESOLVED' | 'REOPEN' | 'RATE'>
  attachments: Attachment[]; timeline: Activity[]; rating?: Rating
}
export type RequestRow = { id: number; title: string; status: CustomerStatus; updatedAt: string; latestActivity: string }
export type RequestPage = { items: RequestRow[]; page: number; size: number; totalElements: number; totalPages: number }
export const requestTabs = [
  { key: 'open', label: 'Open' }, { key: 'waiting', label: 'Waiting for you' },
  { key: 'resolved', label: 'Resolved' }, { key: 'all', label: 'All' },
] as const
export type RequestCounts = Record<typeof requestTabs[number]['key'], number>

export const requestUrl = (id: number | string) => `/portal/requests/${id}`
