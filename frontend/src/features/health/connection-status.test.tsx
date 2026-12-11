import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { getHealth } from '@/services/api'
import { ConnectionStatus } from './connection-status'

vi.mock('@/services/api', () => ({ getHealth: vi.fn() }))

it('shows an unavailable backend and rechecks on request', async () => {
  vi.mocked(getHealth)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 'UP' })
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <ConnectionStatus />
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Backend unavailable')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
  expect(await screen.findByText('Backend connected')).toBeInTheDocument()
})
