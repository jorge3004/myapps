import { useEffect, useState } from 'react'
import { Box } from 'lucide-react'
import { ThemeProvider, ThemeToggle, useTheme } from '@myapps/theme'

const messages = {
  en: {
    language: 'Language',
    switchToLight: 'Switch to light theme',
    switchToDark: 'Switch to dark theme',
    storageError: 'The theme preference could not be saved or read; it may reset when you return.',
    heading: 'JIR3D is under development',
    description: 'This is an early interface foundation. Accounts, printer access, and the demo are not available yet.',
  },
  es: {
    language: 'Idioma',
    switchToLight: 'Cambiar al tema claro',
    switchToDark: 'Cambiar al tema oscuro',
    storageError: 'No se pudo guardar o leer la preferencia de tema; podría restablecerse al volver.',
    heading: 'JIR3D está en desarrollo',
    description: 'Esta es una base inicial de la interfaz. Las cuentas, el acceso a impresoras y la demostración aún no están disponibles.',
  },
} as const

type Language = keyof typeof messages

function Foundation() {
  const [language, setLanguage] = useState<Language>('en')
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
      <main>
        <section className="notice">
          <h1>{copy.heading}</h1>
          <p>{copy.description}</p>
        </section>
      </main>
    </>
  )
}

export default function App() {
  return <ThemeProvider><Foundation /></ThemeProvider>
}
