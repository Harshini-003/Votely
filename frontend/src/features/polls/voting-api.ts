import { authorized } from '@/services/auth'

export type Receipt = {
  id: string
  pollId: string
  question: string
  submittedAt: string
}
export type VoteStatus = {
  state:
    | 'READY'
    | 'ALREADY_VOTED'
    | 'NOT_OPEN'
    | 'CLOSED'
    | 'INELIGIBLE'
    | 'VERIFICATION_REQUIRED'
  receipt: Receipt | null
  anonymous: boolean
  minSelections: number
  maxSelections: number
  canViewResults: boolean
}
export type Results = {
  ballots: number
  eligible: number | null
  averageRating: number | null
  participation: { day: string; ballots: number }[]
  options: { optionId: string; label: string; votes: number }[]
}
export type History = {
  items: {
    receipt: Receipt
    categoryId: string
    status: string
    canViewResults: boolean
  }[]
  total: number
  page: number
  participated: number
  active: number
  closed: number
}
export const getVoteStatus = (id: string) =>
  authorized<VoteStatus>({ url: '/polls/' + id + '/voting-status' })
export const submitVote = (id: string, key: string, optionIds: string[]) =>
  authorized<Receipt>({
    url: '/polls/' + id + '/votes',
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    data: { optionIds },
  })
export const history = (params: object) =>
  authorized<History>({ url: '/users/me/voting-history', params })
export const getReceipt = (id: string) =>
  authorized<Receipt>({ url: '/users/me/vote-receipts/' + id })
export const getResults = (
  id: string,
  params?: { from?: string; to?: string },
) => authorized<Results>({ url: '/polls/' + id + '/results', params })
export const releaseResults = (id: string) =>
  authorized<void>({ url: '/polls/' + id + '/publish-results', method: 'POST' })
