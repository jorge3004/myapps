import { useEffect, useRef, useState } from 'react'
import { PortalHeader } from '../auth/PortalHeader'
import type { Language } from '../auth/messages'

const copy = {
  en: {
    verify: 'Confirm your email', restart: 'Confirm initial setup',
    intro: 'Opening this link does not change your account. Confirm only if you requested it.',
    confirm: 'Confirm', confirming: 'Confirming...',
    verified: 'Email verified', restarted: 'Initial setup confirmed',
    address: 'Verified address:', warning: 'Stop if this address is unfamiliar.',
    continue: 'Continue', checking: 'Checking...',
    setup: 'Initial setup', unavailable: 'This is a local test. Names, passwords, and sign-in are not available.',
    invalid: 'This link is invalid, expired, or already used.',
    missing: 'The link is no longer available on this page. Reopen the original simulated message.',
    unknown: 'We could not determine the result. Do not repeat this action automatically.',
    notReady: 'Setup is unavailable or the browser permission changed. Request a new setup email.',
    verifyAgain: 'Request a verification email', setupAgain: 'Request a setup email', signIn: 'Return to sign-in',
  },
  es: {
    verify: 'Confirma tu correo', restart: 'Confirma la configuración inicial',
    intro: 'Abrir este enlace no cambia tu cuenta. Confirma solo si lo solicitaste.',
    confirm: 'Confirmar', confirming: 'Confirmando...',
    verified: 'Correo verificado', restarted: 'Configuración inicial confirmada',
    address: 'Correo verificado:', warning: 'Detente si no reconoces esta dirección.',
    continue: 'Continuar', checking: 'Comprobando...',
    setup: 'Configuración inicial', unavailable: 'Esta es una prueba local. Los nombres, las contraseñas y el inicio de sesión no están disponibles.',
    invalid: 'Este enlace no es válido, venció o ya fue utilizado.',
    missing: 'El enlace ya no está disponible en esta página. Vuelve a abrir el mensaje simulado original.',
    unknown: 'No pudimos determinar el resultado. No repitas esta acción automáticamente.',
    notReady: 'La configuración no está disponible o cambió el permiso del navegador. Solicita otro correo de configuración.',
    verifyAgain: 'Solicitar correo de verificación', setupAgain: 'Solicitar correo de configuración', signIn: 'Volver al inicio de sesión',
  },
} as const

type State = 'open' | 'confirming' | 'ready' | 'checking' | 'setup' | 'invalid' | 'missing' | 'unknown' | 'notReady'

export function VerificationPage({ kind, token, language, onLanguageChange, onRegistration, onRestart, onBack }: {
  kind: 'verification' | 'setup'
  token: string | null
  language: Language
  onLanguageChange: (language: Language) => void
  onRegistration: () => void
  onRestart: () => void
  onBack: () => void
}) {
  const [state, setState] = useState<State>(token ? 'open' : 'missing')
  const [marker, setMarker] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[language]
  useEffect(() => { document.documentElement.lang = language }, [language])
  useEffect(() => { heading.current?.focus() }, [state])

  async function check(value: string): Promise<string> {
    const response = await fetch('/initial-password-setup/readiness', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marker: value }),
      signal: AbortSignal.timeout(15_000),
    })
    if (response.status !== 200) throw new Error('Setup unavailable')
    const body: unknown = await response.json()
    if (!body || typeof body !== 'object' || !('email' in body) || typeof body.email !== 'string' ||
        Object.keys(body).some((key) => key !== 'email')) throw new Error('Invalid readiness response')
    return body.email
  }

  async function confirm() {
    if (!token || state !== 'open') return
    setState('confirming')
    let nextMarker: string
    let response: Response
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(16))
      nextMarker = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
      response = await fetch(kind === 'verification' ? '/email-verification/confirm' : '/initial-password-setup/confirm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, marker: nextMarker }),
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      setState('unknown')
      return
    }
    if (response.status === 400) {
      setState('invalid')
      return
    }
    if (response.status !== 204) {
      setState('unknown')
      return
    }
    try {
      const verifiedEmail = await check(nextMarker)
      setMarker(nextMarker)
      setEmail(verifiedEmail)
      setState('ready')
    } catch {
      setState('notReady')
    }
  }

  async function continueSetup() {
    if (!marker || state !== 'ready') return
    setState('checking')
    try {
      setEmail(await check(marker))
      setState('setup')
    } catch {
      setEmail('')
      setState('notReady')
    }
  }

  const title = state === 'setup' ? t.setup
    : state === 'ready' || state === 'checking' ? (kind === 'verification' ? t.verified : t.restarted)
      : kind === 'verification' ? t.verify : t.restart
  const needsRecovery = state === 'invalid' || state === 'missing' || state === 'unknown' || state === 'notReady'

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={onLanguageChange} />
      <main className="portal-main">
        <article className="sign-in-card">
          <div className="sign-in-card__heading">
            <h1 ref={heading} tabIndex={-1}>{title}</h1>
            {(state === 'open' || state === 'confirming') && <p>{t.intro}</p>}
          </div>
          {(state === 'open' || state === 'confirming') &&
            <button type="button" className="sign-in-button registration-submit" disabled={state === 'confirming'} onClick={() => { void confirm() }}>
              {state === 'confirming' ? t.confirming : t.confirm}
            </button>}
          {(state === 'ready' || state === 'checking' || state === 'setup') &&
            <><p>{t.address} <strong>{email}</strong></p><p>{t.warning}</p></>}
          {(state === 'ready' || state === 'checking') &&
            <button type="button" className="sign-in-button registration-submit" disabled={state === 'checking'} onClick={() => { void continueSetup() }}>
              {state === 'checking' ? t.checking : t.continue}
            </button>}
          {state === 'setup' && <><p>{t.unavailable}</p><button type="button" className="registration-link" onClick={onRestart}>{t.setupAgain}</button></>}
          {needsRecovery && <>
            <p className="registration-error" role="alert">{t[state]}</p>
            <button type="button" className="registration-link" onClick={onRegistration}>{t.verifyAgain}</button>
            <button type="button" className="registration-link" onClick={onRestart}>{t.setupAgain}</button>
          </>}
          <button type="button" className="registration-link" onClick={onBack}>{t.signIn}</button>
        </article>
      </main>
    </div>
  )
}
