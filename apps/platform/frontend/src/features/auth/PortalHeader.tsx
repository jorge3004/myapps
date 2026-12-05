import { Moon, Network, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { messages, type Language } from './messages'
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

interface PortalHeaderProps {
  language: Language
  onLanguageChange: (language: Language) => void
}

export function PortalHeader({ language, onLanguageChange }: PortalHeaderProps) {
  const copy = messages[language]
  const { theme, setTheme, storageError } = useTheme()
  const deviceDark = useSyncExternalStore(subscribeToDeviceTheme, deviceIsDark, () => false)
  const isDark = theme === 'system' ? deviceDark : theme === 'dark'
  const switchLabel = isDark ? copy.switchToLight : copy.switchToDark
  return (
    <header className="portal-header">
      <div className="portal-header__content">
        <div className="brand">
          <span className="brand__icon"><Network aria-hidden="true" size={22} /></span>
          <span className="brand__text">
            <span className="brand__name">Rivera Ideas</span>
            <span className="brand__tag">{copy.brandTag}</span>
          </span>
        </div>
        <div className="portal-header__controls">
          <div className="language-switch" role="group" aria-label={copy.language}>
            <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => onLanguageChange('en')}>EN</button>
            <button type="button" lang="es" aria-label="Español" aria-pressed={language === 'es'} onClick={() => onLanguageChange('es')}>ES</button>
          </div>
          <button type="button" className="theme-switch" aria-label={switchLabel} title={switchLabel} onClick={() => setTheme(isDark ? 'light' : 'dark')}>
            {isDark ? <Moon aria-hidden="true" size={20} /> : <Sun aria-hidden="true" size={20} />}
          </button>
        </div>
      </div>
      {storageError && <p className="theme-storage-error" role="status">{copy.themeStorageError}</p>}
    </header>
  )
}
