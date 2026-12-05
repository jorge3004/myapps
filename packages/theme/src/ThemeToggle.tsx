import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTheme } from './themeContext'

const deviceThemeQuery = '(prefers-color-scheme: dark)'

function subscribeToDeviceTheme(onChange: () => void) {
  if (!window.matchMedia) return () => {}
  const query = window.matchMedia(deviceThemeQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function deviceIsDark() {
  return window.matchMedia?.(deviceThemeQuery).matches ?? false
}

export function ThemeToggle({ className, switchToLight, switchToDark }: {
  className: string
  switchToLight: string
  switchToDark: string
}) {
  const { theme, setTheme } = useTheme()
  const deviceDark = useSyncExternalStore(subscribeToDeviceTheme, deviceIsDark, () => false)
  const isDark = theme === 'system' ? deviceDark : theme === 'dark'
  const switchLabel = isDark ? switchToLight : switchToDark
  return (
    <button type="button" className={className} aria-label={switchLabel} title={switchLabel} onClick={() => setTheme(isDark ? 'light' : 'dark')}>
      {isDark ? <Moon aria-hidden="true" size={20} /> : <Sun aria-hidden="true" size={20} />}
    </button>
  )
}
