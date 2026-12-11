import axios from 'axios'
import { authorized, getAccountState } from '@/services/auth'

export type PollType = 'SINGLE' | 'MULTIPLE' | 'IMAGE' | 'STAR' | 'YES_NO'
export type Status = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED'
export type Visibility = 'PUBLIC' | 'PRIVATE'
export type VisibilityRule =
  'AFTER_VOTING' | 'AFTER_CLOSE' | 'MANUAL' | 'CREATOR_ONLY'
export type Choice = { id?: string; label: string; imageKey?: string | null }
export type Draft = {
  question: string
  description: string
  categoryId: string
  type: PollType
  visibility: Visibility
  resultVisibility: VisibilityRule
  anonymous?: boolean
  minSelections?: number
  maxSelections: number
  opensAt: string | null
  closesAt: string | null
  options: Choice[]
  eligibleEmails: string[]
  revision?: number
}
export type Poll = Pick<
  Draft,
  | 'question'
  | 'description'
  | 'categoryId'
  | 'type'
  | 'visibility'
  | 'opensAt'
  | 'closesAt'
> & {
  id: string
  status: Status
  creator: string
  revision: number
  createdAt: string
}
export type Detail = {
  poll: Poll
  options: Choice[]
  resultVisibility: VisibilityRule
  anonymous?: boolean
  minSelections?: number
  maxSelections: number
  eligibleEmails: string[]
  owner: boolean
}
export type Category = { id: string; name: string }
export type Listing = {
  items: Poll[]
  total: number
  page: number
  pages: number
}

const publicApi = axios.create({ baseURL: '/api/v1', timeout: 10000 })
export const types: Record<PollType, string> = {
  SINGLE: 'Single choice',
  MULTIPLE: 'Multiple choice',
  IMAGE: 'Image choice',
  STAR: 'Star rating',
  YES_NO: 'Yes / No',
}
export const statuses: Status[] = [
  'DRAFT',
  'SCHEDULED',
  'ACTIVE',
  'CLOSED',
  'ARCHIVED',
]
export const getCategories = () =>
  publicApi.get<Category[]>('/categories').then((r) => r.data)
export function listPolls(mine: boolean, params: object) {
  return mine
    ? authorized<Listing>({ url: '/users/me/polls', params })
    : publicApi.get<Listing>('/polls', { params }).then((r) => r.data)
}
export function pollDetail(id: string) {
  const url = '/polls/' + id
  return getAccountState().user
    ? authorized<Detail>({ url })
    : publicApi.get<Detail>(url).then((r) => r.data)
}
export const savePoll = (draft: Draft, id?: string) =>
  authorized<Detail>({
    url: id ? '/polls/' + id : '/polls',
    method: id ? 'PATCH' : 'POST',
    data: draft,
  })
export const pollAction = (id: string, action: string) =>
  authorized<Detail | void>({
    url: '/polls/' + id + (action === 'delete' ? '' : '/' + action),
    method: action === 'delete' ? 'DELETE' : 'POST',
  })
export function uploadImage(id: string, file: File) {
  const data = new FormData()
  data.append('file', file)
  return authorized<{ imageKey: string }>({
    url: '/polls/' + id + '/images',
    method: 'POST',
    data,
  })
}
export async function readImage(id: string, key: string, signal: AbortSignal) {
  const url = '/polls/' + id + '/images/' + key
  const data = getAccountState().user
    ? await authorized<Blob>({ url, responseType: 'blob', signal })
    : (await publicApi.get<Blob>(url, { responseType: 'blob', signal })).data
  return data
}
