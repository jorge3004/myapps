import { Network } from 'lucide-react'
import { ThemeToggle, useTheme } from '@myapps/theme'
import { messages, type Language } from './messages'

interface PortalHeaderProps {
  language: Language
  onLanguageChange: (language: Language) => void
}

export function PortalHeader({ language, onLanguageChange }: PortalHeaderProps) {
  const copy = messages[language]
  const { storageError } = useTheme()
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
          <ThemeToggle className="theme-switch" switchToLight={copy.switchToLight} switchToDark={copy.switchToDark} />
        </div>
      </div>
      {storageError && <p className="theme-storage-error" role="status">{copy.themeStorageError}</p>}
    </header>
  )
}
