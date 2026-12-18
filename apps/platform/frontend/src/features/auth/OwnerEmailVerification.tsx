import { useEffect, useState } from 'react'
import type { Language } from './messages'

const copy = {
  en: {
    title: 'Verify the owner email', confirmTitle: 'Confirm your email', verified: 'Email verified',
    intro: 'Opening this link does not change your account. Confirm only if you requested it.',
    request: 'Request verification email', confirm: 'Confirm email', continue: 'Continue', busy: 'Working...',
    wait: 'Wait 60 seconds before requesting again.',
    requested: 'If this account needs verification, a message may be available in the test inbox. No real email is sent.',
    invalid: 'This link is invalid, expired or already used.',
    unknown: 'The result could not be determined. Do not repeat confirmation automatically.',
    cookie: 'Confirmation committed, but browser setup permission could not be checked. Do not reuse the link. Setup-email recovery is not connected yet.',
    failed: 'The request could not be confirmed. No delivery or verification success is claimed.',
    next: 'Password, authenticator and recovery enrollment are not connected yet. You are not signed in.',
    lifetime: 'This initial-password-only permission lasts 15 minutes from confirmation. It does not extend owner authorization.',
    address: 'Verified address:', unfamiliar: 'Stop if this address is unfamiliar.',
    tools: 'Developer test inbox', code: 'Private inbox code', open: 'Read test inbox',
    help: 'Use SETUP_ADMIN_INBOX_CODE from the private backend .env.setup-owner-inbox file. Never share it.',
    denied: 'The test inbox could not be read. Check the separate private inbox code.',
    empty: 'No simulated messages in this process. Restarting clears the inbox, not the database.',
    link: 'Open verification link',
  },
  es: {
    title: 'Verifica el correo del propietario', confirmTitle: 'Confirma tu correo', verified: 'Correo verificado',
    intro: 'Abrir este enlace no cambia tu cuenta. Confirma solo si lo solicitaste.',
    request: 'Solicitar correo de verificación', confirm: 'Confirmar correo', continue: 'Continuar', busy: 'Procesando...',
    wait: 'Espera 60 segundos antes de volver a solicitarlo.',
    requested: 'Si esta cuenta requiere verificación, puede haber un mensaje en el buzón de prueba. No se envía correo real.',
    invalid: 'Este enlace no es válido, venció o ya fue utilizado.',
    unknown: 'No pudimos determinar el resultado. No repitas la confirmación automáticamente.',
    cookie: 'Se confirmó el correo, pero no se pudo comprobar el permiso del navegador. No reutilices el enlace. La recuperación por correo aún no está conectada.',
    failed: 'No se pudo confirmar la solicitud. No se afirma entrega ni verificación exitosa.',
    next: 'La contraseña, el autenticador y la recuperación aún no están conectados. No has iniciado sesión.',
    lifetime: 'Este permiso exclusivo para la contraseña inicial dura 15 minutos desde la confirmación. No extiende la autorización del propietario.',
    address: 'Correo verificado:', unfamiliar: 'Detente si no reconoces esta dirección.',
    tools: 'Buzón de prueba para desarrollo', code: 'Código privado del buzón', open: 'Leer buzón de prueba',
    help: 'Usa SETUP_ADMIN_INBOX_CODE del archivo privado .env.setup-owner-inbox del backend. Nunca lo compartas.',
    denied: 'No se pudo leer el buzón de prueba. Comprueba su código privado independiente.',
    empty: 'No hay mensajes simulados en este proceso. Reiniciar borra el buzón, no la base de datos.',
    link: 'Abrir enlace de verificación',
  },
} as const
type State = 'open' | 'busy' | 'ready' | 'done' | 'invalid' | 'unknown' | 'cookie'
type Message = { email: string; token: string }

async function post(path: string, body: object): Promise<Response> {
  return fetch(`/administrator-setup/${path}`, {
    method: 'POST', credentials: 'same-origin', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })
}

async function readiness(marker: string): Promise<string> {
  const response = await post('initial-password/readiness', { marker })
  if (response.status !== 200) throw new Error('Permission unavailable')
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 1 ||
      !('email' in body) || typeof body.email !== 'string' || !/^[^\s@]+@example\.test$/i.test(body.email)) {
    throw new Error('Invalid readiness response')
  }
  return body.email
}

export function OwnerEmailVerification({ token, language, authorized }: {
  token: string | null; language: Language; authorized: boolean
}) {
  const [state, setState] = useState<State>('open')
  const [flow, setFlow] = useState<{ marker: string; email: string } | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [notice, setNotice] = useState<'' | 'requested' | 'failed'>('')
  const [inboxCode, setInboxCode] = useState('')
  const [inboxBusy, setInboxBusy] = useState(false)
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [inboxError, setInboxError] = useState(false)
  const t = copy[language]
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setWaiting(false), 60_000)
    return () => clearTimeout(timer)
  }, [waiting])

  async function request() {
    if (waiting) return
    setWaiting(true)
    setNotice('')
    try {
      const response = await post('email-verification/request', {})
      setNotice(response.status === 202 ? 'requested' : 'failed')
    } catch { setNotice('failed') }
  }

  async function confirm() {
    if (state !== 'open' || token === null) return
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) { setState('invalid'); return }
    setState('busy')
    let marker: string
    try {
      marker = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
      const response = await post('email-verification/confirm', { token, marker })
      if (response.status !== 204) { setState(response.status === 400 ? 'invalid' : 'unknown'); return }
    } catch { setState('unknown'); return }
    try {
      setFlow({ marker, email: await readiness(marker) })
      setState('ready')
    } catch { setState('cookie') }
  }

  async function continueSetup() {
    if (!flow || state !== 'ready') return
    setState('busy')
    try {
      setFlow({ ...flow, email: await readiness(flow.marker) })
      setState('done')
    } catch { setFlow(null); setState('cookie') }
  }

  async function readInbox() {
    if (inboxBusy) return
    const code = inboxCode
    setInboxCode('')
    setInboxBusy(true)
    setInboxError(false)
    setMessages(null)
    try {
      const response = await fetch('/administrator-setup/test-inbox', {
        credentials: 'same-origin', redirect: 'error', cache: 'no-store',
        headers: { 'X-Setup-Inbox-Code': code }, signal: AbortSignal.timeout(15_000),
      })
      if (response.status !== 200) throw new Error('Inbox unavailable')
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || !('messages' in body) || !Array.isArray(body.messages)) throw new Error('Invalid inbox')
      const next: Message[] = []
      for (const message of body.messages) {
        if (!message || typeof message !== 'object' || typeof message.email !== 'string' ||
            typeof message.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(message.token)) throw new Error('Invalid message')
        next.push({ email: message.email, token: message.token })
      }
      setMessages(next)
    } catch { setInboxError(true) } finally { setInboxBusy(false) }
  }

  return <>
    <section>
      <h2>{state === 'ready' || state === 'done' ? t.verified : token !== null ? t.confirmTitle : t.title}</h2>
      {token !== null && state === 'open' && <><p>{t.intro}</p>
        <button type="button" className="sign-in-button" onClick={() => { void confirm() }}>{t.confirm}</button></>}
      {state === 'busy' && <p role="status">{t.busy}</p>}
      {(['invalid', 'unknown', 'cookie'] as const).map(failure => state === failure && <p key={failure} role="alert">{t[failure]}</p>)}
      {flow && <><p>{t.address} <strong>{flow.email}</strong></p><p>{t.unfamiliar}</p><p>{t.lifetime}</p></>}
      {state === 'ready' && <button type="button" className="sign-in-button" onClick={() => { void continueSetup() }}>{t.continue}</button>}
      {state === 'done' && <p role="status">{t.next}</p>}
      {token === null && authorized && <><button type="button" className="sign-in-button" disabled={waiting} onClick={() => { void request() }}>{t.request}</button>
        {waiting && <p>{t.wait}</p>}{notice && <p role={notice === 'failed' ? 'alert' : 'status'}>{t[notice]}</p>}</>}
    </section>
    <aside className="local-test-tools"><details><summary>{t.tools}</summary><p>{t.help}</p>
      <label htmlFor="owner-inbox-code">{t.code}</label>
      <input id="owner-inbox-code" type="password" autoComplete="off" maxLength={64} value={inboxCode}
        onChange={event => setInboxCode(event.target.value)} />
      <button type="button" disabled={inboxBusy} onClick={() => { void readInbox() }}>{t.open}</button>
      {inboxError && <p role="alert">{t.denied}</p>}
      {messages?.length === 0 && <p>{t.empty}</p>}
      <ul>{messages?.map(message => <li key={message.token}>{message.email}: <a href={`/administrator-setup#verification=${message.token}`}
        target="_blank" rel="noopener noreferrer">{t.link}</a></li>)}</ul>
    </details></aside>
  </>
}
