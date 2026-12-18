import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Box, Settings2 } from 'lucide-react'
import { ThemeProvider, ThemeToggle, useTheme } from '@myapps/theme'
import { AccessScreen, type Language } from './AccessScreen'

const LocalWalkthrough = import.meta.env.DEV && import.meta.env.VITE_LOCAL_JIR3D_ACCESS === 'enabled'
  ? lazy(() => import('./local/LocalWalkthrough')) : null

const messages = {
  en: {
    language: 'Language',
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
    storageError: 'The theme preference could not be saved or read; it may reset when you return.',
    settings: 'Language and theme',
    theme: 'Theme',
  },
  es: {
    language: 'Idioma',
    switchToLight: 'Cambiar al tema claro',
    switchToDark: 'Cambiar al tema oscuro',
    storageError: 'No se pudo guardar o leer la preferencia de tema; podría restablecerse al volver.',
    settings: 'Idioma y tema',
    theme: 'Tema',
  },
} as const

function Foundation() {
  const [language, setLanguage] = useState<Language>('en')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const copy = messages[language]
  const { storageError } = useTheme()

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  function renderHeader(brand?: { name: string; subtitle: string }, navigation?: (preferences: ReactNode) => ReactNode, search?: ReactNode) {
    const preferences = <div className="preferences">
      <div className="preferences__row">
        <span className="preferences__label">{copy.language}</span>
        <div className="language-switch" role="group" aria-label={copy.language}>
          <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
          <button type="button" lang="es" aria-label="Español" aria-pressed={language === 'es'} onClick={() => setLanguage('es')}>ES</button>
        </div>
      </div>
      <div className="preferences__row">
        <span className="preferences__label">{copy.theme}</span>
        <ThemeToggle className="theme-switch" switchToLight={copy.switchToLight} switchToDark={copy.switchToDark} />
      </div>
    </div>
    return (
      <>
      <header className={`header${navigation ? ' header--navigation' : ''}`}>
        <div className="header__content">
          {navigation?.(preferences)}
          <div className="brand">
            <span className="brand__icon"><Box aria-hidden="true" size={22} /></span>
            <span>
              <strong>{brand?.name ?? 'JIR3D'}</strong>
              <small>{brand?.subtitle ?? 'by Rivera Ideas'}</small>
            </span>
          </div>
          {search}
          {!navigation && <div className="controls">
            <div className="header__settings" onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSettingsOpen(false)
            }} onKeyDown={(event) => {
              if (event.key === 'Escape' && settingsOpen) {
                event.preventDefault()
                setSettingsOpen(false)
                settingsButton.current?.focus()
              }
            }}>
              <button ref={settingsButton} type="button" className="header__settings-toggle" aria-label={copy.settings}
                title={copy.settings} aria-expanded={settingsOpen} aria-controls="header-settings"
                onClick={() => setSettingsOpen(!settingsOpen)}><Settings2 size={21} aria-hidden="true" /></button>
              <div id="header-settings" className={`header__settings-panel${settingsOpen ? ' header__settings-panel--open' : ''}`}>
                {preferences}
              </div>
            </div>
          </div>}
        </div>
        {storageError && <p className="storage-error" role="status">{copy.storageError}</p>}
      </header>
      {LocalWalkthrough && <div className="local-banner">{language === 'en'
        ? 'LOCAL SIMULATION ONLY — no real accounts, sign-in, or printers.'
        : 'SOLO SIMULACIÓN LOCAL — sin cuentas, inicio de sesión ni impresoras reales.'}</div>}
      </>
    )
  }

  return LocalWalkthrough
    ? <Suspense fallback={<>{renderHeader({ name: 'Rivera Ideas', subtitle: language === 'en' ? 'Account portal' : 'Portal de cuenta' })}<main aria-busy="true" /></>}>
        <LocalWalkthrough language={language} renderHeader={renderHeader} />
      </Suspense>
    : <>{renderHeader()}<main><AccessScreen state="pending" language={language} /></main></>
}

export default function App() {
  return <ThemeProvider><Foundation /></ThemeProvider>
}
