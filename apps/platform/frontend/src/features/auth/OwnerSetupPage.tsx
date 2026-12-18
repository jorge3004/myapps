import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { PortalHeader } from './PortalHeader'
import { OwnerEmailVerification } from './OwnerEmailVerification'
import { OwnerAuthenticatorSetup } from './OwnerAuthenticatorSetup'
import { OwnerRecoveryCode } from './OwnerRecoveryCode'
import type { Language } from './messages'

const steps = ['account', 'authenticator', 'recovery-code', 'acknowledgment', 'completion'] as const
type Step = typeof steps[number]
const copy = {
  en: {
    title: 'First administrator setup', intro: 'Enter the one-time owner code from your private backend configuration.',
    warning: 'Isolated database checkpoint. Use only its private test codes and documented fictional profile/password. Never enter real credentials.',
    code: 'One-time owner code', submit: 'Authorize setup', checking: 'Checking setup...',
    ready: 'Owner authorization confirmed', progress: 'Next required step:',
    lifetime: 'Authorization ends 30 minutes after private provisioning. Opening this page does not renew it.',
    blocked: 'Owner-code entry, email verification, fictional-data password setup, test authenticator and one recovery code use the database. Final completion and sign-in are not connected yet. No administrator access or sign-in has been created.',
    invalid: 'Enter the 64-character owner code from the private backend file.',
    rejected: 'Setup is unavailable. The code may be invalid, expired or already used, or setup may already be closed. Reauthorization must happen privately, not through this page.',
    failed: 'The result could not be confirmed. Check current setup status before submitting again.',
    cookie: 'The browser did not return valid setup authority. Do not retry the used code. Check Secure-cookie support or arrange private reauthorization.',
    limited: 'Too many setup attempts. Wait at least one minute before trying again.',
    check: 'Check current setup status', back: 'Return to sign-in',
    account: 'Account information, verified email and password', authenticator: 'Authenticator enrollment',
    'recovery-code': 'Recovery-code issuance', acknowledgment: 'Recovery-code acknowledgment', completion: 'Final setup checks',
  },
  es: {
    title: 'Configuración del primer administrador', intro: 'Ingresa el código de propietario de un solo uso desde la configuración privada del backend.',
    warning: 'Prueba con base de datos aislada. Usa solo sus códigos privados de prueba y el perfil/contraseña ficticios documentados. Nunca ingreses credenciales reales.',
    code: 'Código de propietario de un solo uso', submit: 'Autorizar configuración', checking: 'Comprobando configuración...',
    ready: 'Autorización del propietario confirmada', progress: 'Siguiente paso requerido:',
    lifetime: 'La autorización termina 30 minutos después de su emisión privada. Abrir esta página no la renueva.',
    blocked: 'La entrada del código, el correo verificado, la contraseña ficticia, el autenticador y un código de recuperación de prueba usan la base de datos. El cierre final y el inicio de sesión aún no están conectados. No se creó acceso de administrador ni una sesión de inicio.',
    invalid: 'Ingresa el código de propietario de 64 caracteres del archivo privado del backend.',
    rejected: 'La configuración no está disponible. El código puede ser inválido, estar vencido o usado, o la configuración ya está cerrada. La reautorización debe hacerse en privado, no desde esta página.',
    failed: 'No se pudo confirmar el resultado. Comprueba el estado actual antes de volver a enviar.',
    cookie: 'El navegador no devolvió autorización válida. No repitas el código usado. Comprueba las cookies Secure o solicita reautorización privada.',
    limited: 'Demasiados intentos. Espera al menos un minuto antes de volver a intentarlo.',
    check: 'Comprobar el estado actual', back: 'Volver al inicio de sesión',
    account: 'Datos de cuenta, correo verificado y contraseña', authenticator: 'Registro del autenticador',
    'recovery-code': 'Emisión del código de recuperación', acknowledgment: 'Confirmación del código de recuperación', completion: 'Comprobaciones finales',
  },
} as const
type Failure = '' | 'invalid' | 'rejected' | 'failed' | 'cookie' | 'limited'

function currentLink(): { kind: 'verification' | 'setup'; token: string } | null {
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  const verification = fragment.get('verification')
  const setup = fragment.get('setup')
  if (verification !== null && setup !== null) return { kind: 'verification', token: '' }
  return verification !== null ? { kind: 'verification', token: verification }
    : setup !== null ? { kind: 'setup', token: setup } : null
}

async function fetchSetupStatus(signal?: AbortSignal): Promise<Step | null> {
  const response = await fetch('/administrator-setup/status', {
    cache: 'no-store', credentials: 'same-origin', redirect: 'error',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
  })
  if (response.status === 403) return null
  if (response.status !== 200) throw new Error('Status unavailable')
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 || !('nextStep' in body)) {
    throw new Error('Invalid setup status')
  }
  const step = steps.find(value => value === body.nextStep)
  if (!step) throw new Error('Unknown setup step')
  return step
}

export function OwnerSetupPage({ language, onLanguageChange, onBack }: {
  language: Language
  onLanguageChange: (language: Language) => void
  onBack: () => void
}) {
  const [code, setCode] = useState('')
  const [link, setLink] = useState(currentLink)
  const [nextStep, setNextStep] = useState<Step | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<Failure>('')
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[language]
  useEffect(() => { document.documentElement.lang = language }, [language])
  useEffect(() => { heading.current?.focus() }, [nextStep])
  useEffect(() => {
    const captureLink = () => {
      const next = currentLink()
      if (next === null) return
      setLink(next)
      window.history.replaceState(null, '', '/administrator-setup')
    }
    window.addEventListener('hashchange', captureLink)
    return () => window.removeEventListener('hashchange', captureLink)
  }, [])

  const checkStatus = useCallback(async (requireCookie = false) => {
    try {
      const step = await fetchSetupStatus()
      setNextStep(step)
      if (requireCookie && !step) setError('cookie')
    } catch {
      setNextStep(null)
      setError('failed')
    } finally {
      setBusy(false)
    }
  }, [])

  const refreshStatus = useCallback(() => { setBusy(true); void checkStatus() }, [checkStatus])

  useEffect(() => {
    window.history.replaceState(null, '', '/administrator-setup')
    const controller = new AbortController()
    void fetchSetupStatus(controller.signal).then(step => {
      if (controller.signal.aborted) return
      setNextStep(step)
      setBusy(false)
    }).catch(() => {
      if (controller.signal.aborted) return
      setError('failed')
      setBusy(false)
    })
    return () => controller.abort()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const submitted = code
    setCode('')
    setError('')
    if (!/^[a-f0-9]{64}$/.test(submitted)) {
      setError('invalid')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/administrator-setup/owner-code/exchange', {
        method: 'POST', credentials: 'same-origin', redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: submitted }), signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 403) setError('rejected')
      else if (response.status === 429) setError('limited')
      else if (response.status !== 204) setError('failed')
      else await checkStatus(true)
    } catch {
      setError('failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={onLanguageChange} />
      <main className="portal-main">
        <article className="sign-in-card">
          <div className="sign-in-card__heading">
            <h1 ref={heading} tabIndex={-1}>{nextStep ? t.ready : t.title}</h1>
            <p>{t.warning}</p>
            <p>{t.lifetime}</p>
          </div>
          {nextStep ? <section role="status"><p>{t.progress} {t[nextStep]}.</p><p>{t.blocked}</p></section> : link === null && (
            <form className="sign-in-form" onSubmit={event => { void submit(event) }} noValidate>
              <p>{t.intro}</p>
              <div className="field">
                <label htmlFor="owner-code">{t.code}</label>
                <div className="field__input">
                  <input id="owner-code" className="registration-email" type="password" autoComplete="off"
                    spellCheck={false} maxLength={64} value={code} disabled={busy}
                    onChange={event => setCode(event.target.value)} />
                </div>
              </div>
              <button className="sign-in-button registration-submit" type="submit" disabled={busy}>{busy ? t.checking : t.submit}</button>
            </form>
          )}
          <OwnerEmailVerification key={link ? `${link.kind}:${link.token}` : 'request'}
            token={link?.token ?? null} kind={link?.kind ?? 'verification'} language={language} authorized={nextStep !== null}
            accountComplete={nextStep !== null && nextStep !== 'account'} onPasswordEstablished={() => { setBusy(true); void checkStatus() }} />
          {nextStep === 'authenticator' && <OwnerAuthenticatorSetup language={language} onCheckStatus={refreshStatus} />}
          {(nextStep === 'recovery-code' || nextStep === 'acknowledgment') &&
            <OwnerRecoveryCode language={language} onCheckStatus={refreshStatus} />}
          {error && <p className="registration-error" role="alert">{t[error]}</p>}
          <button type="button" className="registration-link" disabled={busy} onClick={() => { setBusy(true); setError(''); void checkStatus() }}>{t.check}</button>
          <button type="button" className="registration-link" disabled={busy} onClick={onBack}>{t.back}</button>
        </article>
      </main>
    </div>
  )
}
