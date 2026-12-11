import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, it } from 'vitest'
import { ElectionWizard } from './election-wizard'

it('validates the election name and advances through position setup', () => {
  const router = createMemoryRouter(
    [{ path: '/elections/new', element: <ElectionWizard /> }],
    { initialEntries: ['/elections/new'] },
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Enter an election title.',
  )
  fireEvent.change(screen.getByLabelText('Election title'), {
    target: { value: 'Student Council' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.change(screen.getByLabelText('Organization'), {
    target: { value: 'Sample College' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  fireEvent.change(screen.getByLabelText('Name'), {
    target: { value: 'President' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Add position' }))
  fireEvent.change(screen.getAllByLabelText('Name')[1], {
    target: { value: 'Secretary' },
  })
  fireEvent.click(screen.getAllByRole('button', { name: 'Move up' })[1])
  expect(screen.getAllByLabelText('Name')[0]).toHaveValue('Secretary')
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(
    screen.getByRole('heading', { name: 'Nominations' }),
  ).toBeInTheDocument()
})
