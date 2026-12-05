import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { ThemeContext, type Theme, type ThemeState } from './themeContext'

const STORAGE_KEY = 'rivera-theme'

function isTheme(value: string | null): value is Theme {
  return value === 'system' || value === 'light' || value === 'dark'
}

function readTheme(): ThemeState {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === null) return { theme: 'system', storageError: false }
    if (isTheme(stored)) return { theme: stored, storageError: false }
    return { theme: 'system', storageError: true }
  } catch {
    return { theme: 'system', storageError: true }
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(readTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = state.theme
  }, [state.theme])

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      try {
        if (event.storageArea !== window.localStorage) return
      } catch {
        setState((current) => ({ ...current, storageError: true }))
        return
      }
      if (event.key !== STORAGE_KEY && event.key !== null) return
      if (event.newValue === null) setState({ theme: 'system', storageError: false })
      else if (isTheme(event.newValue)) setState({ theme: event.newValue, storageError: false })
      else setState({ theme: 'system', storageError: true })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function setTheme(theme: Theme) {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme)
      setState({ theme, storageError: false })
    } catch {
      setState({ theme, storageError: true })
    }
  }

  return <ThemeContext.Provider value={{ ...state, setTheme }}>{children}</ThemeContext.Provider>
}
