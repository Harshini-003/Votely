import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { useAuth } from '@/hooks/use-auth'
import { VotingHistory } from '@/pages/voting-history'
import { Choices } from './poll-view'
import { VotingPanel } from './voting-panel'
import { getVoteStatus, history, submitVote } from './voting-api'
import type { Detail } from './poll-api'
import type { Receipt } from './voting-api'

vi.mock('@/hooks/use-auth')
vi.mock('./poll-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./poll-api')>()),
  getCategories: vi
    .fn()
    .mockResolvedValue([{ id: 'general', name: 'General' }]),
}))
vi.mock('./voting-api', () => ({
  getVoteStatus: vi.fn(),
  submitVote: vi.fn(),
  getResults: vi.fn(),
  releaseResults: vi.fn(),
  history: vi.fn(),
}))

const receipt: Receipt = {
  id: 'receipt-1',
  pollId: 'p',
  question: 'Your choice?',
  submittedAt: '2026-12-02T00:00:00Z',
}
const detail: Detail = {
  poll: {
    id: 'p',
    question: receipt.question,
    description: '',
    categoryId: 'general',
    type: 'MULTIPLE',
    status: 'ACTIVE',
    visibility: 'PUBLIC',
    creator: 'Creator',
    revision: 0,
    createdAt: receipt.submittedAt,
    opensAt: receipt.submittedAt,
    closesAt: null,
  },
  options: [
    { id: 'a', label: 'Choice A' },
    { id: 'b', label: 'Choice B' },
    { id: 'c', label: 'Choice C' },
  ],
  resultVisibility: 'AFTER_CLOSE',
  maxSelections: 2,
  minSelections: 2,
  anonymous: true,
  eligibleEmails: [],
  owner: false,
}
const ready = {
  state: 'READY',
  receipt: null,
  anonymous: true,
  minSelections: 2,
  maxSelections: 2,
  canViewResults: false,
} as const
function open() {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={cache}>
      <MemoryRouter>
        <VotingPanel detail={detail} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useAuth).mockReturnValue({
    status: 'authenticated',
    expired: false,
    user: {
      id: 'person',
      name: 'Voter',
      email: 'sample@example.test',
      roles: ['VOTER'],
      emailVerified: true,
      theme: 'SYSTEM',
      createdAt: receipt.submittedAt,
    },
  })
  vi.mocked(getVoteStatus).mockResolvedValue(ready)
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
    }
  }
})
it('limits selections and waits for a committed response before showing a receipt', async () => {
  let resolve!: (value: Receipt) => void
  vi.mocked(submitVote).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    }),
  )
  open()
  const submit = await screen.findByRole('button', { name: 'Submit vote' })
  expect(submit).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Choice A' }))
  fireEvent.click(screen.getByRole('button', { name: 'Choice B' }))
  fireEvent.click(screen.getByRole('button', { name: 'Choice C' }))
  expect(screen.getByRole('button', { name: 'Choice C' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  fireEvent.click(submit)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm vote' }))
  expect(screen.getByRole('button', { name: 'Submitting…' })).toBeDisabled()
  expect(
    screen.queryByText('Your voice has been heard!'),
  ).not.toBeInTheDocument()
  expect(submitVote).toHaveBeenCalledWith('p', expect.any(String), ['a', 'b'])
  resolve(receipt)
  expect(
    await screen.findByRole('heading', { name: 'Your voice has been heard!' }),
  ).toBeInTheDocument()
  expect(screen.getByText('receipt-1')).toBeInTheDocument()
})
it('renders server-confirmed participation and hides the ballot and results', async () => {
  vi.mocked(getVoteStatus).mockResolvedValueOnce({
    ...ready,
    state: 'ALREADY_VOTED',
    receipt,
  })
  open()
  expect(
    await screen.findByRole('heading', { name: 'You’ve already voted' }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Submit vote' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'View results' }),
  ).not.toBeInTheDocument()
})
it('preserves selections and retry key on a recoverable failure', async () => {
  vi.mocked(submitVote)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(receipt)
  open()
  const submit = await screen.findByRole('button', { name: 'Submit vote' })
  fireEvent.click(screen.getByRole('button', { name: 'Choice A' }))
  fireEvent.click(screen.getByRole('button', { name: 'Choice B' }))
  fireEvent.click(submit)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm vote' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Choice A' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Submit vote' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm vote' }))
  expect(await screen.findByText('receipt-1')).toBeInTheDocument()
  expect(vi.mocked(submitVote).mock.calls[0][1]).toBe(
    vi.mocked(submitVote).mock.calls[1][1],
  )
})

it('exposes star ratings as named selection controls', () => {
  render(<Choices type="STAR" options={[]} />)
  const four = screen.getByRole('button', { name: '4 stars' })
  four.focus()
  expect(four).toHaveFocus()
  fireEvent.click(four)
  expect(four).toHaveAttribute('aria-pressed', 'true')
})

it('shows personal history and withholds unavailable result links', async () => {
  vi.mocked(history).mockResolvedValueOnce({
    items: [
      {
        receipt,
        categoryId: 'general',
        status: 'ACTIVE',
        canViewResults: false,
      },
    ],
    total: 1,
    page: 0,
    participated: 1,
    active: 1,
    closed: 0,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <VotingHistory />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(
    await screen.findByRole('link', { name: 'receipt-1' }),
  ).toHaveAttribute('href', '/vote-receipts/receipt-1')
  expect(
    screen.queryByRole('link', { name: 'View results' }),
  ).not.toBeInTheDocument()
})
