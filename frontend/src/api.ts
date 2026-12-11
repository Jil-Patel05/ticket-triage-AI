export type Role = 'ADMIN' | 'TEAM_LEAD' | 'AGENT' | 'REQUESTER'
export type Status = 'NEW' | 'TRIAGING' | 'NEEDS_REVIEW' | 'ROUTED' | 'IN_PROGRESS' | 'WAITING_ON_CUSTOMER' | 'RESOLVED' | 'CLOSED' | 'CANCELLED' | 'DUPLICATE' | 'TRIAGE_FAILED'
export type Priority = 'P1' | 'P2' | 'P3' | 'P4'
export type Team = { id: number; name: string }
export type Category = { id: number; code: string; name: string; defaultTeamId: number }
export type Member = { id: number; fullName: string; available: boolean; openTickets: number }
type Profile = { id: number; email: string; fullName: string }
export type StaffUser = Profile & {
  role: Exclude<Role, 'REQUESTER'>
  teamId: number | null; teamName: string | null; available: boolean
}
export type Requester = Profile & { role: 'REQUESTER' }
export type User = StaffUser | Requester
export type Session = { token: string; user: User }
export type StaffSession = { token: string; user: StaffUser }
export type Attachment = { id: number; fileName: string; size: number; contentType: string }
export type TicketInput = { title: string; description: string; requesterName: string; requesterEmail: string }
export type Ticket = Omit<TicketInput, 'requesterName' | 'requesterEmail'> & {
  id: number; requesterName: string | null; requesterEmail: string | null
  requesterId: number | null; customerReplyPending: boolean
  status: Status; category: Category | null; priority: Priority | null; isUrgent: boolean
  team: Team | null; assignee: Pick<Member, 'id' | 'fullName'> | null; routingSource: 'AI' | 'HUMAN' | null
  createdAt: string; updatedAt: string; resolvedAt: string | null; resolutionNotes: string | null
  triageError: string | null; isLabeled: boolean; duplicateOfId: number | null; aiSummary: string | null; confidence: number | null
}
export type SearchMode = 'semantic' | 'keyword'
export type SearchResult = { ticketId: number; title: string; excerpt: string; status: Status; category: string | null; score: number }
export type IndexProgress = { total: number; indexed: number }
export type SimilarTicket = {
  ticketId: number; title: string; score: number; kind: 'DUPLICATE' | 'SIMILAR'; status: Status; resolutionSnippet: string | null
}
export type SuggestedResolution = { fromTicketId: number; title: string; score: number; notes: string }
export type Neighbor = { ticketId: number; title: string; category: string; similarity: number }
export type Prediction = {
  id: number; categoryId: number; category: { code: string; confidence: number }; teamId: number; suggestedTeam: string
  knn: { code: string; confidence: number; neighbours: Neighbor[] } | null; llm: { code: string } | null
  priority: Priority; isUrgent: boolean; urgencyReasons: string[]; sentiment: string; summary: string
  suggestedReply: string | null
  possibleIncident: boolean; models: { embedding: string; llm: string | null }; latencyMs: number; fallback: boolean; strategy: string
}
export type Feedback = { id: number; field: string; aiValue: string | null; humanValue: string; accepted: boolean; agent: string; createdAt: string }
export type Incident = { anchorId: number; ticketIds: number[]; windowMinutes: number }
export type TicketRequester = { id: number; fullName: string; email: string; openRequests: number }
export type TicketDetail = {
  ticket: Ticket; prediction: Prediction | null; similar: SimilarTicket[]
  suggestedResolutions: SuggestedResolution[]; feedback: Feedback[]; requester: TicketRequester | null; attachments: Attachment[]
}
export type TicketPage = { items: Ticket[]; page: number; size: number; totalElements: number; totalPages: number }

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly fields: Record<string, string> = {}) {
    super(message)
  }
}

const errorMessages: Record<number, string> = {
  400: 'Check the information you entered and try again.',
  401: 'Sign in and try again.',
  403: 'You do not have access to this action. Check that you signed in with the right account.',
  404: 'This item could not be found. Return to the list and choose another item.',
  409: 'Refresh the latest information and try again.',
  429: 'Too many requests. Wait a moment and try again.',
  502: 'The support service is unavailable. Try again in a moment.',
  503: 'The support service is unavailable. Try again in a moment.',
  504: 'The support service did not respond in time. Try again in a moment.',
}

export async function api<T>(path: string, options: {
  token?: string; method?: string; body?: unknown; signal?: AbortSignal; idempotencyKey?: string
} = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json, application/problem+json' })
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  const multipart = options.body instanceof FormData
  if (options.body !== undefined && !multipart) headers.set('Content-Type', 'application/json')
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey)
  const response = await fetch(`/api${path}`, {
    method: options.method, headers, signal: options.signal,
    body: multipart ? options.body as FormData : options.body === undefined ? undefined : JSON.stringify(options.body),
  }).catch((error: unknown) => {
    if (options.signal?.aborted) throw error
    throw new ApiError(0, 'Could not connect. Check your connection and try again.')
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    if (response.status === 401 && options.token) window.dispatchEvent(new Event('triage-session-expired'))
    const detail = typeof problem?.detail === 'string' && problem.detail.trim()
    throw new ApiError(response.status, detail || errorMessages[response.status] || 'The request failed. Try again.', problem?.fields)
  }
  const content = await response.text()
  if (!content) return undefined as T
  try {
    return JSON.parse(content)
  } catch {
    throw new ApiError(response.status, 'The support service sent an unreadable response. Refresh the page and try again.')
  }
}

export function searchTickets(mode: SearchMode, query: string, token: string, signal?: AbortSignal, limit = 10) {
  const params = new URLSearchParams({ q: query, limit: String(limit) })
  return api<SearchResult[]>(`/search/${mode}?${params}`, { token, signal })
}
