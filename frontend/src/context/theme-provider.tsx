import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { ThemePreference } from '@/services/auth'
import { ThemeContext } from './theme-context'
import type { Theme } from './theme-context'

const preferenceKey = 'votely-theme'
const systemQuery = '(prefers-color-scheme: dark)'

function readPreference(): Theme | null {
  try {
    const value = localStorage.getItem(preferenceKey)
    return value === 'dark' || value === 'light' ? value : null
  } catch {
    return null
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState(readPreference)
  const [systemTheme, setSystemTheme] = useState<Theme>(() =>
    matchMedia(systemQuery).matches ? 'dark' : 'light',
  )
  const theme = preference ?? systemTheme
  useEffect(() => {
    const media = matchMedia(systemQuery)
    const handleChange = (event: MediaQueryListEvent) =>
      setSystemTheme(event.matches ? 'dark' : 'light')
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const applyPreference = useCallback((value: ThemePreference) => {
    const selected =
      value === 'SYSTEM' ? null : value === 'LIGHT' ? 'light' : 'dark'
    setPreference(selected)
    try {
      if (selected) localStorage.setItem(preferenceKey, selected)
      else localStorage.removeItem(preferenceKey)
    } catch {
      /* The current selection still applies. */
    }
  }, [])
  const toggle = () => applyPreference(theme === 'light' ? 'DARK' : 'LIGHT')
  return (
    <ThemeContext.Provider value={{ theme, toggle, applyPreference }}>
      {children}
    </ThemeContext.Provider>
  )
}
