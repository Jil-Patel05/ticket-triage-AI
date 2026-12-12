import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { Check } from 'lucide-react'
import { api, ApiError, type Session } from '../../api'
import { RequestTracker } from '../../components/portal/RequestTracker'
import { usePageMetadata } from './SiteLayout'

export const demoUsers = [
  { label: 'Requester', email: 'ravi@customer.test' },
  { label: 'Agent', email: 'agent.identity@acmecloud.test' },
  { label: 'Team lead', email: 'lead.identity@acmecloud.test' },
  { label: 'Admin', email: 'admin@acmecloud.test' },
]

type Credentials = { email: string; password: string; fullName?: string }

export function AuthPage({ signup = false, onAuth }: { signup?: boolean; onAuth: (session: Session, demo: boolean) => void }) {
  const { state } = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [meetsPasswordLength, setMeetsPasswordLength] = useState(false)
  const title = signup ? 'Create an account' : 'Sign in to AcmeCloud'
  usePageMetadata(title, signup ? 'Create an account for AcmeCloud Support.' : 'Sign in to AcmeCloud Support.')
  const demo = useQuery({
    queryKey: ['demo-sign-in'], enabled: !signup, queryFn: () => api<{ enabled: boolean }>('/auth/demo'),
  })
  const auth = useMutation({
    mutationFn: ({ credentials }: { credentials: Credentials; demo?: boolean }) =>
      api<Session>(signup ? '/auth/register' : '/auth/login', { method: 'POST', body: credentials }),
    onSuccess: (session, { demo }) => onAuth(session, Boolean(demo)),
  })
  const fields = auth.error instanceof ApiError ? auth.error.fields : {}

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (auth.isPending) return
    const data = new FormData(event.currentTarget)
    auth.mutate({ credentials: {
      email: String(data.get('email')).trim(),
      password: String(data.get('password')),
      ...(signup && { fullName: String(data.get('fullName')).trim() }),
    } })
  }

  return (
    <div className="site-auth-grid">
      <section className="customer-card customer-auth">
        <h1>{title}</h1>
        {signup && state?.returnTo === '/portal/new' && <p>Create an account to raise and track requests.</p>}
        <form className="customer-form" onSubmit={submit}>
          {signup && <label>Full name
            <input name="fullName" autoComplete="name" required maxLength={120}
              aria-invalid={Boolean(fields.fullName)} aria-describedby={fields.fullName ? 'name-error' : undefined} />
            {fields.fullName && <span className="customer-error" id="name-error">{fields.fullName}</span>}
          </label>}
          <label>Email
            <input name="email" type="email" autoComplete="username" required maxLength={255}
              aria-invalid={Boolean(fields.email)} aria-describedby={fields.email ? 'email-error' : undefined} />
            {fields.email && <span className="customer-error" id="email-error">{fields.email}</span>}
          </label>
          <div className="customer-password">
            <label htmlFor="auth-password">Password</label>
            <div className="customer-actions">
              <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} required
                autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 10 : undefined} maxLength={72}
                onChange={signup ? (event) => setMeetsPasswordLength(event.target.value.length >= 10) : undefined}
                aria-invalid={Boolean(fields.password)}
                aria-describedby={fields.password ? 'password-error' : signup ? 'password-hint' : undefined} />
              <button className="customer-button" type="button" aria-controls="auth-password" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? 'Hide password' : 'Show password'}
              </button>
            </div>
            {fields.password ? <span className="customer-error" id="password-error">{fields.password}</span> :
              signup && <span className="customer-muted" id="password-hint" aria-live="polite">
                {meetsPasswordLength ? 'Password length meets the requirement.' : 'At least 10 characters.'}
              </span>}
          </div>
          {auth.error && <p className="customer-error" role="alert">{auth.error.message}</p>}
          <button className="customer-button customer-primary" type="submit" disabled={auth.isPending}>
            {signup ? (auth.isPending ? 'Creating account…' : 'Create account') : (auth.isPending ? 'Signing in…' : 'Sign in')}
          </button>
        </form>
        {!signup && demo.data?.enabled && (
          <div className="customer-demo">
            <p>Try a demo account</p>
            <div className="customer-actions">
              {demoUsers.map(({ email, label }) => <button key={email} className="customer-button" type="button"
                disabled={auth.isPending} onClick={() => auth.mutate({ demo: true, credentials: { email, password: 'Passw0rd!' } })}>{label}</button>)}
            </div>
          </div>
        )}
        <p>{signup ? 'Already have an account? ' : 'New here? '}
          <Link to={signup ? '/login' : '/signup'} state={state}>{signup ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </section>
      <aside className="site-auth-preview" aria-label="Your support requests">
        <RequestTracker step={3} />
        <ul>
          {['Follow every request', 'Reply to our team', 'Keep your history in one place'].map(text =>
            <li key={text}><Check size={20} aria-hidden="true" />{text}</li>)}
        </ul>
      </aside>
    </div>
  )
}
