import { expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('axios', () => ({
  default: { create: () => http },
  isAxiosError: () => false,
}))

it('restores once through refresh and clears memory after logout', async () => {
  const { restoreAccount, getAccountState, logout } = await import('./auth')
  http.get.mockResolvedValue({ data: { token: 'csrf-test' } })
  http.post.mockResolvedValueOnce({
    data: {
      accessToken: 'memory-only-test',
      user: { id: 'test', roles: ['VOTER'] },
    },
  })
  restoreAccount()
  restoreAccount()
  await vi.waitFor(() => expect(getAccountState().status).toBe('authenticated'))
  expect(http.post).toHaveBeenCalledTimes(1)
  expect(http.post.mock.calls[0][0]).toBe('/auth/refresh')
  http.post.mockResolvedValueOnce({ data: undefined })
  await logout()
  expect(getAccountState()).toMatchObject({ status: 'anonymous', user: null })
  expect(http.post.mock.calls[1][0]).toBe('/auth/logout')
})
