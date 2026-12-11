import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'
import { useAuth } from '@/hooks/use-auth'
import { RequireAccount } from './account-session'

vi.mock('@/hooks/use-auth')
function openAdmin() {
  render(
    <MemoryRouter initialEntries={['/dashboard/admin']}>
      <Routes>
        <Route element={<RequireAccount dashboard />}>
          <Route path="/dashboard/:role" element={<h1>Admin dashboard</h1>} />
        </Route>
        <Route path="/unauthorized" element={<h1>Access restricted</h1>} />
        <Route path="/login" element={<h1>Sign in</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

it('blocks anonymous visitors', async () => {
  vi.mocked(useAuth).mockReturnValue({
    status: 'anonymous',
    user: null,
    expired: false,
  })
  openAdmin()
  expect(
    await screen.findByRole('heading', { name: 'Sign in' }),
  ).toBeInTheDocument()
})

it('blocks voters from the admin route', async () => {
  vi.mocked(useAuth).mockReturnValue({
    status: 'authenticated',
    expired: false,
    user: {
      id: 'test',
      name: 'Voter',
      email: 'sample@example.test',
      emailVerified: true,
      roles: ['VOTER'],
      theme: 'SYSTEM',
      createdAt: '2026-12-01T00:00:00Z',
    },
  })
  openAdmin()
  expect(
    await screen.findByRole('heading', { name: 'Access restricted' }),
  ).toBeInTheDocument()
})
