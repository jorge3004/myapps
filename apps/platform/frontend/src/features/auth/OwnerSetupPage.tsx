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
    blocked: 'Owner-code entry, email verification, fictional-data password setup, test authenticator, recovery code and final completion use the test database. Sign-in and production deployment are not connected. Setup does not sign you in or grant application/printer access.',
    finish: 'Complete initial administrator setup',
    final: 'The server will recheck your account, verified email, password, authenticator and saved recovery code. Completion permanently closes initial setup and grants only the initial platform-administrator role. It cannot be reopened by old codes, restarts or administrator loss.',
    finished: 'Initial administrator setup completed',
    fresh: 'Test setup is permanently closed and setup authority has ended. You are not signed in. A fresh password-and-authenticator sign-in is required before administrator actions; sign-in is not connected yet.',
    incomplete: 'Current setup prerequisites are incomplete. Follow the step returned by the server before attempting completion again.',
    'completion-unknown': 'Completion was not confirmed. Current setup status is being checked without repeating the request. If authority is unavailable, setup may already be permanently closed: do not replay completion or old owner codes. Verify the result privately before arranging any reauthorization.',
    'completion-unavailable': 'Completion is unavailable. Authority may have expired or setup may already be permanently closed. Do not retry old codes; check current status or verify privately.',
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
    blocked: 'La entrada del código, el correo verificado, la contraseña ficticia, el autenticador, la recuperación y el cierre final usan la base de prueba. El inicio de sesión y producción aún no están conectados. La configuración no inicia sesión ni concede acceso a aplicaciones o impresoras.',
    finish: 'Completar configuración del primer administrador',
    final: 'El servidor comprobará cuenta, correo verificado, contraseña, autenticador y código de recuperación guardado. El cierre es permanente y solo concede el rol inicial de administrador de plataforma. Los códigos anteriores, reinicios o pérdida del administrador no pueden reabrirlo.',
    finished: 'Configuración inicial del administrador completada',
    fresh: 'La configuración de prueba está cerrada permanentemente y terminó su autorización. No has iniciado sesión. Se requiere un nuevo inicio con contraseña y autenticador antes de acciones administrativas; el inicio aún no está conectado.',
    incomplete: 'Faltan requisitos actuales de configuración. Sigue el paso indicado por el servidor antes de intentar completar de nuevo.',
    'completion-unknown': 'No se confirmó el cierre. Se comprueba el estado actual sin repetir la solicitud. Si la autorización no está disponible, la configuración puede estar cerrada permanentemente: no repitas el cierre ni códigos anteriores. Verifica el resultado en privado antes de solicitar reautorización.',
    'completion-unavailable': 'El cierre no está disponible. La autorización puede haber vencido o la configuración ya puede estar cerrada permanentemente. No repitas códigos anteriores; comprueba el estado o verifica en privado.',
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
type Failure = '' | 'invalid' | 'rejected' | 'failed' | 'cookie' | 'limited' |
  'incomplete' | 'completion-unknown' | 'completion-unavailable'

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
  const [completed, setCompleted] = useState(false)
  const [completionBlocked, setCompletionBlocked] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[language]
  useEffect(() => { document.documentElement.lang = language }, [language])
  useEffect(() => { heading.current?.focus() }, [nextStep, completed])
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
      if (step) setCompletionBlocked(false)
      if (requireCookie && !step) setError('cookie')
    } catch {
      setNextStep(null)
      setError(previous => previous === 'completion-unknown' || previous === 'completion-unavailable' ? previous : 'failed')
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

  async function complete() {
    if (busy || completed || completionBlocked || nextStep !== 'completion') return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/administrator-setup/complete', {
        method: 'POST', credentials: 'same-origin', redirect: 'error',
        headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 204) {
        setCompleted(true); setNextStep(null); setLink(null); setCode('')
      } else if (response.status === 429) setError('limited')
      else if (response.status === 409) { setError('incomplete'); await checkStatus() }
      else {
        setError(response.status === 403 ? 'completion-unavailable' : 'completion-unknown')
        setCompletionBlocked(true); setNextStep(null)
        await checkStatus()
      }
    } catch {
      setError('completion-unknown'); setCompletionBlocked(true); setNextStep(null)
      await checkStatus()
    } finally { setBusy(false) }
  }

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={onLanguageChange} />
      <main className="portal-main">
        <article className="sign-in-card">
          <div className="sign-in-card__heading">
            <h1 ref={heading} tabIndex={-1}>{completed ? t.finished : nextStep ? t.ready : t.title}</h1>
            <p>{t.warning}</p>
            {!completed && <p>{t.lifetime}</p>}
          </div>
          {completed ? <p role="status">{t.fresh}</p> : <>
          {nextStep ? <section role="status"><p>{t.progress} {t[nextStep]}.</p><p>{t.blocked}</p></section> : !completionBlocked && link === null && (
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
          {!completionBlocked && <OwnerEmailVerification key={link ? `${link.kind}:${link.token}` : 'request'}
            token={link?.token ?? null} kind={link?.kind ?? 'verification'} language={language} authorized={nextStep !== null}
            accountComplete={nextStep !== null && nextStep !== 'account'} onPasswordEstablished={() => { setBusy(true); void checkStatus() }} />}
          {nextStep === 'authenticator' && <OwnerAuthenticatorSetup language={language} onCheckStatus={refreshStatus} />}
          {(nextStep === 'recovery-code' || nextStep === 'acknowledgment') &&
            <OwnerRecoveryCode language={language} onCheckStatus={refreshStatus} />}
          {nextStep === 'completion' && !completionBlocked && <section>
            <p>{t.final}</p>
            <button type="button" className="sign-in-button" disabled={busy} onClick={() => { void complete() }}>{t.finish}</button>
          </section>}
          {error && <p className="registration-error" role="alert">{t[error]}</p>}
          <button type="button" className="registration-link" disabled={busy} onClick={() => {
            setBusy(true); setError(previous => previous === 'completion-unknown' || previous === 'completion-unavailable' ? previous : '')
            void checkStatus()
          }}>{t.check}</button>
          </>}
          <button type="button" className="registration-link" disabled={busy} onClick={onBack}>{t.back}</button>
        </article>
      </main>
    </div>
  )
}
