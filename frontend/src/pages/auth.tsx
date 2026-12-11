import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleCheck, KeyRound } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button, Input, Spinner } from '@/components/ui/primitives'
import {
  PasswordField,
  PasswordStrength,
  validateNewPassword,
} from '@/components/ui/password-field'
import {
  dashboardFor,
  emailRequest,
  login,
  problem,
  register as registerAccount,
  resetPassword,
  verifyEmail,
} from '@/services/auth'

const labels = {
  login: {
    title: 'Welcome back',
    description: 'Sign in to your Votely workspace.',
    action: 'Log in',
  },
  register: {
    title: 'Make your voice heard.',
    description: 'Create your account and start making decisions together.',
    action: 'Create your account',
  },
  'forgot-password': {
    title: 'Forgot your password?',
    description: 'Enter your email address to request a reset link.',
    action: 'Request reset link',
  },
  'reset-password': {
    title: 'Choose a new password',
    description: 'Choose a unique password for your account.',
    action: 'Reset password',
  },
  'resend-verification': {
    title: 'Request a verification link',
    description: 'Enter the email address you used to register.',
    action: 'Request verification link',
  },
} as const

type Mode = keyof typeof labels
type Fields = {
  name: string
  email: string
  password: string
  confirmPassword: string
  acceptTerms: boolean
}
const emailRule = z.email()
const tokenRule = /^[A-Za-z0-9_-]{43}$/

function useEmailLinkToken() {
  const [token] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '',
  )
  useEffect(() => {
    if (window.location.hash.startsWith('#token=')) {
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      )
    }
  }, [])
  return token
}

function AuthLayout({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="wrap section-space auth-layout">
      <aside className="auth-aside">
        <img
          src={import.meta.env.BASE_URL + 'votely.svg'}
          alt=""
          width={68}
          height={68}
        />
        <p>
          Every Voice
          <br />
          Matters.
        </p>
        <span>Your Votely account</span>
      </aside>
      <section className="panel auth-panel">
        <KeyRound size={24} className="auth-icon" aria-hidden />
        <h1>{title}</h1>
        <p>{description}</p>
        {children}
      </section>
    </div>
  )
}

function Confirmed({ message }: { message: string }) {
  const reduced = useReducedMotion()
  return (
    <motion.p
      className="form-preview-note auth-success"
      role="status"
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.2 }}
    >
      <CircleCheck size={20} aria-hidden />
      {message}
    </motion.p>
  )
}

function AuthForm({ mode }: { mode: Mode }) {
  const info = labels[mode]
  const navigate = useNavigate()
  const location = useLocation()
  const linkToken = useEmailLinkToken()
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [unverified, setUnverified] = useState(false)
  const [invalidLink, setInvalidLink] = useState(false)
  const {
    register,
    handleSubmit,
    getValues,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Fields>()
  const password = useWatch({ control, name: 'password', defaultValue: '' })
  const resetMode = mode === 'reset-password'
  const registering = mode === 'register'
  const needsPassword = mode === 'login' || registering || resetMode
  const missingToken = resetMode && !tokenRule.test(linkToken)

  async function submit(fields: Fields) {
    setError('')
    setUnverified(false)
    try {
      if (mode === 'login') {
        const user = await login(fields.email.trim(), fields.password)
        toast.success('Signed in to Votely.')
        const invitation = location.state?.invitation
        const redirect =
          typeof invitation === 'string' &&
          /^[A-Za-z0-9_-]{43}$/.test(invitation)
            ? '/invite#' + invitation
            : dashboardFor(user)
        await navigate(redirect, { replace: true })
      } else if (registering) {
        const response = await registerAccount({
          name: fields.name.trim(),
          email: fields.email.trim(),
          password: fields.password,
          confirmPassword: fields.confirmPassword,
          acceptTerms: fields.acceptTerms,
        })
        setSuccess(response.message)
      } else if (resetMode) {
        await resetPassword(linkToken, fields.password, fields.confirmPassword)
        setSuccess('Password changed. Sign in with your new password.')
      } else {
        const response = await emailRequest(mode, fields.email.trim())
        setSuccess(response.message)
      }
      reset()
    } catch (failure) {
      const issue = problem(failure)
      setError(issue.detail ?? 'Please check your details and try again.')
      setUnverified(issue.code === 'EMAIL_NOT_VERIFIED')
      setInvalidLink(issue.code === 'INVALID_OR_EXPIRED_TOKEN')
    }
  }

  return (
    <AuthLayout title={info.title} description={info.description}>
      {success ? (
        <Confirmed message={success} />
      ) : missingToken ? (
        <p className="form-preview-note field-error" role="alert">
          This link is missing or invalid. Request a new reset link.
        </p>
      ) : (
        <form noValidate onSubmit={handleSubmit(submit)}>
          {Object.keys(errors).length > 0 && (
            <p className="field-error" role="alert">
              Check the highlighted fields.
            </p>
          )}
          {error && (
            <p className="form-preview-note field-error" role="alert">
              {error}
            </p>
          )}
          {unverified && (
            <Link to="/resend-verification" className="text-link">
              Request a verification link
            </Link>
          )}
          {invalidLink && (
            <Link to="/forgot-password" className="text-link">
              Request a new reset link
            </Link>
          )}
          {registering && (
            <div>
              <Input
                label="Full name"
                id="auth-name"
                placeholder="Enter your full name"
                autoComplete="name"
                maxLength={120}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? 'auth-name-error' : undefined}
                {...register('name', {
                  validate: (value) => !!value.trim() || 'Enter your name.',
                })}
              />
              {errors.name && (
                <p id="auth-name-error" className="field-error">
                  {errors.name.message}
                </p>
              )}
            </div>
          )}
          {!resetMode && (
            <div>
              <Input
                label="Email address"
                id="auth-email"
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@example.com"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'auth-email-error' : undefined}
                {...register('email', {
                  validate: (value) =>
                    emailRule.safeParse(value.trim()).success ||
                    'Enter a valid email address.',
                })}
              />
              {errors.email && (
                <p id="auth-email-error" className="field-error">
                  {errors.email.message}
                </p>
              )}
            </div>
          )}
          {needsPassword && (
            <PasswordField
              label={resetMode ? 'New password' : 'Password'}
              error={errors.password?.message}
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              placeholder={
                mode === 'login' ? undefined : 'Create a strong password'
              }
              {...register('password', {
                validate: (value) =>
                  mode === 'login'
                    ? !!value || 'Enter your password.'
                    : validateNewPassword(value),
              })}
            />
          )}
          {(registering || resetMode) && (
            <>
              <PasswordStrength value={password} />
              <PasswordField
                label="Confirm password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                error={errors.confirmPassword?.message}
                {...register('confirmPassword', {
                  validate: (value) =>
                    (!!value && value === getValues('password')) ||
                    'Passwords must match.',
                })}
              />
            </>
          )}
          {registering && (
            <div>
              <label className="terms-field">
                <input
                  type="checkbox"
                  aria-invalid={!!errors.acceptTerms}
                  aria-describedby={
                    errors.acceptTerms ? 'terms-error' : undefined
                  }
                  {...register('acceptTerms', {
                    required:
                      'Accept the terms and privacy policy to continue.',
                  })}
                />
                <span>
                  I agree to the{' '}
                  <Link
                    to="/terms"
                    target="_blank"
                    rel="noopener"
                    className="text-link"
                  >
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noopener"
                    className="text-link"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {errors.acceptTerms && (
                <p id="terms-error" className="field-error">
                  {errors.acceptTerms.message}
                </p>
              )}
            </div>
          )}
          {mode === 'login' && (
            <Link className="text-link" to="/forgot-password">
              Forgot your password?
            </Link>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? <Spinner label="Working…" /> : info.action}
          </Button>
        </form>
      )}
      <div className="auth-links">
        {mode === 'login' ? (
          <Link to="/register">Create an account</Link>
        ) : (
          <Link to="/login">Sign in</Link>
        )}
        {mode === 'register' && success && (
          <Link to="/resend-verification">
            Request another verification link
          </Link>
        )}
        {missingToken && (
          <Link to="/forgot-password">Request a reset link</Link>
        )}
      </div>
    </AuthLayout>
  )
}

export function Auth({ mode }: { mode: string }) {
  const safe: Mode = Object.hasOwn(labels, mode) ? (mode as Mode) : 'login'
  return <AuthForm key={safe} mode={safe} />
}

export function VerifyEmail() {
  const token = useEmailLinkToken()
  const [state, setState] = useState<'ready' | 'loading' | 'success' | 'error'>(
    tokenRule.test(token) ? 'ready' : 'error',
  )
  const [message, setMessage] = useState(
    'This verification link is missing or invalid.',
  )
  async function verify() {
    setState('loading')
    try {
      const response = await verifyEmail(token)
      setMessage(response.message)
      setState('success')
    } catch (error) {
      setMessage(
        problem(error).detail ?? 'Verification failed. Request another link.',
      )
      setState('error')
    }
  }
  return (
    <AuthLayout
      title="Verify your email"
      description="Confirm this email address to activate sign-in."
    >
      {state === 'success' ? (
        <Confirmed message={message} />
      ) : state === 'error' ? (
        <p className="form-preview-note field-error" role="alert">
          {message}
        </p>
      ) : (
        <div className="auth-links">
          <Button disabled={state === 'loading'} onClick={() => void verify()}>
            {state === 'loading' ? (
              <Spinner label="Verifying…" />
            ) : (
              'Verify email'
            )}
          </Button>
        </div>
      )}
      <div className="auth-links">
        <Link to={state === 'success' ? '/login' : '/resend-verification'}>
          {state === 'success' ? 'Go to sign in' : 'Request another link'}
        </Link>
      </div>
    </AuthLayout>
  )
}
