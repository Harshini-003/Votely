import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, it, vi } from 'vitest'
import { PollWizard } from './poll-wizard'

vi.mock('@/features/polls/poll-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/polls/poll-api')>()),
  getCategories: vi
    .fn()
    .mockResolvedValue([{ id: 'general', name: 'General' }]),
}))

it('validates question and options and supports keyboard-button reordering', async () => {
  const router = createMemoryRouter(
    [{ path: '/polls/new', element: <PollWizard /> }],
    {
      initialEntries: ['/polls/new'],
    },
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter the poll question.',
  )
  fireEvent.change(screen.getByLabelText('Question'), {
    target: { value: 'Where should we meet?' },
  })
  fireEvent.change(screen.getByLabelText('Option 1'), {
    target: { value: 'Library' },
  })
  fireEvent.change(screen.getByLabelText('Option 2'), {
    target: { value: 'Park' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Move option 2 up' }))
  expect(screen.getByLabelText('Option 1')).toHaveValue('Park')
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(
    screen.getByRole('heading', { name: 'Configure participation' }),
  ).toBeInTheDocument()
  expect(
    await screen.findByRole('button', { name: 'Park' }),
  ).toBeInTheDocument()
})
