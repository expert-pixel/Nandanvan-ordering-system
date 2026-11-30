import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'
import { Notice, Spinner, btnGhost } from './ui'

/** UI convenience only. REAL protection is Row Level Security in the database. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { loading, session, profile, signOut } = useAuth()
  if (loading) return <Spinner />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) {
    return (
      <Notice title="No access yet" action={<button className={btnGhost} onClick={signOut}>Sign out</button>}>
        You are signed in, but this account has not been linked to a restaurant. Ask the restaurant admin to add you under Admin &rarr; Staff.
      </Notice>
    )
  }
  if (!roles.includes(profile.role)) {
    return (
      <Notice title="Not allowed" action={<button className={btnGhost} onClick={signOut}>Sign out</button>}>
        Your account ({profile.role}) cannot open this page.
      </Notice>
    )
  }
  return <>{children}</>
}
