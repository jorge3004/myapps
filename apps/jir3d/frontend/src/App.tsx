import { lazy, Suspense, useEffect, useState } from 'react'
import { Box } from 'lucide-react'
import { ThemeProvider, ThemeToggle, useTheme } from '@myapps/theme'
import { AccessScreen, type AccessState, type Language } from './AccessScreen'

const LocalAccessPanel = import.meta.env.DEV && import.meta.env.VITE_LOCAL_JIR3D_ACCESS === 'enabled'
  ? lazy(() => import('./local/LocalAccessPanel')) : null

const messages = {
  en: {
    language: 'Language',
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
    storageError: 'The theme preference could not be saved or read; it may reset when you return.',
  },
  es: {
    language: 'Idioma',
    switchToLight: 'Cambiar al tema claro',
    switchToDark: 'Cambiar al tema oscuro',
    storageError: 'No se pudo guardar o leer la preferencia de tema; podría restablecerse al volver.',
  },
} as const

function Foundation() {
  const [language, setLanguage] = useState<Language>('en')
  const [access, setAccess] = useState<AccessState>('pending')
  const copy = messages[language]
  const { storageError } = useTheme()

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <>
      <header className="header">
        <div className="header__content">
          <div className="brand">
            <span className="brand__icon"><Box aria-hidden="true" size={22} /></span>
            <span><strong>JIR3D</strong><small>by Rivera Ideas</small></span>
          </div>
          <div className="controls">
            <div className="language-switch" role="group" aria-label={copy.language}>
              <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
              <button type="button" lang="es" aria-label="Español" aria-pressed={language === 'es'} onClick={() => setLanguage('es')}>ES</button>
            </div>
            <ThemeToggle className="theme-switch" switchToLight={copy.switchToLight} switchToDark={copy.switchToDark} />
          </div>
        </div>
        {storageError && <p className="storage-error" role="status">{copy.storageError}</p>}
      </header>
      {LocalAccessPanel && <div className="local-banner">{language === 'en'
        ? 'LOCAL SIMULATION ONLY — no real accounts, sign-in, or printers.'
        : 'SOLO SIMULACIÓN LOCAL — sin cuentas, inicio de sesión ni impresoras reales.'}</div>}
      <main><AccessScreen state={access} language={language} /></main>
      {LocalAccessPanel && <Suspense fallback={null}><LocalAccessPanel language={language} onAccessChange={setAccess} /></Suspense>}
    </>
  )
}

export default function App() {
  return <ThemeProvider><Foundation /></ThemeProvider>
}
