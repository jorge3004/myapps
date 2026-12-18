import { useState } from 'react'
import { SignInPage } from './features/auth/SignInPage'
import { ThemeProvider } from '@myapps/theme'
import type { Language } from './features/auth/messages'
import { LocalTestBanner, LocalTesterInbox } from './features/registration/LocalTesterInbox'
import { RegistrationPage } from './features/registration/RegistrationPage'
import { RecoveryPage } from './features/registration/RecoveryPage'
import { VerificationPage } from './features/registration/VerificationPage'
import { OwnerSetupPage } from './features/auth/OwnerSetupPage'

const localRegistration = import.meta.env.DEV && import.meta.env.VITE_LOCAL_REGISTRATION === 'enabled'
const localOwnerSetup = import.meta.env.DEV && import.meta.env.VITE_OWNER_SETUP === 'enabled'

function captureLocalLink(): { kind: 'verification' | 'setup'; token: string | null; language: Language } | null {
  if (!localRegistration) return null
  const kind = window.location.pathname === '/verify-email' ? 'verification'
    : window.location.pathname === '/setup-restart' ? 'setup' : null
  if (!kind) return null
  const token = window.location.hash.slice(1)
  const language = new URLSearchParams(window.location.search).get('lang') === 'es' ? 'es' : 'en'
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  return { kind, token: /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null, language }
}

const initialLink = captureLocalLink()

function AppContent() {
  const [page, setPage] = useState<'signIn' | 'registration' | 'recovery' | 'link' | 'owner'>(
    localOwnerSetup && window.location.pathname === '/administrator-setup' ? 'owner' : initialLink ? 'link' : 'signIn',
  )
  const [language, setLanguage] = useState<Language>(initialLink?.language ?? 'en')
  function navigate(next: 'signIn' | 'registration' | 'recovery') {
    if (window.location.pathname !== '/') window.history.replaceState(null, '', '/')
    setPage(next)
  }

  if (localOwnerSetup && page === 'owner') {
    return <OwnerSetupPage language={language} onLanguageChange={setLanguage} onBack={() => navigate('signIn')} />
  }
  if (localRegistration && page !== 'signIn') return (
    <>
      <LocalTestBanner language={language} />
      {page === 'registration' && <RegistrationPage onBack={() => navigate('signIn')} onRestart={() => navigate('recovery')} language={language} onLanguageChange={setLanguage} />}
      {page === 'recovery' && <RecoveryPage onBack={() => navigate('signIn')} language={language} onLanguageChange={setLanguage} />}
      {page === 'link' && initialLink && <VerificationPage kind={initialLink.kind} token={initialLink.token}
        language={language} onLanguageChange={setLanguage} onBack={() => navigate('signIn')}
        onRegistration={() => navigate('registration')} onRestart={() => navigate('recovery')} />}
      <LocalTesterInbox language={language} />
    </>
  )
  return (
    <SignInPage
      language={language}
      onLanguageChange={setLanguage}
      onStartRegistration={localRegistration ? () => navigate('registration') : undefined}
    />
  )
}

function App() {
  return <ThemeProvider><AppContent /></ThemeProvider>
}

export default App
