import { useEffect } from 'react'
import { Navigate, Outlet, useParams } from 'react-router'
import { toast } from 'sonner'
import { Spinner } from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { useTheme } from '@/hooks/use-theme'
import { clearExpiredNotice, restoreAccount } from '@/services/auth'

export function AccountBootstrap() {
  const { user, expired } = useAuth()
  const { applyPreference } = useTheme()
  const preference = user?.theme
  useEffect(() => restoreAccount(), [])
  useEffect(() => {
    if (preference) applyPreference(preference)
  }, [preference, applyPreference])
  useEffect(() => {
    if (expired) {
      toast.info('Your session ended. Sign in again to continue.')
      clearExpiredNotice()
    }
  }, [expired])
  return null
}

export function RequireAccount({
  dashboard = false,
  creator = false,
}: {
  dashboard?: boolean
  creator?: boolean
}) {
  const { role } = useParams()
  const { status, user } = useAuth()
  if (status === 'loading')
    return (
      <div className="wrap section-space">
        <Spinner label="Restoring session" />
      </div>
    )
  if (!user) return <Navigate to="/login" replace />
  if (creator && !user.roles.includes('CREATOR'))
    return <Navigate to="/unauthorized" replace />
  if (
    dashboard &&
    (role === 'admin'
      ? !user.roles.includes('ADMIN')
      : role === 'creator'
        ? !user.roles.includes('CREATOR')
        : role !== 'user')
  ) {
    return <Navigate to="/unauthorized" replace />
  }
  return <Outlet />
}
