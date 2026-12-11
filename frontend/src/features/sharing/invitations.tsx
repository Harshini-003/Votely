import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button, ErrorState, Skeleton } from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { authorized, problem } from '@/services/auth'

const path = '/users/me/invitations'
const tokenPattern = /^[A-Za-z0-9_-]{43}$/
type Entry = {
  id: string
  email: string
  expiresAt: string
  redeemed: boolean
  revoked: boolean
}

export function InvitationManager({
  id,
  type,
}: {
  id: string
  type: 'poll' | 'election'
}) {
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { user } = useAuth()
  const cache = useQueryClient()
  const key = ['invitations', user?.id, type, id]
  const invites = useQuery({
    queryKey: key,
    queryFn: () => authorized<Entry[]>({ url: path, params: { type, id } }),
    enabled: open && !!user,
  })

  async function issue() {
    setBusy(true)
    setLink('')
    try {
      const result = await authorized<{ link: string }>({
        url: path,
        method: 'POST',
        data: { type, id, email },
      })
      setLink(new URL(result.link, window.location.origin).href)
      setEmail('')
      await cache.invalidateQueries({ queryKey: key })
    } catch (error) {
      toast.error(
        problem(error).detail ??
          'Could not create an invitation for that eligible voter.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function revoke(entry: Entry) {
    setBusy(true)
    try {
      await authorized<void>({ url: path + '/' + entry.id, method: 'DELETE' })
      setLink('')
      await cache.invalidateQueries({ queryKey: key })
    } catch {
      toast.error('Could not revoke the invitation.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="wizard-fields">
      <Button
        className="quiet"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setLink('')
        }}
      >
        Private invitations
      </Button>
      {open && (
        <>
          <form
            className="wizard-fields"
            onSubmit={(event) => {
              event.preventDefault()
              void issue()
            }}
          >
            <label className="field">
              Eligible voter email
              <input
                className="input"
                type="email"
                maxLength={254}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <Button type="submit" disabled={busy}>
              Create 48-hour invitation
            </Button>
          </form>
          {link && (
            <label className="field">
              Copy the one-time invitation link
              <input
                className="input"
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
            </label>
          )}
          {invites.isError && (
            <ErrorState
              message="Could not load invitations."
              retry={() => void invites.refetch()}
            />
          )}
          {invites.data && (
            <ul>
              {invites.data.map((entry) => (
                <li className="card-meta" key={entry.id}>
                  <span>{entry.email}</span>
                  {entry.revoked ? (
                    <span>Revoked</span>
                  ) : entry.redeemed ? (
                    <span>Used</span>
                  ) : (
                    <Button
                      className="quiet"
                      disabled={busy}
                      onClick={() => void revoke(entry)}
                    >
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

export function AcceptInvitation() {
  const { status, user } = useAuth()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const token = hash.slice(1)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  async function accept() {
    setBusy(true)
    try {
      const destination = await authorized<{ path: string }>({
        url: path + '/claim',
        method: 'POST',
        data: { token },
      })
      if (/^\/(polls|elections)\/[a-f0-9-]{36}$/.test(destination.path)) {
        await navigate(destination.path, { replace: true })
      }
    } catch {
      setFailure(
        'This invitation is unavailable. Check that you are using the invited account and contact the organizer for a new link.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="wrap section-space section-heading">
      <h1>Voting invitation</h1>
      {!tokenPattern.test(token) ? (
        <p>The invitation link is incomplete.</p>
      ) : status === 'loading' ? (
        <Skeleton className="chart-skeleton" />
      ) : !user ? (
        <Link className="button" to="/login" state={{ invitation: token }}>
          Sign in to accept
        </Link>
      ) : (
        <Button disabled={busy} onClick={() => void accept()}>
          Accept invitation
        </Button>
      )}
      {failure && <p role="alert">{failure}</p>}
    </section>
  )
}
