import { createContext } from 'react'
import type { ThemePreference } from '@/services/auth'

export type Theme = 'light' | 'dark'
export const ThemeContext = createContext<{
  theme: Theme
  toggle: () => void
  applyPreference: (preference: ThemePreference) => void
} | null>(null)
