import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { dashboardFor, logout, problem } from '@/services/auth'

export function AccountNavigation({
  mobile,
  onNavigate,
}: {
  mobile?: boolean
  onNavigate?: () => void
}) {
  const { user, status } = useAuth()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const display = mobile ? '' : 'desktop-auth'
  async function signOut() {
    setPending(true)
    try {
      await logout()
      onNavigate?.()
      toast.success('You’re signed out.')
      await navigate('/login', { replace: true })
    } catch (error) {
      toast.error(problem(error).detail)
    } finally {
      setPending(false)
    }
  }
  if (status === 'loading') return null
  if (!user)
    return (
      <>
        <Link
          className={display + ' text-link'}
          to="/login"
          onClick={onNavigate}
        >
          Login
        </Link>
        <Link
          className={display + ' button'}
          to="/register"
          onClick={onNavigate}
        >
          Get started
        </Link>
      </>
    )
  return (
    <>
      <Link className={display} to={dashboardFor(user)} onClick={onNavigate}>
        Dashboard
      </Link>
      <Link className={display} to="/profile" onClick={onNavigate}>
        Profile
      </Link>
      <Button
        className={display + ' quiet'}
        disabled={pending}
        onClick={() => void signOut()}
      >
        {pending ? 'Signing out…' : 'Sign out'}
      </Button>
    </>
  )
}
