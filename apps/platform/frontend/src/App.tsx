import { useState } from 'react'
import { SignInPage } from './features/auth/SignInPage'
import { RegistrationPage } from './features/registration/RegistrationPage'

function App() {
  const [registering, setRegistering] = useState(false)
  const localRegistration = import.meta.env.DEV && import.meta.env.VITE_LOCAL_REGISTRATION === 'enabled'

  if (localRegistration && registering) return <RegistrationPage onBack={() => setRegistering(false)} />
  return <SignInPage onStartRegistration={localRegistration ? () => setRegistering(true) : undefined} />
}

export default App
