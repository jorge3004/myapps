import { useEffect, useState } from 'react'
import { ArrowRight, Eye, LockKeyhole, Mail, Network } from 'lucide-react'
import { messages, type Language } from './messages'

export function SignInPage() {
  const [language, setLanguage] = useState<Language>('en')
  const copy = messages[language]

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <div className="portal">
      <header className="portal-header">
        <div className="portal-header__content">
          <div className="brand">
            <span className="brand__icon"><Network aria-hidden="true" size={22} /></span>
            <span className="brand__text">
              <span className="brand__name">Rivera Ideas</span>
              <span className="brand__tag">{copy.brandTag}</span>
            </span>
          </div>
          <div className="language-switch" role="group" aria-label={copy.language}>
            <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
            <button type="button" lang="es" aria-label="Español" aria-pressed={language === 'es'} onClick={() => setLanguage('es')}>ES</button>
          </div>
        </div>
      </header>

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
        </article>
      </main>
    </div>
  )
}
