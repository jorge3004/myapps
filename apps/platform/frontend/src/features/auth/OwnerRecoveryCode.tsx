import { useEffect, useState } from 'react'
import type { Language } from './messages'

const copy = {
  en: {
    title: 'Save one test recovery code',
    intro: 'This single-use code works with your password if the authenticator is unavailable. Recovery sign-in is not connected yet.',
    warning: 'Private test material: never share, screenshot or reuse this code for a real account. Save it in a trusted password manager or secure offline location.',
    once: 'The code is shown once and has no routine expiry. Reloading loses this display. Only its verifier is stored; the old code cannot be shown again.',
    issue: 'Generate one recovery code', replace: 'Replace missing code and invalidate the old one',
    missing: 'A code was already issued but is not available on this page. Explicitly replace it if you did not save it. Replacement immediately invalidates the previous code.',
    saved: 'I saved this recovery code in a safe place', acknowledge: 'Confirm code saved',
    code: 'Your one recovery code', check: 'Check recovery-code status', busy: 'Working...',
    failed: 'The outcome could not be confirmed. Do not repeat automatically. Check current status before explicitly replacing a missing code or confirming again.',
    changed: 'The code changed or setup prerequisites are incomplete. Check current status; never acknowledge a previous code.',
    limited: 'Too many setup attempts. Wait at least one minute before trying manually.',
    complete: 'Recovery-code acknowledgment is saved. Final setup and fresh sign-in are still not connected; no administrator access was granted.',
  },
  es: {
    title: 'Guardar un código de recuperación de prueba',
    intro: 'Este código de un solo uso funciona junto con tu contraseña si no tienes el autenticador. El inicio de sesión de recuperación aún no está conectado.',
    warning: 'Material privado de prueba: nunca compartas, captures ni reutilices este código para una cuenta real. Guárdalo en un gestor de contraseñas confiable o en un lugar seguro sin conexión.',
    once: 'El código se muestra una sola vez y no vence de forma rutinaria. Recargar pierde esta vista. Solo se guarda su verificador; el código anterior no puede mostrarse de nuevo.',
    issue: 'Generar un código de recuperación', replace: 'Reemplazar código perdido e invalidar el anterior',
    missing: 'Ya se emitió un código, pero no está disponible en esta página. Reemplázalo explícitamente si no lo guardaste. El reemplazo invalida inmediatamente el anterior.',
    saved: 'Guardé este código de recuperación en un lugar seguro', acknowledge: 'Confirmar código guardado',
    code: 'Tu único código de recuperación', check: 'Comprobar estado del código', busy: 'Procesando...',
    failed: 'No se pudo confirmar el resultado. No repitas automáticamente. Comprueba el estado actual antes de reemplazar explícitamente un código perdido o volver a confirmar.',
    changed: 'El código cambió o faltan requisitos de configuración. Comprueba el estado actual; nunca confirmes un código anterior.',
    limited: 'Demasiados intentos. Espera al menos un minuto antes de volver a intentar manualmente.',
    complete: 'Se guardó la confirmación del código. El cierre final y el nuevo inicio de sesión aún no están conectados; no se concedió acceso de administrador.',
  },
} as const
const CODE = /^RI-TEST-(?:[A-F0-9]{8}-){4}[A-F0-9]{8}$/

async function post(action: string, body: object) {
  return fetch(`/administrator-setup/recovery-code/${action}`, {
    method: 'POST', credentials: 'same-origin', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
  })
}

async function status(signal?: AbortSignal): Promise<{ generation: number | null; saved: boolean }> {
  const response = await fetch('/administrator-setup/recovery-code/status', {
    cache: 'no-store', credentials: 'same-origin', redirect: 'error',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
  })
  if (response.status !== 200) throw new Error('Recovery-code status unavailable')
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 2 ||
      !('generation' in body) || !(body.generation === null || (typeof body.generation === 'number' &&
        Number.isSafeInteger(body.generation) && body.generation >= 1)) ||
      !('saved' in body) || typeof body.saved !== 'boolean' || (body.saved && body.generation === null)) {
    throw new Error('Invalid recovery-code status')
  }
  return { generation: body.generation, saved: body.saved }
}

export function OwnerRecoveryCode({ language, onCheckStatus }: { language: Language; onCheckStatus: () => void }) {
  const [generation, setGeneration] = useState<number | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const [checked, setChecked] = useState(false)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<'' | 'failed' | 'changed' | 'limited'>('')
  const t = copy[language]

  useEffect(() => {
    const controller = new AbortController()
    void status(controller.signal).then(result => {
      if (controller.signal.aborted) return
      setGeneration(result.generation); setAcknowledged(result.saved); setReady(true); setBusy(false)
      if (result.saved) onCheckStatus()
    }).catch(() => {
      if (controller.signal.aborted) return
      setError('failed'); setBusy(false)
    })
    return () => controller.abort()
  }, [onCheckStatus])

  async function refresh() {
    setBusy(true)
    try {
      const result = await status()
      if (result.generation !== generation || result.saved) { setCode(null); setChecked(false) }
      setGeneration(result.generation); setAcknowledged(result.saved); setReady(true)
      onCheckStatus()
    } catch { setCode(null); setChecked(false); setReady(false); setError('failed'); onCheckStatus() }
    finally { setBusy(false) }
  }

  async function issue() {
    if (busy || !ready || acknowledged) return
    setBusy(true); setError(''); setCode(null); setChecked(false)
    try {
      const response = await post(generation === null ? 'issue' : 'replace', generation === null ? {} : { generation })
      if (response.status !== 200) {
        setError(response.status === 429 ? 'limited' : response.status === 409 ? 'changed' : 'failed')
        await refresh()
        return
      }
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || Object.keys(body).length !== 2 ||
          !('generation' in body) || typeof body.generation !== 'number' ||
          !Number.isSafeInteger(body.generation) || body.generation < 1 ||
          !('code' in body) || typeof body.code !== 'string' || !CODE.test(body.code)) throw new Error('Invalid recovery code')
      setGeneration(body.generation); setCode(body.code); onCheckStatus()
    } catch { setError('failed'); await refresh() } finally { setBusy(false) }
  }

  async function acknowledge() {
    if (busy || !ready || !checked || !code || generation === null) return
    setBusy(true); setError('')
    try {
      const response = await post('acknowledge', { generation })
      if (response.status === 204) {
        setCode(null); setChecked(false); setAcknowledged(true); onCheckStatus()
      } else {
        setError(response.status === 429 ? 'limited' : response.status === 409 ? 'changed' : 'failed')
        if (response.status !== 429) { setCode(null); setChecked(false) }
        await refresh()
      }
    } catch { setCode(null); setChecked(false); setError('failed'); await refresh() }
    finally { setBusy(false) }
  }

  return <section>
    <h2>{t.title}</h2><p>{t.intro}</p><p>{t.warning}</p><p>{t.once}</p>
    {acknowledged ? <p role="status">{t.complete}</p> : <>
      {!code && generation !== null && <p>{t.missing}</p>}
      {!code && <button type="button" disabled={busy || !ready} onClick={() => { void issue() }}>
        {generation === null ? t.issue : t.replace}
      </button>}
      {code && <>
        <p>{t.code}</p><code style={{ overflowWrap: 'anywhere' }}>{code}</code>
        <div><label><input type="checkbox" checked={checked} disabled={busy}
          onChange={event => setChecked(event.target.checked)} /> {t.saved}</label></div>
        <button type="button" className="sign-in-button" disabled={busy || !checked}
          onClick={() => { void acknowledge() }}>{t.acknowledge}</button>
      </>}
    </>}
    <button type="button" disabled={busy} onClick={() => { setError(''); void refresh() }}>{t.check}</button>
    {busy && <p role="status">{t.busy}</p>}
    {error && <p role="alert">{t[error]}</p>}
  </section>
}
