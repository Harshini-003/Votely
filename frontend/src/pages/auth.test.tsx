import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'
import { login, type User } from '@/services/auth'
import { Auth } from './auth'

vi.mock('@/services/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/auth')>()),
  login: vi.fn(),
}))

function fillLogin() {
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'sample@example.test' },
  })
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), {
    target: { value: 'sample-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
}

it('validates inputs and displays a rejected login', async () => {
  vi.mocked(login).mockRejectedValueOnce(new Error('Rejected'))
  render(
    <MemoryRouter>
      <Auth mode="login" />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
  expect(
    await screen.findByText('Enter a valid email address.'),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
  expect(screen.getByLabelText('Password', { exact: true })).toHaveAttribute(
    'type',
    'text',
  )
  fillLogin()
  expect(
    await screen.findByText(
      'Votely could not complete the request. Please try again.',
    ),
  ).toBeInTheDocument()
})

it('uses the authenticated role to choose a dashboard', async () => {
  const user: User = {
    id: 'test',
    name: 'Sample',
    email: 'sample@example.test',
    emailVerified: true,
    roles: ['VOTER', 'CREATOR'],
    theme: 'SYSTEM',
    createdAt: '2026-12-01T00:00:00Z',
  }
  vi.mocked(login).mockResolvedValueOnce(user)
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/dashboard/creator" element={<h1>Creator dashboard</h1>} />
      </Routes>
    </MemoryRouter>,
  )
  fillLogin()
  expect(
    await screen.findByRole('heading', { name: 'Creator dashboard' }),
  ).toBeInTheDocument()
})
