import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { api, type Session } from '../api'
import { Brand, ThemeToggle } from '../components/Shell'

const demoUsers = [
  { label: 'Agent', email: 'agent.identity@acmecloud.test' },
  { label: 'Team lead', email: 'lead.identity@acmecloud.test' },
  { label: 'Admin', email: 'admin@acmecloud.test' },
]

export function LoginPage({ onLogin }: { onLogin: (session: Session) => void }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const demo = useQuery({ queryKey: ['demo-sign-in'], queryFn: () => api<{ enabled: boolean }>('/auth/demo') })
  const login = useMutation({
    mutationFn: (credentials: { email: string; password: string }) =>
      api<Session>('/auth/login', { method: 'POST', body: credentials }),
    onSuccess: (session) => {
      onLogin(session)
      navigate('/tickets', { replace: true })
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    login.mutate({ email: email.trim(), password })
  }

  return (
    <div className="standalone">
      <header className="standalone-header"><Brand /><ThemeToggle /></header>
      <main className="standalone-card login-card">
        <h1>Sign in to AcmeCloud</h1>
        <form className="form-stack" onSubmit={submit}>
          <label className="field">Email<input className="control" type="email" autoComplete="username" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="field">Password<input className="control" type="password" autoComplete="current-password" required maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {login.error && <p className="error-text" role="alert">{login.error.message}</p>}
          <button type="submit" className="button primary" disabled={login.isPending}>{login.isPending ? 'Signing in…' : 'Sign in'}</button>
        </form>
        {demo.data?.enabled && (
          <div className="demo-sign-in">
            <p>Try a demo account</p>
            <div className="button-row">
              {demoUsers.map((user) => <button key={user.email} className="button" type="button" disabled={login.isPending} onClick={() => login.mutate({ email: user.email, password: 'Passw0rd!' })}>{user.label}</button>)}
            </div>
          </div>
        )}
        <Link className="text-link" to="/submit">Submit a support ticket</Link>
      </main>
    </div>
  )
}
