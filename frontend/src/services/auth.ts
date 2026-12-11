import axios, { isAxiosError } from 'axios'
import type { AxiosRequestConfig } from 'axios'

export type Role = 'VOTER' | 'CREATOR' | 'ADMIN'
export type ThemePreference = 'SYSTEM' | 'LIGHT' | 'DARK'
export type User = {
  id: string
  name: string
  email: string
  emailVerified: boolean
  roles: Role[]
  theme: ThemePreference
  createdAt: string
}
export type Session = {
  id: string
  lastRefreshedAt: string
  expiresAt: string
  current: boolean
}
type Access = { accessToken: string; user: User }
type Message = { message: string }
type AccountState = {
  status: 'loading' | 'anonymous' | 'authenticated'
  user: User | null
  expired: boolean
}
type Problem = { title?: string; detail?: string; code?: string }

const http = axios.create({
  baseURL: '/api/v1',
  timeout: 10000,
  withCredentials: true,
})
let accessToken: string | null = null
let state: AccountState = { status: 'loading', user: null, expired: false }
let restoreStarted = false
let refreshing: Promise<Access | null> | null = null
let authChanges = Promise.resolve()
const listeners = new Set<() => void>()

export function resultSubscriptionToken() {
  return accessToken
}

export function getAccountState() {
  return state
}

export function subscribeAccount(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(next: AccountState) {
  state = next
  listeners.forEach((listener) => listener())
}

function accept(access: Access) {
  accessToken = access.accessToken
  publish({ status: 'authenticated', user: access.user, expired: false })
}

function clear(expired = false) {
  accessToken = null
  publish({ status: 'anonymous', user: null, expired })
}

export function problem(error: unknown): Problem {
  if (isAxiosError<Problem>(error)) {
    const data = error.response?.data
    if (data?.detail || data?.code) return data
    if (error.response?.status === 429)
      return { detail: 'Too many requests. Try again later.' }
  }
  return { detail: 'Votely could not complete the request. Please try again.' }
}

function exclusive<T>(operation: () => Promise<T>): Promise<T> {
  const call = authChanges.then(async (): Promise<T> => {
    if (navigator.locks)
      return await navigator.locks.request('votely-session-cookie', operation)
    return await operation()
  })
  authChanges = call.then(
    () => undefined,
    () => undefined,
  )
  return call
}

async function submit<T>(path: string, payload?: object) {
  const csrf = await http.get<{ token: string }>('/auth/csrf')
  const response = await http.post<T>('/auth/' + path, payload, {
    headers: { 'X-CSRF-TOKEN': csrf.data.token },
  })
  return response.data
}

function refresh() {
  if (!refreshing) {
    refreshing = exclusive(async () => {
      try {
        const access = await submit<Access>('refresh')
        accept(access)
        return access
      } catch (error) {
        if (
          isAxiosError(error) &&
          [401, 403].includes(error.response?.status ?? 0)
        ) {
          clear(state.status === 'authenticated')
          return null
        }
        if (state.status === 'loading') clear()
        throw error
      }
    }).finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

export function restoreAccount() {
  if (restoreStarted) return
  restoreStarted = true
  void refresh().catch(() => undefined)
}

export function clearExpiredNotice() {
  if (state.expired) publish({ ...state, expired: false })
}

export function dashboardFor(user: User) {
  if (user.roles.includes('ADMIN')) return '/dashboard/admin'
  return user.roles.includes('CREATOR')
    ? '/dashboard/creator'
    : '/dashboard/user'
}

export function login(email: string, password: string) {
  return exclusive(async () => {
    const access = await submit<Access>('login', { email, password })
    accept(access)
    return access.user
  })
}

export function logout() {
  return exclusive(async () => {
    await submit<void>('logout')
    clear()
  })
}

export function register(body: {
  name: string
  email: string
  password: string
  confirmPassword: string
  acceptTerms: boolean
}) {
  return exclusive(() => submit<Message>('register', body))
}

export function emailRequest(
  action: 'forgot-password' | 'resend-verification',
  email: string,
) {
  return exclusive(() => submit<Message>(action, { email }))
}

export function verifyEmail(token: string) {
  return exclusive(() => submit<Message>('verify-email', { token }))
}

export function resetPassword(
  token: string,
  password: string,
  confirmPassword: string,
) {
  return exclusive(() =>
    submit<void>('reset-password', { token, password, confirmPassword }),
  )
}

export async function authorized<T>(request: AxiosRequestConfig) {
  const originalToken = accessToken
  const originalUser = state.user?.id
  function send(token: string | null) {
    return http.request<T>({
      ...request,
      headers: { ...request.headers, Authorization: 'Bearer ' + token },
    })
  }
  if (!originalToken) throw new Error('Session required')
  try {
    return (await send(originalToken)).data
  } catch (error) {
    if (!isAxiosError(error) || error.response?.status !== 401) throw error
    if (state.user?.id === originalUser && accessToken === originalToken)
      await refresh()
    if (state.user?.id !== originalUser || !accessToken) throw error
    return (await send(accessToken)).data
  }
}

export function getProfile() {
  return authorized<User>({ url: '/users/me' })
}

export async function saveProfile(name: string, theme: ThemePreference) {
  const user = await authorized<User>({
    method: 'PATCH',
    url: '/users/me',
    data: { name, theme },
  })
  if (state.user?.id === user.id) publish({ ...state, user })
  return user
}

export function getSessions() {
  return authorized<Session[]>({ url: '/users/me/sessions' })
}

export function signOutOthers() {
  return authorized<void>({
    method: 'POST',
    url: '/users/me/sessions/sign-out-others',
  })
}

export async function changePassword(
  currentPassword: string,
  password: string,
  confirmPassword: string,
) {
  const userId = state.user?.id
  await authorized<void>({
    method: 'POST',
    url: '/users/me/change-password',
    data: { currentPassword, password, confirmPassword },
  })
  if (state.user?.id === userId) clear()
}
