import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PortalHeader } from '../auth/PortalHeader'
import type { Language } from '../auth/messages'

const copy = {
  en: {
    banner: 'Local test only. Use synthetic example.test addresses; do not enter real information.',
    title: 'Try account registration', intro: 'Enter a synthetic address to try the first step.',
    email: 'Synthetic email address', submit: 'Continue', sending: 'Submitting...',
    pending: 'Check for verification instructions',
    neutral: 'If this address is eligible, we may send verification instructions.',
    unavailable: 'This is a local test. Verification confirmation, passwords, sign-in, and recovery are not available yet.',
    different: 'Try a different address', differentHelp: 'A different address starts a separate attempt; it does not change or delete the earlier one.',
    signIn: 'Return to sign-in', invalid: 'Enter a valid synthetic address ending in @example.test.',
    failed: 'Registration is unavailable. Check that the local API is running and try again.',
    tester: 'Tester-only simulated inbox', testerHelp: 'Enter the temporary inbox code shown in the API terminal. Messages are placeholders; no links or emails are sent.',
    code: 'Temporary inbox code', openInbox: 'View simulated messages', loading: 'Loading...',
    inboxFailure: 'Cannot open the simulated inbox. Check the code and local API.',
    empty: 'No simulated messages.', placeholder: 'Verification placeholder for',
  },
  es: {
    banner: 'Solo prueba local. Usa direcciones sintéticas example.test; no ingreses información real.',
    title: 'Probar registro de cuenta', intro: 'Ingresa una dirección sintética para probar el primer paso.',
    email: 'Correo electrónico sintético', submit: 'Continuar', sending: 'Enviando...',
    pending: 'Busca instrucciones de verificación',
    neutral: 'Si esta dirección cumple los requisitos, podríamos enviar instrucciones de verificación.',
    unavailable: 'Esta es una prueba local. La confirmación, las contraseñas, el inicio de sesión y la recuperación aún no están disponibles.',
    different: 'Probar otra dirección', differentHelp: 'Una dirección diferente inicia otro intento; no cambia ni borra el anterior.',
    signIn: 'Volver al inicio de sesión', invalid: 'Ingresa una dirección sintética válida que termine en @example.test.',
    failed: 'El registro no está disponible. Verifica que la API local esté activa e inténtalo de nuevo.',
    tester: 'Buzón simulado para pruebas', testerHelp: 'Ingresa el código temporal del buzón que aparece en la terminal de la API. Los mensajes son ejemplos; no se envían enlaces ni correos.',
    code: 'Código temporal del buzón', openInbox: 'Ver mensajes simulados', loading: 'Cargando...',
    inboxFailure: 'No se puede abrir el buzón simulado. Verifica el código y la API local.',
    empty: 'No hay mensajes simulados.', placeholder: 'Ejemplo de verificación para',
  },
} as const

interface Notice {
  email: string
  type: 'verification-placeholder'
}

function isNotice(value: unknown): value is Notice {
  return !!value && typeof value === 'object' && 'email' in value && typeof value.email === 'string' &&
    'type' in value && value.type === 'verification-placeholder'
}

export function RegistrationPage({ onBack }: { onBack: () => void }) {
  const [language, setLanguage] = useState<Language>('en')
  const [email, setEmail] = useState('user@example.test')
  const [pending, setPending] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<'' | 'invalid' | 'failed'>('')
  const [inboxCode, setInboxCode] = useState('')
  const [inboxLoading, setInboxLoading] = useState(false)
  const [inboxFailed, setInboxFailed] = useState(false)
  const [notices, setNotices] = useState<Notice[] | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[language]

  useEffect(() => { document.documentElement.lang = language }, [language])
  useEffect(() => { heading.current?.focus() }, [pending])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError('')
    if (email.length > 77 || !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@example\.test$/i.test(email)) {
      setError('invalid')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch('/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (response.status !== 202) throw new Error('Registration unavailable')
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || !('message' in body) || typeof body.message !== 'string' ||
          Object.keys(body).some((key) => key !== 'message')) throw new Error('Invalid registration response')
      setPending(true)
    } catch {
      setError('failed')
    } finally {
      setSubmitting(false)
    }
  }

  async function showInbox() {
    if (inboxLoading) return
    setInboxLoading(true)
    setInboxFailed(false)
    try {
      const response = await fetch('/local/inbox', { headers: { 'X-Local-Inbox-Code': inboxCode } })
      if (!response.ok) throw new Error('Inbox unavailable')
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || !('messages' in body) || !Array.isArray(body.messages) ||
          !body.messages.every(isNotice)) throw new Error('Invalid inbox response')
      setNotices(body.messages)
    } catch {
      setNotices(null)
      setInboxFailed(true)
    } finally {
      setInboxLoading(false)
    }
  }

  return (
    <div className="portal">
      <PortalHeader language={language} onLanguageChange={setLanguage} />
      <main className="portal-main">
        <article className="sign-in-card">
          <p className="availability-notice">{t.banner}</p>
          <div className="sign-in-card__heading">
            <h1 ref={heading} tabIndex={-1}>{pending ? t.pending : t.title}</h1>
            <p>{pending ? t.neutral : t.intro}</p>
          </div>
          {pending ? (
            <>
              <p>{t.unavailable}</p>
              <p>{t.differentHelp}</p>
              <button className="registration-link" type="button" onClick={() => { setPending(false); setError('') }}>{t.different}</button>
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
          <button className="registration-link" type="button" onClick={onBack}>{t.signIn}</button>
          <details className="tester-inbox">
            <summary>{t.tester}</summary>
            <p>{t.testerHelp}</p>
            <label htmlFor="inbox-code">{t.code}</label>
            <input id="inbox-code" type="text" autoComplete="off" value={inboxCode} onChange={(event) => setInboxCode(event.target.value)} />
            <button type="button" className="registration-link" disabled={inboxLoading} onClick={() => { void showInbox() }}>{inboxLoading ? t.loading : t.openInbox}</button>
            {inboxFailed && <p className="registration-error" role="alert">{t.inboxFailure}</p>}
            {notices && (notices.length === 0 ? <p>{t.empty}</p> : <ul>{notices.map((notice, index) => <li key={`${notice.email}-${index}`}>{t.placeholder} {notice.email}</li>)}</ul>)}
          </details>
        </article>
      </main>
    </div>
  )
}
