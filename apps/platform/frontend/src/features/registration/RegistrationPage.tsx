import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PortalHeader } from '../auth/PortalHeader'
import type { Language } from '../auth/messages'
import { isSyntheticEmail } from './syntheticEmail'

const copy = {
  en: {
    title: 'Try account registration', intro: 'Enter a synthetic address to try the first step.',
    email: 'Synthetic email address', submit: 'Continue', sending: 'Submitting...',
    pending: 'Check for verification instructions',
    neutral: 'If this address is eligible, we may send verification instructions.',
    resend: 'Request another email', resending: 'Requesting...',
    resendWait: 'Wait at least 60 seconds between requests. A request does not guarantee that an email will be sent.',
    resendNeutral: 'If an account with this email needs verification, we may send a link. Check your inbox and spam folder.',
    resendFailed: 'The request is unavailable. Try again later.',
    unavailable: 'This is a local test. Only fictional setup values are accepted; sign-in is unavailable.',
    different: 'Try a different address', differentHelp: 'A different address starts a separate attempt; it does not change or delete the earlier one.',
    restart: 'Request initial setup email', signIn: 'Return to sign-in', invalid: 'Enter a valid synthetic address ending in @example.test.',
    failed: 'Registration is unavailable. Check that the local API is running and try again.',
  },
  es: {
    title: 'Probar registro de cuenta', intro: 'Ingresa una dirección sintética para probar el primer paso.',
    email: 'Correo electrónico sintético', submit: 'Continuar', sending: 'Enviando...',
    pending: 'Busca instrucciones de verificación',
    neutral: 'Si esta dirección cumple los requisitos, podríamos enviar instrucciones de verificación.',
    resend: 'Solicitar otro correo', resending: 'Solicitando...',
    resendWait: 'Espera al menos 60 segundos entre solicitudes. Una solicitud no garantiza el envío de un correo.',
    resendNeutral: 'Si una cuenta con este correo necesita verificación, podríamos enviar un enlace. Revisa tu bandeja de entrada y spam.',
    resendFailed: 'La solicitud no está disponible. Inténtalo más tarde.',
    unavailable: 'Esta es una prueba local. Solo se aceptan datos ficticios en la configuración; el inicio de sesión no está disponible.',
    different: 'Probar otra dirección', differentHelp: 'Una dirección diferente inicia otro intento; no cambia ni borra el anterior.',
    restart: 'Solicitar correo de configuración inicial', signIn: 'Volver al inicio de sesión', invalid: 'Ingresa una dirección sintética válida que termine en @example.test.',
    failed: 'El registro no está disponible. Verifica que la API local esté activa e inténtalo de nuevo.',
  },
} as const

export function RegistrationPage({ onBack, onRestart, language, onLanguageChange }: {
  onBack: () => void
  onRestart: () => void
  language: Language
  onLanguageChange: (language: Language) => void
}) {
  const [email, setEmail] = useState('user@example.test')
  const [pending, setPending] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<'' | 'invalid' | 'failed'>('')
  const [resendReady, setResendReady] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendResult, setResendResult] = useState<'' | 'success' | 'failed'>('')
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[language]

  useEffect(() => { document.documentElement.lang = language }, [language])
  useEffect(() => { heading.current?.focus() }, [pending])
  useEffect(() => {
    if (!pending || resendReady) return
    const timer = window.setTimeout(() => setResendReady(true), 60_000)
    return () => window.clearTimeout(timer)
  }, [pending, resendReady])

  async function submitEmail(path: string) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    if (response.status !== 202) throw new Error('Request unavailable')
    const body: unknown = await response.json()
    if (!body || typeof body !== 'object' || !('message' in body) || typeof body.message !== 'string' ||
        Object.keys(body).some((key) => key !== 'message')) throw new Error('Invalid response')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError('')
    if (!isSyntheticEmail(email)) {
      setError('invalid')
      return
    }
    setSubmitting(true)
    try {
      await submitEmail('/registrations')
      setResendReady(false)
      setResendResult('')
      setPending(true)
    } catch {
      setError('failed')
    } finally {
      setSubmitting(false)
    }
  }

  async function resend() {
    if (!resendReady || resending) return
    setResendReady(false)
    setResending(true)
    setResendResult('')
    try {
      await submitEmail('/email-verification/resend')
      setResendResult('success')
    } catch {
      setResendResult('failed')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={onLanguageChange} />
      <main className="portal-main">
        <article className="sign-in-card">
          <div className="sign-in-card__heading">
            <h1 ref={heading} tabIndex={-1}>{pending ? t.pending : t.title}</h1>
            <p>{pending ? t.neutral : t.intro}</p>
          </div>
          {pending ? (
            <>
              <p>{t.unavailable}</p>
              <p>{t.resendWait}</p>
              <button className="registration-link" type="button" disabled={!resendReady || resending} onClick={() => { void resend() }}>
                {resending ? t.resending : t.resend}
              </button>
              {resendResult === 'success' && <p role="status">{t.resendNeutral}</p>}
              {resendResult === 'failed' && <p className="registration-error" role="alert">{t.resendFailed}</p>}
              <p>{t.differentHelp}</p>
              <button className="registration-link" type="button" disabled={resending} onClick={() => { setPending(false); setError('') }}>{t.different}</button>
            </>
          ) : (
            <form className="sign-in-form" onSubmit={(event) => { void submit(event) }} noValidate>
              <div className="field">
                <label htmlFor="registration-email">{t.email}</label>
                <div className="field__input">
                  <input className="registration-email" id="registration-email" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
                </div>
              </div>
              {error && <p className="registration-error" role="alert">{t[error]}</p>}
              <button className="sign-in-button registration-submit" type="submit" disabled={submitting}>{submitting ? t.sending : t.submit}</button>
            </form>
          )}
          <button className="registration-link" type="button" onClick={onRestart}>{t.restart}</button>
          <button className="registration-link" type="button" onClick={onBack}>{t.signIn}</button>
        </article>
      </main>
    </div>
  )
}
