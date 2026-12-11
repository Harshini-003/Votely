import axios from 'axios'
import { z } from 'zod'

const api = axios.create({ baseURL: '/api/v1', timeout: 5000 })
const healthResponse = z.object({ status: z.literal('UP') })

export async function getHealth(signal: AbortSignal) {
  const { data } = await api.get<unknown>('/health', { signal })
  return healthResponse.parse(data)
}
