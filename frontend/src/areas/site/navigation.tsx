import { Navigate, useLocation } from 'react-router-dom'
import type { Role } from '../../api'

export const customerHome = '/portal'

export function signedInDestination(role: Role, returnTo: unknown) {
  const root = role === 'REQUESTER' ? customerHome : '/app'
  if (typeof returnTo === 'string') {
    const pathname = returnTo.split(/[?#]/, 1)[0]
    if (!pathname.includes('\\') && (pathname === root || pathname.startsWith(root + '/'))) return returnTo
  }
  return role === 'REQUESTER' ? customerHome : '/app/tickets'
}

export function SignInRedirect() {
  const { pathname, search, hash } = useLocation()
  return <Navigate replace to="/login" state={{ returnTo: pathname + search + hash }} />
}

export function LegacyStaffRedirect() {
  const { pathname, search, hash } = useLocation()
  return <Navigate replace to={'/app' + pathname + search + hash} />
}
