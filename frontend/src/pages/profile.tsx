import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Spinner,
} from '@/components/ui/primitives'
import {
  PasswordField,
  PasswordStrength,
  validateNewPassword,
} from '@/components/ui/password-field'
import { useAuth } from '@/hooks/use-auth'
import {
  changePassword,
  getProfile,
  getSessions,
  problem,
  saveProfile,
  signOutOthers,
} from '@/services/auth'
import type { ThemePreference, User } from '@/services/auth'

const formatDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
type Details = { name: string; theme: ThemePreference }
type Password = {
  currentPassword: string
  password: string
  confirmPassword: string
}

function DetailsForm({ user }: { user: User }) {
  const form = useForm<Details>({
    defaultValues: { name: user.name, theme: user.theme },
  })
  const queryClient = useQueryClient()
  return (
    <section className="panel profile-card">
      <h2>Personal information</h2>
      <dl>
        <div>
          <dt>Email address</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt>Verification</dt>
          <dd>{user.emailVerified ? 'Verified' : 'Pending'}</dd>
        </div>
        <div>
          <dt>Member since</dt>
          <dd>{formatDate(user.createdAt)}</dd>
        </div>
      </dl>
      <form
        onSubmit={form.handleSubmit(async ({ name, theme }) => {
          try {
            const updated = await saveProfile(name.trim(), theme)
            queryClient.setQueryData(['profile', user.id], updated)
            toast.success('Profile updated.')
          } catch (error) {
            form.setError('root', { message: problem(error).detail })
          }
        })}
      >
        <Input
          label="Full name"
          maxLength={120}
          autoComplete="name"
          aria-invalid={!!form.formState.errors.name}
          aria-describedby={
            form.formState.errors.name ? 'profile-name-error' : undefined
          }
          {...form.register('name', {
            validate: (value) => !!value.trim() || 'Enter your name.',
          })}
        />
        {form.formState.errors.name && (
          <p className="field-error" id="profile-name-error" role="alert">
            {form.formState.errors.name.message}
          </p>
        )}
        <label className="field">
          Theme preference
          <select className="input" {...form.register('theme')}>
            <option value="SYSTEM">System</option>
            <option value="LIGHT">Light</option>
            <option value="DARK">Dark</option>
          </select>
        </label>
        {form.formState.errors.root && (
          <p className="field-error" role="alert">
            {form.formState.errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? (
            <Spinner label="Saving…" />
          ) : (
            'Save profile'
          )}
        </Button>
      </form>
    </section>
  )
}

function PasswordForm() {
  const navigate = useNavigate()
  const form = useForm<Password>()
  const password = useWatch({
    control: form.control,
    name: 'password',
    defaultValue: '',
  })
  const errors = form.formState.errors
  return (
    <section className="panel profile-card">
      <h2>Change password</h2>
      <p>You’ll sign in again on all devices after changing your password.</p>
      <form
        onSubmit={form.handleSubmit(async (fields) => {
          try {
            await changePassword(
              fields.currentPassword,
              fields.password,
              fields.confirmPassword,
            )
            toast.success('Password changed. Sign in with your new password.')
            await navigate('/login', { replace: true })
          } catch (error) {
            form.setError('root', { message: problem(error).detail })
          }
        })}
      >
        <PasswordField
          label="Current password"
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...form.register('currentPassword', {
            required: 'Enter your current password.',
          })}
        />
        <PasswordField
          label="New password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...form.register('password', { validate: validateNewPassword })}
        />
        <PasswordStrength value={password} />
        <PasswordField
          label="Confirm password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...form.register('confirmPassword', {
            validate: (value) =>
              (!!value && value === form.getValues('password')) ||
              'Passwords must match.',
          })}
        />
        {errors.root && (
          <p className="field-error" role="alert">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? (
            <Spinner label="Updating…" />
          ) : (
            'Change password'
          )}
        </Button>
      </form>
    </section>
  )
}

function Sessions({ user }: { user: User }) {
  const sessions = useQuery({
    queryKey: ['sessions', user.id],
    queryFn: getSessions,
    retry: false,
  })
  const active = sessions.data ?? []
  return (
    <section className="panel profile-card">
      <h2>Active sessions</h2>
      {sessions.isPending ? (
        <Spinner label="Loading sessions" />
      ) : sessions.isError ? (
        <ErrorState
          message="Could not load sessions."
          retry={() => void sessions.refetch()}
        />
      ) : active.length === 0 ? (
        <EmptyState
          title="No active sessions"
          description="Your sessions will appear here."
        />
      ) : (
        <ul className="session-list">
          {active.map((session) => (
            <li key={session.id}>
              <strong>
                {session.current ? 'This session' : 'Other session'}
              </strong>
              <span>Last refreshed {formatDate(session.lastRefreshedAt)}</span>
              <span>Expires {formatDate(session.expiresAt)}</span>
            </li>
          ))}
        </ul>
      )}
      {active.some((session) => !session.current) && (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            try {
              await signOutOthers()
              await sessions.refetch()
              toast.success('Other sessions signed out.')
            } catch (error) {
              toast.error(problem(error).detail)
            }
          }}
        >
          <Button type="submit" className="quiet">
            Sign out of other sessions
          </Button>
        </form>
      )}
    </section>
  )
}

export function Profile() {
  const { user } = useAuth()
  const profile = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: getProfile,
    enabled: !!user,
    retry: false,
  })
  if (!user) return null
  const active = profile.data ?? user
  const initials = active.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase()
  return (
    <div className="wrap section-space profile-page">
      <header className="section-heading">
        <div className="profile-avatar" aria-hidden>
          {initials}
        </div>
        <h1>Your profile</h1>
        <p>{active.name}</p>
        <div className="profile-roles">
          {active.roles.map((role) => (
            <Badge key={role}>{role}</Badge>
          ))}
        </div>
      </header>
      {profile.isError && (
        <ErrorState
          message="Could not refresh your profile."
          retry={() => void profile.refetch()}
        />
      )}
      <div className="profile-grid">
        <DetailsForm
          key={active.id + ':' + active.name + ':' + active.theme}
          user={active}
        />
        <PasswordForm />
        <Sessions user={active} />
      </div>
    </div>
  )
}

export function Unauthorized() {
  return (
    <div className="wrap section-space section-heading">
      <h1>Access restricted</h1>
      <p>Your account doesn’t have permission to open this page.</p>
      <Link className="button quiet" to="/dashboard/user">
        Back to your dashboard
      </Link>
    </div>
  )
}
