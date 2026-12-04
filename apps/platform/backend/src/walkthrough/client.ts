type Language = 'en' | 'es'
type Screen = 'access' | 'start' | 'pending' | 'inbox' | 'confirm' | 'verified' | 'setup' | 'completed' | 'badLink'
type Message = { kind: 'verification' | 'restart'; token: string; expiresAt: number }
type Result = { status?: string; messages?: Message[]; offsetMs?: number }

const translations = {
  en: {
    brand: 'Rivera Ideas · Local walkthrough', language: 'Language', banner: 'SIMULATION ONLY — no real accounts, email, names, or passwords. Do not enter real information.',
    access: 'Open the walkthrough', accessHelp: 'Paste the temporary access code shown in the terminal where you started this tool.', code: 'Temporary access code', open: 'Open walkthrough',
    start: 'Simulate registration', address: 'Synthetic email address', addressHelp: 'Use only an address ending in @example.test.', submit: 'Continue',
    pending: 'Check the simulated inbox', pendingText: 'If this address is eligible, a simulated message may be available. No email was sent. Wait at least 60 seconds between verification requests; another limit may apply.',
    resend: 'Request another verification message', restart: 'Request a setup restart', inbox: 'Open simulated inbox', another: 'Start with another address',
    inboxTitle: 'Tester-only simulated inbox', inboxHelp: 'These messages exist only in this local simulation.', noMessages: 'No simulated messages for this address.',
    verificationMessage: 'Verification message', restartMessage: 'Setup restart message', expires: 'Simulated expiry', openMessage: 'Open', back: 'Back',
    confirmVerification: 'Confirm the simulated email', confirmRestart: 'Confirm the simulated restart', confirmHelp: 'Opening this message did not confirm or consume it.', confirm: 'Confirm',
    verified: 'Simulated email confirmed', verifiedText: 'The setup permission is already running and expires after 15 minutes. Continue does not extend it.',
    setup: 'Simulated initial setup', setupText: 'Name collection and password entry are not implemented. This action does not create a real account or sign you in.',
    complete: 'Simulate completion', completed: 'Simulation completed', completedText: 'No password was created and you are not signed in. Real sign-in is unavailable.',
    badLink: 'This simulated link is invalid, used, or expired', badLinkText: 'Return to the pending screen to request another simulated message.',
    expired: 'The simulated setup permission is invalid or expired. Request a setup restart.', neutral: 'If this address is eligible, a simulated message may be available. No email was sent.',
    tools: 'Tester controls', toolsHelp: 'Time adjustments affect this simulation only. Clearing state removes all simulated addresses and messages in this run.',
    time: 'Simulated time advanced by', minutes: 'minutes', plus1: 'Advance 1 minute', plus15: 'Advance 15 minutes', plusDay: 'Advance 24 hours',
    clear: 'Clear all simulation data', clearConfirm: 'Clear all simulated accounts and messages in this walkthrough?',
    invalidAddress: 'Enter a synthetic address ending in @example.test.', failure: 'The operation failed. Check the access code and terminal, then try again.',
  },
  es: {
    brand: 'Rivera Ideas · Recorrido local', language: 'Idioma', banner: 'SOLO SIMULACIÓN — sin cuentas, correos, nombres ni contraseñas reales. No ingreses información real.',
    access: 'Abrir el recorrido', accessHelp: 'Pega el código de acceso temporal que aparece en la terminal donde iniciaste esta herramienta.', code: 'Código de acceso temporal', open: 'Abrir recorrido',
    start: 'Simular registro', address: 'Correo electrónico sintético', addressHelp: 'Usa solo una dirección que termine en @example.test.', submit: 'Continuar',
    pending: 'Revisa el buzón simulado', pendingText: 'Si esta dirección cumple los requisitos, puede haber un mensaje simulado. No se envió ningún correo. Espera al menos 60 segundos entre solicitudes de verificación; podría aplicarse otro límite.',
    resend: 'Solicitar otro mensaje de verificación', restart: 'Solicitar reinicio de configuración', inbox: 'Abrir buzón simulado', another: 'Comenzar con otra dirección',
    inboxTitle: 'Buzón simulado para pruebas', inboxHelp: 'Estos mensajes solo existen en esta simulación local.', noMessages: 'No hay mensajes simulados para esta dirección.',
    verificationMessage: 'Mensaje de verificación', restartMessage: 'Mensaje de reinicio de configuración', expires: 'Vencimiento simulado', openMessage: 'Abrir', back: 'Volver',
    confirmVerification: 'Confirmar el correo simulado', confirmRestart: 'Confirmar el reinicio simulado', confirmHelp: 'Abrir este mensaje no lo confirmó ni lo utilizó.', confirm: 'Confirmar',
    verified: 'Correo simulado confirmado', verifiedText: 'El permiso de configuración ya está activo y vence después de 15 minutos. Continuar no lo extiende.',
    setup: 'Configuración inicial simulada', setupText: 'La captura de nombre y contraseña no está implementada. Esta acción no crea una cuenta real ni inicia sesión.',
    complete: 'Simular finalización', completed: 'Simulación terminada', completedText: 'No se creó una contraseña y no has iniciado sesión. El inicio de sesión real no está disponible.',
    badLink: 'Este enlace simulado es inválido, ya se usó o venció', badLinkText: 'Regresa a la pantalla pendiente para solicitar otro mensaje simulado.',
    expired: 'El permiso de configuración simulado es inválido o venció. Solicita un reinicio de configuración.', neutral: 'Si esta dirección cumple los requisitos, puede haber un mensaje simulado. No se envió ningún correo.',
    tools: 'Controles de prueba', toolsHelp: 'Los ajustes de tiempo afectan solo esta simulación. Borrar los datos elimina todas las direcciones y mensajes simulados de esta ejecución.',
    time: 'Tiempo simulado adelantado', minutes: 'minutos', plus1: 'Adelantar 1 minuto', plus15: 'Adelantar 15 minutos', plusDay: 'Adelantar 24 horas',
    clear: 'Borrar todos los datos simulados', clearConfirm: '¿Borrar todas las cuentas y mensajes simulados de este recorrido?',
    invalidAddress: 'Ingresa una dirección sintética que termine en @example.test.', failure: 'La operación falló. Revisa el código de acceso y la terminal e inténtalo de nuevo.',
  },
} as const

const app = document.querySelector<HTMLElement>('#app')
if (!app) throw new Error('Walkthrough root not found')
const root: HTMLElement = app
let language: Language = 'en'
let screen: Screen = 'access'
let email = 'user@example.test'
let accessCode = ''
let selected: Message | undefined
let messages: Message[] = []
let offsetMs = 0
let notice: '' | 'neutral' | 'expired' = ''
let error: '' | 'invalidAddress' | 'failure' = ''
let inboxReturn: Screen = 'pending'
let busy = false

function node<K extends keyof HTMLElementTagNameMap>(tag: K, content?: string, className?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (content !== undefined) element.textContent = content
  if (className) element.className = className
  return element
}

function button(label: string, handler: () => void | Promise<void>, primary = false, preserveError = false): HTMLButtonElement {
  const element = node('button', label, primary ? 'primary' : undefined)
  element.type = 'button'
  element.addEventListener('click', () => { void run(handler, preserveError) })
  return element
}

async function request(action: string, data: object = {}): Promise<Result> {
  const response = await fetch('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walkthrough-Code': accessCode },
    body: JSON.stringify({ action, ...data }),
  })
  if (!response.ok) throw new Error('Walkthrough request failed')
  const result: unknown = await response.json()
  if (!result || typeof result !== 'object') throw new Error('Invalid walkthrough response')
  if (action === 'inbox') {
    if (!('messages' in result) || !Array.isArray(result.messages) || !result.messages.every(isMessage) ||
        !('offsetMs' in result) || typeof result.offsetMs !== 'number' || !Number.isSafeInteger(result.offsetMs)) {
      throw new Error('Invalid walkthrough inbox')
    }
    return { messages: result.messages, offsetMs: result.offsetMs }
  }
  if (action === 'advance') {
    if (!('offsetMs' in result) || typeof result.offsetMs !== 'number' || !Number.isSafeInteger(result.offsetMs)) {
      throw new Error('Invalid walkthrough clock')
    }
    return { offsetMs: result.offsetMs }
  }
  const expected: Record<string, string[]> = {
    register: ['neutral'], resend: ['neutral'], restart: ['neutral'], reset: ['reset'],
    inspect: ['valid', 'invalid', 'expired'], confirm: ['verified', 'ready', 'invalid', 'expired'],
    complete: ['completed', 'invalid', 'expired'],
  }
  if (!('status' in result) || typeof result.status !== 'string' || !expected[action]?.includes(result.status)) {
    throw new Error('Invalid walkthrough status')
  }
  return { status: result.status }
}

function isMessage(value: unknown): value is Message {
  return !!value && typeof value === 'object' && 'kind' in value && (value.kind === 'verification' || value.kind === 'restart') &&
    'token' in value && typeof value.token === 'string' && 'expiresAt' in value &&
    typeof value.expiresAt === 'number' && Number.isSafeInteger(value.expiresAt)
}

async function run(handler: () => void | Promise<void>, preserveError: boolean): Promise<void> {
  if (busy) return
  busy = true
  if (!preserveError) error = ''
  root.querySelectorAll('button').forEach((item) => { item.disabled = true })
  try {
    await handler()
  } catch {
    error = 'failure'
  } finally {
    busy = false
    render()
  }
}

async function showInbox(from: Screen): Promise<void> {
  const result = await request('inbox', { email })
  if (!result.messages || result.offsetMs === undefined) throw new Error('Invalid walkthrough inbox')
  messages = result.messages
  offsetMs = result.offsetMs
  inboxReturn = from
  screen = 'inbox'
  notice = ''
}

function render(): void {
  const t = translations[language]
  document.documentElement.lang = language
  root.replaceChildren()
  const header = node('header', undefined, 'header')
  header.append(node('strong', t.brand))
  const languages = node('div', undefined, 'languages')
  languages.setAttribute('role', 'group')
  languages.setAttribute('aria-label', t.language)
  for (const value of ['en', 'es'] as const) {
    const option = button(value.toUpperCase(), () => { language = value }, false, true)
    option.setAttribute('lang', value)
    option.setAttribute('aria-pressed', String(language === value))
    languages.append(option)
  }
  header.append(languages)
  const layout = node('div', undefined, 'layout')
  const banner = node('p', t.banner, 'notice')
  layout.append(banner)
  const card = node('section', undefined, 'card')
  const title = node('h1')
  title.tabIndex = -1
  card.append(title)
  if (error) {
    const alert = node('p', t[error], 'error')
    alert.setAttribute('role', 'alert')
    card.append(alert)
  }
  if (notice) {
    const status = node('p', t[notice])
    status.setAttribute('role', 'status')
    card.append(status)
  }
  const actions = node('div', undefined, 'actions')
  const add = (label: string, handler: () => void | Promise<void>, primary = false) => actions.append(button(label, handler, primary))
  const field = (labelText: string, value: string, change: (value: string) => void, id: string) => {
    const label = node('label', labelText)
    label.htmlFor = id
    const input = node('input')
    input.id = id
    input.type = 'text'
    input.autocomplete = 'off'
    input.value = value
    input.addEventListener('input', () => change(input.value))
    card.append(label, input)
  }

  if (screen === 'access') {
    title.textContent = t.access
    card.append(node('p', t.accessHelp))
    field(t.code, accessCode, (value) => { accessCode = value }, 'access-code')
    add(t.open, async () => {
      const result = await request('inbox', { email })
      if (result.offsetMs === undefined) throw new Error('Invalid walkthrough inbox')
      offsetMs = result.offsetMs
      screen = 'start'
    }, true)
  } else if (screen === 'start') {
    title.textContent = t.start
    card.append(node('p', t.addressHelp))
    field(t.address, email, (value) => { email = value }, 'synthetic-email')
    add(t.submit, async () => {
      if (!/^[^\s@]+@example\.test$/i.test(email) || email.length > 254) { error = 'invalidAddress'; return }
      email = email.toLowerCase()
      await request('register', { email })
      notice = ''
      screen = 'pending'
    }, true)
  } else if (screen === 'pending') {
    title.textContent = t.pending
    card.append(node('p', t.pendingText), node('p', email))
    add(t.inbox, () => showInbox('pending'), true)
    add(t.resend, async () => { await request('resend', { email }); notice = 'neutral' })
    add(t.restart, async () => { await request('restart', { email }); notice = 'neutral' })
    add(t.another, () => { notice = ''; screen = 'start' })
  } else if (screen === 'inbox') {
    title.textContent = t.inboxTitle
    card.append(node('p', t.inboxHelp), node('p', email))
    if (messages.length === 0) card.append(node('p', t.noMessages))
    const list = node('ul')
    for (const message of messages) {
      const item = node('li')
      const name = message.kind === 'verification' ? t.verificationMessage : t.restartMessage
      item.append(node('strong', name), node('p', `${t.expires}: ${new Date(message.expiresAt).toLocaleString(language)}`, 'time'))
      item.append(button(t.openMessage, async () => {
        const result = await request('inspect', { email, kind: message.kind, token: message.token })
        selected = message
        screen = result.status === 'valid' ? 'confirm' : 'badLink'
      }))
      list.append(item)
    }
    card.append(list)
    add(t.back, () => { screen = inboxReturn })
  } else if (screen === 'confirm' && selected) {
    title.textContent = selected.kind === 'verification' ? t.confirmVerification : t.confirmRestart
    card.append(node('p', t.confirmHelp))
    add(t.confirm, async () => {
      const result = await request('confirm', { email, kind: selected?.kind, token: selected?.token })
      screen = result.status === 'verified' ? 'verified' : result.status === 'ready' ? 'setup' : 'badLink'
    }, true)
    add(t.back, () => showInbox(inboxReturn))
  } else if (screen === 'verified') {
    title.textContent = t.verified
    card.append(node('p', t.verifiedText))
    add(t.submit, () => { screen = 'setup' }, true)
  } else if (screen === 'setup') {
    title.textContent = t.setup
    card.append(node('p', t.setupText))
    add(t.complete, async () => {
      const result = await request('complete', { email })
      if (result.status === 'completed') { notice = ''; screen = 'completed' } else { notice = 'expired' }
    }, true)
    add(t.restart, async () => { await request('restart', { email }); notice = 'neutral' })
    add(t.inbox, () => showInbox('setup'))
    add(t.another, () => { notice = ''; screen = 'start' })
  } else if (screen === 'completed') {
    title.textContent = t.completed
    card.append(node('p', t.completedText))
    add(t.another, () => { notice = ''; screen = 'start' })
  } else {
    title.textContent = t.badLink
    card.append(node('p', t.badLinkText))
    add(t.back, () => { screen = 'pending' })
  }
  card.append(actions)
  layout.append(card)

  if (screen !== 'access') {
    const tools = node('section', undefined, 'tools')
    tools.append(node('h2', t.tools), node('p', t.toolsHelp), node('p', `${t.time}: ${offsetMs / 60_000} ${t.minutes}`, 'time'))
    const controls = node('div', undefined, 'actions')
    for (const [label, minutes] of [[t.plus1, 1], [t.plus15, 15], [t.plusDay, 1440]] as const) {
      controls.append(button(label, async () => {
        const result = await request('advance', { minutes })
        if (result.offsetMs === undefined) throw new Error('Invalid walkthrough clock')
        offsetMs = result.offsetMs
      }))
    }
    controls.append(button(t.clear, async () => {
      if (!window.confirm(t.clearConfirm)) return
      await request('reset')
      email = 'user@example.test'
      messages = []
      selected = undefined
      offsetMs = 0
      notice = ''
      screen = 'start'
    }))
    tools.append(controls)
    layout.append(tools)
  }
  root.append(header, layout)
  title.focus()
}

render()
export {}
