import type { FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api, ApiError, type Requester, type Session } from '../../api'
import { usePageMetadata } from '../site/SiteLayout'

export function AccountPage({ session, onProfileChange, onSignOut }: {
  session: Session; onProfileChange: (session: Session) => void; onSignOut: () => void
}) {
  usePageMetadata('Account', 'Manage your AcmeCloud Support account.')
  const token = session.token
  const profile = useMutation({
    mutationFn: (fullName: string) => api<Requester>('/me', { token, method: 'PATCH', body: { fullName } }),
  })
  const password = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      api<void>('/me/password', { token, method: 'POST', body }),
  })
  const nameError = profile.error instanceof ApiError ? profile.error.fields.fullName : undefined

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (profile.isPending) return
    const data = new FormData(event.currentTarget)
    profile.mutate(String(data.get('fullName')).trim(), {
      onSuccess: (user) => onProfileChange({ token, user }),
    })
  }

  function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password.isPending) return
    const form = event.currentTarget
    const data = new FormData(form)
    password.mutate({
      currentPassword: String(data.get('currentPassword')),
      newPassword: String(data.get('newPassword')),
    }, { onSuccess: () => form.reset() })
  }

  return (
    <>
      <h1>Account</h1>
      <div className="customer-account">
        <section className="customer-card">
          <h2>Profile</h2>
          <form className="customer-form" onSubmit={saveProfile}>
            <label>Full name
              <input name="fullName" autoComplete="name" defaultValue={session.user.fullName} maxLength={120} required
                aria-invalid={Boolean(nameError)} aria-describedby={nameError ? 'account-name-error' : undefined} />
              {nameError && <span className="customer-error" id="account-name-error">{nameError}</span>}
            </label>
            <dl className="customer-readonly"><dt>Email</dt><dd>{session.user.email}</dd></dl>
            {profile.error && <p className="customer-error" role="alert">{profile.error.message}</p>}
            {profile.isSuccess && <p role="status">Name updated.</p>}
            <button className="customer-button customer-primary" type="submit" disabled={profile.isPending}>
              {profile.isPending ? 'Saving…' : 'Save name'}
            </button>
          </form>
        </section>
        <section className="customer-card">
          <h2>Change password</h2>
          <form className="customer-form" onSubmit={savePassword}>
            <label>Current password<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={72} /></label>
            <label>New password
              <input name="newPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={72} aria-describedby="new-password-hint" />
              <span className="customer-muted" id="new-password-hint">At least 10 characters.</span>
            </label>
            {password.error && <p className="customer-error" role="alert">{password.error.message}</p>}
            {password.isSuccess && <p role="status">Password changed.</p>}
            <button className="customer-button customer-primary" type="submit" disabled={password.isPending}>
              {password.isPending ? 'Changing password…' : 'Change password'}
            </button>
          </form>
        </section>
      </div>
      <button className="customer-button" type="button" onClick={onSignOut}>Sign out</button>
    </>
  )
}
