import { useEffect, useState, type FormEvent } from 'react'
import type { Language } from './messages'

const copy = {
  en: {
    title: 'Verify the owner email', confirmTitle: 'Confirm your email', verified: 'Email verified',
    intro: 'Opening this link does not change your account. Confirm only if you requested it.',
    request: 'Request verification email', confirm: 'Confirm email', continue: 'Continue', busy: 'Working...',
    wait: 'Wait 60 seconds before requesting again.',
    requested: 'If this account needs verification, a message may be available in the test inbox. No real email is sent.',
    invalid: 'This link is invalid, expired or already used.',
    unknown: 'The result could not be determined. Do not repeat confirmation or password submission automatically. Request a setup email if needed; sign-in remains unavailable.',
    cookie: 'Browser setup permission or current owner authorization is unavailable. Do not reuse a confirmed link. Request a setup email if needed; owner authorization must be renewed privately.',
    failed: 'The request could not be confirmed. No delivery or verification success is claimed.',
    next: 'The fictional profile and initial password are saved. Authenticator and recovery-code enrollment are not connected yet. You are not signed in.',
    lifetime: 'This initial-password-only permission lasts 15 minutes from confirmation. It does not extend owner authorization.',
    address: 'Verified address:', unfamiliar: 'Stop if this address is unfamiliar.',
    tools: 'Developer test inbox', code: 'Private inbox code', open: 'Read test inbox',
    help: 'Use SETUP_ADMIN_INBOX_CODE from the private backend .env.setup-owner-inbox file. Never share it.',
    denied: 'The test inbox could not be read. Check the separate private inbox code.',
    empty: 'No simulated messages in this process. Restarting clears the inbox, not the database.',
    link: 'Open verification link',
    setupLink: 'Open setup link', setupTitle: 'Confirm initial setup', setupConfirm: 'Confirm setup link',
    setupIntro: 'Opening this link does not consume it. Confirm to restart unfinished initial password setup, not reset an existing password.',
    setupReady: 'Initial setup ready', saved: 'Initial password saved', form: 'Fictional profile and password',
    given: 'Given name(s)', first: 'First last name', second: 'Second last name (optional)', password: 'Fictional test password',
    save: 'Save initial password', fixtures: 'Test values only: Alex / Sample / Example (or leave the second last name empty). Password: local test password. Never use these as real credentials.',
    blocked: 'This test password is blocked. Use the documented allowed fictional password. This request did not consume your permission.',
    invalidInput: 'Use only the documented fictional names and password.',
    retry: 'Password preparation is busy or unavailable. No success is claimed. You may submit manually while your permission remains valid.',
    ownerHint: 'Saving also requires current owner authorization in this browser. Email recovery never renews its 30-minute deadline.',
    ownerLink: 'Open owner authorization in another tab',
    restartTitle: 'Restart unfinished setup', restartEmail: 'Synthetic account email', restart: 'Request setup email',
    restartHelp: 'Use only the designated example.test address. Reloading loses the page marker; a new setup link can restore this limited permission, not owner authority or an existing password.',
    restartRequested: 'If this account needs initial setup, a message may be available in the test inbox. No real email is sent.',
  },
  es: {
    title: 'Verifica el correo del propietario', confirmTitle: 'Confirma tu correo', verified: 'Correo verificado',
    intro: 'Abrir este enlace no cambia tu cuenta. Confirma solo si lo solicitaste.',
    request: 'Solicitar correo de verificación', confirm: 'Confirmar correo', continue: 'Continuar', busy: 'Procesando...',
    wait: 'Espera 60 segundos antes de volver a solicitarlo.',
    requested: 'Si esta cuenta requiere verificación, puede haber un mensaje en el buzón de prueba. No se envía correo real.',
    invalid: 'Este enlace no es válido, venció o ya fue utilizado.',
    unknown: 'No pudimos determinar el resultado. No repitas automáticamente la confirmación ni el envío de contraseña. Solicita un correo de configuración si hace falta; el inicio de sesión sigue deshabilitado.',
    cookie: 'El permiso del navegador o la autorización actual del propietario no están disponibles. No reutilices un enlace confirmado. Solicita un correo de configuración si hace falta; la autorización se renueva en privado.',
    failed: 'No se pudo confirmar la solicitud. No se afirma entrega ni verificación exitosa.',
    next: 'Se guardaron el perfil ficticio y la contraseña inicial. El autenticador y el código de recuperación aún no están conectados. No has iniciado sesión.',
    lifetime: 'Este permiso exclusivo para la contraseña inicial dura 15 minutos desde la confirmación. No extiende la autorización del propietario.',
    address: 'Correo verificado:', unfamiliar: 'Detente si no reconoces esta dirección.',
    tools: 'Buzón de prueba para desarrollo', code: 'Código privado del buzón', open: 'Leer buzón de prueba',
    help: 'Usa SETUP_ADMIN_INBOX_CODE del archivo privado .env.setup-owner-inbox del backend. Nunca lo compartas.',
    denied: 'No se pudo leer el buzón de prueba. Comprueba su código privado independiente.',
    empty: 'No hay mensajes simulados en este proceso. Reiniciar borra el buzón, no la base de datos.',
    link: 'Abrir enlace de verificación',
    setupLink: 'Abrir enlace de configuración', setupTitle: 'Confirmar configuración inicial', setupConfirm: 'Confirmar enlace de configuración',
    setupIntro: 'Abrir este enlace no lo consume. Confirma para retomar la contraseña inicial pendiente, no para restablecer una contraseña existente.',
    setupReady: 'Configuración inicial lista', saved: 'Contraseña inicial guardada', form: 'Perfil y contraseña ficticios',
    given: 'Nombre(s)', first: 'Primer apellido', second: 'Segundo apellido (opcional)', password: 'Contraseña ficticia de prueba',
    save: 'Guardar contraseña inicial', fixtures: 'Solo valores ficticios: Alex / Sample / Example (o deja vacío el segundo apellido). Contraseña: local test password. Nunca los uses como credenciales reales.',
    blocked: 'Esta contraseña de prueba está bloqueada. Usa la contraseña ficticia permitida y documentada. Esta solicitud no consumió tu permiso.',
    invalidInput: 'Usa solo los nombres y la contraseña ficticios documentados.',
    retry: 'La preparación de contraseña está ocupada o no disponible. No se afirma éxito. Puedes enviar manualmente mientras tu permiso siga vigente.',
    ownerHint: 'Guardar también requiere autorización vigente del propietario en este navegador. La recuperación por correo nunca renueva su plazo de 30 minutos.',
    ownerLink: 'Abrir autorización del propietario en otra pestaña',
    restartTitle: 'Retomar configuración pendiente', restartEmail: 'Correo de cuenta ficticia', restart: 'Solicitar correo de configuración',
    restartHelp: 'Usa solo la dirección designada example.test. Recargar pierde el marcador; un nuevo enlace restaura el permiso limitado, no la autorización del propietario ni una contraseña existente.',
    restartRequested: 'Si esta cuenta requiere configuración inicial, puede haber un mensaje en el buzón de prueba. No se envía correo real.',
  },
} as const
type State = 'open' | 'busy' | 'ready' | 'form' | 'done' | 'invalid' | 'unknown' | 'cookie'
type Message = { email: string; token: string; type: 'verification' | 'setup' }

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

export function OwnerEmailVerification({ token, kind = 'verification', language, authorized, accountComplete = false, onPasswordEstablished }: {
  token: string | null; kind?: 'verification' | 'setup'; language: Language; authorized: boolean
  accountComplete?: boolean; onPasswordEstablished?: () => void
}) {
  const [state, setState] = useState<State>('open')
  const [flow, setFlow] = useState<{ marker: string; email: string } | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [notice, setNotice] = useState<'' | 'requested' | 'failed'>('')
  const [inboxCode, setInboxCode] = useState('')
  const [inboxBusy, setInboxBusy] = useState(false)
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [inboxError, setInboxError] = useState(false)
  const [restartEmail, setRestartEmail] = useState('')
  const [restartWaiting, setRestartWaiting] = useState(false)
  const [restartNotice, setRestartNotice] = useState<'' | 'restartRequested' | 'failed'>('')
  const [profile, setProfile] = useState({ givenNames: '', firstLastName: '', secondLastName: '', password: '' })
  const [passwordNotice, setPasswordNotice] = useState<'' | 'blocked' | 'invalidInput' | 'retry'>('')
  const t = copy[language]
  const completed = state === 'done' || (accountComplete && token === null)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setWaiting(false), 60_000)
    return () => clearTimeout(timer)
  }, [waiting])
  useEffect(() => {
    if (!restartWaiting) return
    const timer = setTimeout(() => setRestartWaiting(false), 60_000)
    return () => clearTimeout(timer)
  }, [restartWaiting])

  async function requestRestart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (restartWaiting) return
    setRestartWaiting(true)
    setRestartNotice('')
    try {
      const response = await post('initial-password/restart/request', { email: restartEmail })
      setRestartNotice(response.status === 202 ? 'restartRequested' : 'failed')
    } catch { setRestartNotice('failed') }
  }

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
      const response = await post(kind === 'verification' ? 'email-verification/confirm' : 'initial-password/restart/confirm', { token, marker })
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
      setState('form')
    } catch { setFlow(null); setState('cookie') }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!flow || state !== 'form') return
    setState('busy')
    setPasswordNotice('')
    const submitted = { ...profile, marker: flow.marker }
    setProfile({ ...profile, password: '' })
    try {
      const response = await post('initial-password/complete', submitted)
      if (response.status === 204) {
        setFlow(null)
        setState('done')
        onPasswordEstablished?.()
        return
      }
      if (response.status === 403) { setFlow(null); setState('cookie'); return }
      if ([400, 422, 429].includes(response.status)) {
        setPasswordNotice(response.status === 400 ? 'invalidInput' : response.status === 422 ? 'blocked' : 'retry')
        setState('form')
        return
      }
      if (response.status === 503) {
        const body: unknown = await response.json()
        if (body && typeof body === 'object' && 'code' in body &&
            (body.code === 'password-check-unavailable' || body.code === 'hash-unavailable')) {
          setPasswordNotice('retry')
          setState('form')
          return
        }
      }
      setFlow(null)
      setState('unknown')
    } catch { setFlow(null); setState('unknown') }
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
            typeof message.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(message.token) ||
            (message.type !== 'verification' && message.type !== 'setup')) throw new Error('Invalid message')
        next.push({ email: message.email, token: message.token, type: message.type })
      }
      setMessages(next)
    } catch { setInboxError(true) } finally { setInboxBusy(false) }
  }

  return <>
    <section>
      <h2>{completed ? t.saved : state === 'ready' || state === 'form' ? kind === 'verification' ? t.verified : t.setupReady
        : token !== null ? kind === 'verification' ? t.confirmTitle : t.setupTitle : t.title}</h2>
      {token !== null && state === 'open' && <><p>{kind === 'verification' ? t.intro : t.setupIntro}</p>
        <button type="button" className="sign-in-button" onClick={() => { void confirm() }}>{kind === 'verification' ? t.confirm : t.setupConfirm}</button></>}
      {state === 'busy' && <p role="status">{t.busy}</p>}
      {(['invalid', 'unknown', 'cookie'] as const).map(failure => state === failure && <p key={failure} role="alert">{t[failure]}</p>)}
      {flow && <><p>{t.address} <strong>{flow.email}</strong></p><p>{t.unfamiliar}</p><p>{t.lifetime}</p></>}
      {state === 'ready' && <button type="button" className="sign-in-button" onClick={() => { void continueSetup() }}>{t.continue}</button>}
      {state === 'form' && <form className="sign-in-form" onSubmit={event => { void savePassword(event) }}>
        <h3>{t.form}</h3><p>{t.fixtures}</p><p>{t.ownerHint} <a href="/administrator-setup" target="_blank" rel="noopener noreferrer">{t.ownerLink}</a></p>
        {(['givenNames', 'firstLastName', 'secondLastName', 'password'] as const).map(field => <div className="field" key={field}>
          <label htmlFor={`owner-${field}`}>{field === 'givenNames' ? t.given : field === 'firstLastName' ? t.first : field === 'secondLastName' ? t.second : t.password}</label>
          <div className="field__input"><input id={`owner-${field}`} className="registration-email"
            type={field === 'password' ? 'password' : 'text'} autoComplete={field === 'password' ? 'new-password' : 'off'}
            required={field !== 'secondLastName'} maxLength={field === 'password' ? 128 : 64}
            value={profile[field]} onChange={event => setProfile({ ...profile, [field]: event.target.value })} /></div>
        </div>)}
        {passwordNotice && <p role="alert">{t[passwordNotice]}</p>}
        <button type="submit" className="sign-in-button">{t.save}</button>
      </form>}
      {completed && <p role="status">{t.next}</p>}
      {token === null && authorized && !accountComplete && <><button type="button" className="sign-in-button" disabled={waiting} onClick={() => { void request() }}>{t.request}</button>
        {waiting && <p>{t.wait}</p>}{notice && <p role={notice === 'failed' ? 'alert' : 'status'}>{t[notice]}</p>}</>}
    </section>
    <section>
      <details><summary>{t.restartTitle}</summary><p>{t.restartHelp}</p>
        <form className="sign-in-form" onSubmit={event => { void requestRestart(event) }}>
          <label htmlFor="owner-restart-email">{t.restartEmail}</label>
          <input id="owner-restart-email" className="registration-email" type="email" autoComplete="off"
            required maxLength={77} value={restartEmail} onChange={event => setRestartEmail(event.target.value)} />
          <button type="submit" disabled={restartWaiting}>{t.restart}</button>
          {restartWaiting && <p>{t.wait}</p>}
          {restartNotice && <p role={restartNotice === 'failed' ? 'alert' : 'status'}>{t[restartNotice]}</p>}
        </form>
      </details>
    </section>
    <aside className="local-test-tools"><details><summary>{t.tools}</summary><p>{t.help}</p>
      <label htmlFor="owner-inbox-code">{t.code}</label>
      <input id="owner-inbox-code" type="password" autoComplete="off" maxLength={64} value={inboxCode}
        onChange={event => setInboxCode(event.target.value)} />
      <button type="button" disabled={inboxBusy} onClick={() => { void readInbox() }}>{t.open}</button>
      {inboxError && <p role="alert">{t.denied}</p>}
      {messages?.length === 0 && <p>{t.empty}</p>}
      <ul>{messages?.map(message => <li key={message.token}>{message.email}: <a href={`/administrator-setup#${message.type}=${message.token}`}
        target="_blank" rel="noopener noreferrer">{message.type === 'verification' ? t.link : t.setupLink}</a></li>)}</ul>
    </details></aside>
  </>
}
