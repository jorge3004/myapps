import { useEffect, useState, type FormEvent } from 'react'
import { PortalHeader } from '../auth/PortalHeader'
import type { Language } from '../auth/messages'
import { isSyntheticEmail } from './syntheticEmail'

const copy = {
  en: {
    title: 'Request initial setup', intro: 'Enter the synthetic address used for registration.',
    email: 'Synthetic email address', submit: 'Request setup email', sending: 'Requesting...',
    neutral: 'If this address is eligible, we may send initial setup instructions.',
    invalid: 'Enter a valid synthetic address ending in @example.test.',
    failed: 'The request is unavailable. Try again later.', signIn: 'Return to sign-in',
  },
  es: {
    title: 'Solicitar configuración inicial', intro: 'Ingresa la dirección sintética utilizada para el registro.',
    email: 'Correo electrónico sintético', submit: 'Solicitar correo de configuración', sending: 'Solicitando...',
    neutral: 'Si esta dirección cumple los requisitos, podríamos enviar instrucciones de configuración inicial.',
    invalid: 'Ingresa una dirección sintética válida que termine en @example.test.',
    failed: 'La solicitud no está disponible. Inténtalo más tarde.', signIn: 'Volver al inicio de sesión',
  },
} as const

export function RecoveryPage({ language, onLanguageChange, onBack }: {
  language: Language
  onLanguageChange: (language: Language) => void
  onBack: () => void
}) {
  const [email, setEmail] = useState('user@example.test')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<'' | 'invalid' | 'failed' | 'neutral'>('')
  const t = copy[language]
  useEffect(() => { document.documentElement.lang = language }, [language])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!isSyntheticEmail(email)) {
      setResult('invalid')
      return
    }
    setSubmitting(true)
    setResult('')
    try {
      const response = await fetch('/initial-password-setup/restart', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status !== 202) throw new Error('Request unavailable')
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || !('message' in body) || typeof body.message !== 'string' ||
          Object.keys(body).some((key) => key !== 'message')) throw new Error('Invalid response')
      setResult('neutral')
    } catch {
      setResult('failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={onLanguageChange} />
      <main className="portal-main">
        <article className="sign-in-card">
          <div className="sign-in-card__heading"><h1>{t.title}</h1><p>{t.intro}</p></div>
          <form className="sign-in-form" onSubmit={(event) => { void submit(event) }} noValidate>
            <div className="field">
              <label htmlFor="recovery-email">{t.email}</label>
              <div className="field__input"><input className="registration-email" id="recovery-email" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
            </div>
            {result && <p className={result === 'neutral' ? undefined : 'registration-error'} role={result === 'neutral' ? 'status' : 'alert'}>{t[result]}</p>}
            <button className="sign-in-button registration-submit" type="submit" disabled={submitting}>{submitting ? t.sending : t.submit}</button>
          </form>
          <button type="button" className="registration-link" onClick={onBack}>{t.signIn}</button>
        </article>
      </main>
    </div>
  )
}
