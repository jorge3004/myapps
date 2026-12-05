import { useEffect, useState } from 'react'
import { ArrowRight, Eye, LockKeyhole, Mail } from 'lucide-react'
import { messages, type Language } from './messages'
import { PortalHeader } from './PortalHeader'

export function SignInPage({
  onStartRegistration,
  language: controlledLanguage,
  onLanguageChange,
}: {
  onStartRegistration?: () => void
  language?: Language
  onLanguageChange?: (language: Language) => void
} = {}) {
  const [internalLanguage, setInternalLanguage] = useState<Language>('en')
  const language = controlledLanguage ?? internalLanguage
  const setLanguage = onLanguageChange ?? setInternalLanguage
  const copy = messages[language]

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={setLanguage} />

      <main className="portal-main">
        <article className="sign-in-card">
          <div className="sign-in-card__heading">
            <h1>{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>

          <p className="availability-notice" id="sign-in-availability">{copy.unavailable}</p>

          <form className="sign-in-form" onSubmit={(event) => event.preventDefault()}>
            <div className="field">
              <label htmlFor="email">{copy.email}</label>
              <div className="field__input">
                <Mail className="field__icon" aria-hidden="true" size={20} />
                <input id="email" type="email" autoComplete="email" placeholder={copy.emailPlaceholder} aria-describedby="sign-in-availability" disabled />
              </div>
            </div>

            <div className="field">
              <div className="field__label-row">
                <label htmlFor="password">{copy.password}</label>
                <button className="recovery-button" type="button" aria-describedby="sign-in-availability" disabled>{copy.forgotPassword}</button>
              </div>
              <div className="field__input">
                <LockKeyhole className="field__icon" aria-hidden="true" size={20} />
                <input id="password" type="password" autoComplete="current-password" aria-describedby="sign-in-availability" disabled />
                <button className="password-toggle" type="button" aria-label={copy.showPassword} aria-describedby="sign-in-availability" disabled>
                  <Eye aria-hidden="true" size={20} />
                </button>
              </div>
            </div>

            <button className="sign-in-button" type="submit" aria-describedby="sign-in-availability" disabled>
              {copy.signIn}
              <ArrowRight aria-hidden="true" size={18} />
            </button>
          </form>
          {onStartRegistration && <button className="registration-link" type="button" onClick={onStartRegistration}>{copy.createAccount}</button>}
        </article>
      </main>
    </div>
  )
}
