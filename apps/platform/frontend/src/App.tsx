import { useState } from 'react'
import { SignInPage } from './features/auth/SignInPage'
import type { Language } from './features/auth/messages'
import { LocalTestBanner, LocalTesterInbox } from './features/registration/LocalTesterInbox'
import { RegistrationPage } from './features/registration/RegistrationPage'

function App() {
  const [registering, setRegistering] = useState(false)
  const [language, setLanguage] = useState<Language>('en')
  const localRegistration = import.meta.env.DEV && import.meta.env.VITE_LOCAL_REGISTRATION === 'enabled'

  if (localRegistration && registering) return (
    <>
      <LocalTestBanner language={language} />
      <RegistrationPage onBack={() => setRegistering(false)} language={language} onLanguageChange={setLanguage} />
      <LocalTesterInbox language={language} />
    </>
  )
  return (
    <SignInPage
      language={language}
      onLanguageChange={setLanguage}
      onStartRegistration={localRegistration ? () => setRegistering(true) : undefined}
    />
  )
}

export default App
