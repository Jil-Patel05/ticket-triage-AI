import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, CircleCheck } from 'lucide-react'
import { api, ApiError, type Session } from '../../api'
import { RequestTracker } from '../../components/portal/RequestTracker'
import { usePageMetadata } from '../site/SiteLayout'
import { impacts, requestUrl, type Impact } from './requests'
import { AttachmentPicker, useAttachmentUpload } from '../../components/Attachments'
import { SuggestedArticles } from './SuggestedArticles'

type RequestInput = { title: string; description: string; impact: Impact; attachmentIds: number[] }
type Draft = Omit<RequestInput, 'attachmentIds'> & { id: string }

function freshDraft(): Draft {
  return { title: '', description: '', impact: 'MINOR', id: crypto.randomUUID() }
}

function initialDraft(storageKey: string, prefill: Partial<Draft> | null): Draft {
  let saved: Partial<Draft> | null = null
  try { saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') } catch { /* Storage may be unavailable. */ }
  const draft = prefill ?? saved
  return {
    id: !prefill && typeof saved?.id === 'string' ? saved.id : crypto.randomUUID(),
    title: typeof draft?.title === 'string' ? draft.title.slice(0, 200) : '',
    description: typeof draft?.description === 'string' ? draft.description.slice(0, 5000) : '',
    impact: impacts.find(choice => choice.code === draft?.impact)?.code ?? 'MINOR',
  }
}

export function RaiseRequestPage({ session }: { session: Session }) {
  usePageMetadata('Raise a request', 'Raise a request with AcmeCloud Support.')
  const { state } = useLocation()
  const navigate = useNavigate()
  const storageKey = `acmecloud-request-draft:${session.user.id}`
  const [draft, setDraft] = useState(() => initialDraft(storageKey, state))
  const { title, description, impact } = draft
  const [answered, setAnswered] = useState(false)
  const upload = useAttachmentUpload(session)
  const submission = useRef<{ payload: string; key: string } | null>(null)
  const client = useQueryClient()
  const send = useMutation({
    mutationFn: ({ body, key }: { body: RequestInput; key: string }) =>
      api<{ id: number }>('/portal/requests', { token: session.token, method: 'POST', body, idempotencyKey: key }),
    onSuccess: () => {
      upload.clear()
      setDraft(freshDraft())
      void client.invalidateQueries({ queryKey: ['portal-requests', session.user.id] })
    },
  })
  const fields = send.error instanceof ApiError ? send.error.fields : {}
  const answer = useMutation({
    mutationFn: (slug: string) => api<void>('/portal/help/answered', {
      token: session.token, method: 'POST', body: { slug, draftId: draft.id },
    }),
    onSuccess: () => { upload.clear(); setDraft(freshDraft()); setAnswered(true) },
  })
  const busy = send.isPending || answer.isPending

  useEffect(() => {
    try {
      if (title || description || impact !== 'MINOR') sessionStorage.setItem(storageKey, JSON.stringify(draft))
      else sessionStorage.removeItem(storageKey)
    } catch { /* The form remains usable when browser storage is unavailable. */ }
  }, [draft, title, description, impact, storageKey])

  useEffect(() => {
    if (state) void navigate('/portal/new', { replace: true, state: null })
  }, [state, navigate])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || upload.pending) return
    const body = { title: title.trim(), description: description.trim(), impact, attachmentIds: upload.files.map(file => file.id) }
    const payload = JSON.stringify(body)
    if (submission.current?.payload !== payload) submission.current = { payload, key: crypto.randomUUID() }
    send.mutate({ body, key: submission.current.key })
  }

  function reset() {
    send.reset()
    answer.reset()
    submission.current = null
    setAnswered(false)
    setDraft(freshDraft())
  }

  if (answered) return (
    <section className="customer-card portal-receipt">
      <CircleCheck size={32} aria-hidden="true" />
      <h1>Glad you found an answer</h1>
      <p role="status">Your support request was not sent.</p>
      <div className="customer-actions">
        <Link className="customer-button customer-primary" to="/portal">My requests</Link>
        <button className="customer-button" type="button" onClick={reset}>Raise another request</button>
      </div>
    </section>
  )

  if (send.data) return (
    <section className="customer-card portal-receipt" aria-labelledby="received-title">
      <CircleCheck size={32} aria-hidden="true" />
      <h1 id="received-title">We received your request</h1>
      <p role="status">Your reference number is <strong>#{send.data.id}</strong>.</p>
      <RequestTracker step={1} />
      <div className="portal-next-steps">
        <h2>What happens next</h2>
        <ul><li>We route your request to the right team.</li><li>You can follow updates on the request page.</li>
          <li>Reply there any time while your request is open.</li></ul>
      </div>
      <div className="customer-actions">
        <Link className="customer-button customer-primary" to={requestUrl(send.data.id)}>View request</Link>
        <button className="customer-button" type="button" onClick={reset}>Raise another request</button>
      </div>
    </section>
  )

  return (
    <section className="portal-page portal-raise">
      <Link className="portal-back" to="/portal"><ArrowLeft size={16} aria-hidden="true" />My requests</Link>
      <h1>Raise a request</h1>
      <SuggestedArticles title={title} session={session} disabled={busy || upload.pending}
        answerError={answer.error?.message} onAnswer={slug => answer.mutate(slug)}>
      <form className="customer-card customer-form" onSubmit={submit} onPaste={busy ? undefined : upload.paste}>
        {send.error && <p className="customer-error" role="alert">{send.error.message}</p>}
        <label>Summary
          <input name="title" value={title} maxLength={200} required placeholder="What is the problem?"
            aria-invalid={Boolean(fields.title)} aria-describedby="request-title-hint"
            onChange={event => setDraft({ ...draft, title: event.target.value })} />
          <span className={fields.title ? 'customer-error' : 'customer-muted'} id="request-title-hint">
            {fields.title || `${title.length} of 200 characters`}
          </span>
        </label>
        <label>Details
          <textarea name="description" value={description} maxLength={5000} required rows={7}
            placeholder="What happened? What did you expect?" aria-invalid={Boolean(fields.description)}
            aria-describedby="request-description-hint" onChange={event => setDraft({ ...draft, description: event.target.value })} />
          <span className={fields.description ? 'customer-error' : 'customer-muted'} id="request-description-hint">
            {fields.description || `${description.length} of 5,000 characters`}
          </span>
        </label>
        <fieldset className="portal-impact">
          <legend>How is this affecting you?</legend>
          <div>{impacts.map(choice => (
            <label key={choice.code}><input type="radio" name="impact" value={choice.code}
              checked={impact === choice.code} onChange={() => setDraft({ ...draft, impact: choice.code })} />
              <span><strong>{choice.label}</strong><span>{choice.description}</span></span>
            </label>
          ))}</div>
        </fieldset>
        <AttachmentPicker upload={upload} session={session} disabled={busy} />
        <button className="customer-button customer-primary" type="submit" disabled={busy || upload.pending}>
          {send.isPending ? 'Sending request…' : 'Send request'}
        </button>
      </form>
      </SuggestedArticles>
    </section>
  )
}
