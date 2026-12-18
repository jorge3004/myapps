import { useEffect, useState, type FormEvent } from 'react'
import type { Language } from './messages'

const copy = {
  en: {
    title: 'Enroll a test authenticator',     intro: 'Use Google Authenticator, Microsoft Authenticator or another standard TOTP app. This test enrollment creates no sign-in or administrator access.',
    start: 'Start or resume authenticator setup', restart: 'Replace pending QR and rescan', scan: 'Scan this private test QR',
    warning: 'Never share the QR or manual setup key. Do not use this test entry for a real account. Codes change every 30 seconds; keep your device clock automatic.',
    lifetime: 'The pending QR lasts at most 10 minutes and never extends owner authorization. Reload, then explicitly resume to see the same unconfirmed QR.',
    manual: 'Manual setup key', code: 'Six-digit authenticator code', confirm: 'Verify authenticator', busy: 'Working...',
    expired: 'The pending QR expired or belongs to previous owner authorization. Explicitly replace it and scan the new QR; the old one will stop working.',
    invalid: 'The code or pending enrollment could not be confirmed. Check the code and current setup status before trying manually.',
    limited: 'Too many attempts. Wait at least one minute before trying manually.',
    unknown: 'The outcome could not be determined. Do not repeat automatically. Check current setup status; if still pending, explicitly resume without replacing the QR.',
    verified: 'Authenticator verified. Check current server status for the next missing step. You are not signed in.',
  },
  es: {
    title: 'Registrar autenticador de prueba', intro: 'Usa Google Authenticator, Microsoft Authenticator u otra app TOTP estándar. Esta prueba no inicia sesión ni concede acceso de administrador.',
    start: 'Iniciar o retomar autenticador', restart: 'Reemplazar QR pendiente y escanear de nuevo', scan: 'Escanea este QR privado de prueba',
    warning: 'Nunca compartas el QR ni la clave manual. No uses esta entrada de prueba para una cuenta real. Los códigos cambian cada 30 segundos; usa la hora automática del dispositivo.',
    lifetime: 'El QR pendiente dura como máximo 10 minutos y no extiende la autorización del propietario. Tras recargar, retoma explícitamente para ver el mismo QR sin confirmar.',
    manual: 'Clave de configuración manual', code: 'Código de seis dígitos del autenticador', confirm: 'Verificar autenticador', busy: 'Procesando...',
    expired: 'El QR pendiente venció o pertenece a una autorización anterior. Reemplázalo explícitamente y escanea el nuevo; el anterior dejará de funcionar.',
    invalid: 'No se pudo confirmar el código o la configuración pendiente. Comprueba el código y el estado actual antes de volver a intentar manualmente.',
    limited: 'Demasiados intentos. Espera al menos un minuto antes de volver a intentar manualmente.',
    unknown: 'No se pudo determinar el resultado. No repitas automáticamente. Comprueba el estado actual; si sigue pendiente, retoma explícitamente sin reemplazar el QR.',
    verified: 'Autenticador verificado. Comprueba el estado del servidor para el siguiente paso pendiente. No has iniciado sesión.',
  },
} as const
type Enrollment = { enrollmentId: string; expiresAt: number; qrCode: string; manualKey: string }

async function post(action: string, body: object) {
  return fetch(`/administrator-setup/authenticator/${action}`, {
    method: 'POST', credentials: 'same-origin', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
  })
}

export function OwnerAuthenticatorSetup({ language, onCheckStatus }: { language: Language; onCheckStatus: () => void }) {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [restartId, setRestartId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState<'' | 'invalid' | 'limited' | 'unknown' | 'expired'>('')
  const t = copy[language]
  useEffect(() => {
    if (!enrollment) return
    const timer = window.setTimeout(() => {
      setRestartId(enrollment.enrollmentId); setEnrollment(null); setCode(''); setError('expired')
    }, Math.max(0, Math.min(600_000, enrollment.expiresAt - Date.now())))
    return () => window.clearTimeout(timer)
  }, [enrollment])

  async function begin(restart = false) {
    if (busy) return
    const id = restartId ?? enrollment?.enrollmentId
    if (restart && !id) return
    setBusy(true); setError(''); setCode(''); setEnrollment(null)
    try {
      const response = await post(restart ? 'restart' : 'begin', restart ? { enrollmentId: id } : {})
      if (response.status === 429) { setError('limited'); return }
      if (response.status !== 200 && response.status !== 409) { setError('unknown'); return }
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || !('enrollmentId' in body) ||
          typeof body.enrollmentId !== 'string' || !/^[a-f0-9]{32}$/.test(body.enrollmentId)) throw new Error('Invalid enrollment')
      if (response.status === 409) { setRestartId(body.enrollmentId); setError('expired'); return }
      if (!('expiresAt' in body) || typeof body.expiresAt !== 'number' || !Number.isSafeInteger(body.expiresAt) ||
          !('qrCode' in body) || typeof body.qrCode !== 'string' || body.qrCode.length > 32_768 ||
          !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(body.qrCode) ||
          !('manualKey' in body) || typeof body.manualKey !== 'string' || !/^[A-Z2-7]{32}$/.test(body.manualKey)) throw new Error('Invalid enrollment')
      setEnrollment({ enrollmentId: body.enrollmentId, expiresAt: body.expiresAt, qrCode: body.qrCode, manualKey: body.manualKey })
      setRestartId(null)
    } catch { setError('unknown') } finally { setBusy(false) }
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !enrollment) return
    const submitted = code
    setCode('')
    if (!/^\d{6}$/.test(submitted)) { setError('invalid'); return }
    setBusy(true); setError('')
    try {
      const response = await post('confirm', { enrollmentId: enrollment.enrollmentId, code: submitted })
      if (response.status === 204) {
        setEnrollment(null); setRestartId(null); setVerified(true); onCheckStatus()
      } else if (response.status === 400 || response.status === 403) setError('invalid')
      else if (response.status === 429) setError('limited')
      else { setEnrollment(null); setError('unknown'); onCheckStatus() }
    } catch { setEnrollment(null); setError('unknown'); onCheckStatus() } finally { setBusy(false) }
  }

  return <section>
    <h2>{t.title}</h2><p>{t.intro}</p><p>{t.warning}</p><p>{t.lifetime}</p>
    {verified ? <p role="status">{t.verified}</p> : <>
      <button type="button" disabled={busy} onClick={() => { void begin() }}>{t.start}</button>
      {(restartId || enrollment) && <button type="button" disabled={busy} onClick={() => { void begin(true) }}>{t.restart}</button>}
      {enrollment && <><p>{t.scan}</p><img src={enrollment.qrCode} width={256} height={256} style={{ maxWidth: '100%', height: 'auto' }} alt={t.scan} />
        <details><summary>{t.manual}</summary><code style={{ overflowWrap: 'anywhere' }}>{enrollment.manualKey}</code></details>
        <form className="sign-in-form" onSubmit={event => { void confirm(event) }}>
          <label htmlFor="owner-totp-code">{t.code}</label>
          <div className="field__input"><input id="owner-totp-code" className="registration-email" type="text"
            inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={busy}
            onChange={event => setCode(event.target.value)} /></div>
          <button type="submit" className="sign-in-button" disabled={busy}>{t.confirm}</button>
        </form></>}
    </>}
    {busy && <p role="status">{t.busy}</p>}
    {error && <p role="alert">{t[error]}</p>}
  </section>
}
