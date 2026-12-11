import { useSyncExternalStore } from 'react'
import { getAccountState, subscribeAccount } from '@/services/auth'

export function useAuth() {
  return useSyncExternalStore(subscribeAccount, getAccountState)
}
