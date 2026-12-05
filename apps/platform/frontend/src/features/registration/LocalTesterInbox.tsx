import { useState } from 'react'
import type { Language } from '../auth/messages'

const copy = {
  en: {
    banner: 'Local test only. Use synthetic example.test addresses; do not enter real information.',
    tester: 'Tester-only simulated inbox',
    help: 'Enter the temporary inbox code shown in the API terminal. Messages are placeholders; no links or emails are sent.',
    code: 'Temporary inbox code', open: 'View simulated messages', loading: 'Loading...',
    failure: 'Cannot open the simulated inbox. Check the code and local API.',
    empty: 'No simulated messages.', placeholder: 'Verification placeholder for',
  },
  es: {
    banner: 'Solo prueba local. Usa direcciones sintéticas example.test; no ingreses información real.',
    tester: 'Buzón simulado para pruebas',
    help: 'Ingresa el código temporal del buzón que aparece en la terminal de la API. Los mensajes son ejemplos; no se envían enlaces ni correos.',
    code: 'Código temporal del buzón', open: 'Ver mensajes simulados', loading: 'Cargando...',
    failure: 'No se puede abrir el buzón simulado. Verifica el código y la API local.',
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

export function LocalTestBanner({ language }: { language: Language }) {
  return <p className="availability-notice local-test-banner">{copy[language].banner}</p>
}

export function LocalTesterInbox({ language }: { language: Language }) {
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [notices, setNotices] = useState<Notice[] | null>(null)
  const t = copy[language]

  async function showInbox() {
    if (loading) return
    setLoading(true)
    setFailed(false)
    try {
      const response = await fetch('/local/inbox', { headers: { 'X-Local-Inbox-Code': code } })
      if (!response.ok) throw new Error('Inbox unavailable')
      const body: unknown = await response.json()
      if (!body || typeof body !== 'object' || !('messages' in body) || !Array.isArray(body.messages) ||
          !body.messages.every(isNotice)) throw new Error('Invalid inbox response')
      setNotices(body.messages)
    } catch {
      setNotices(null)
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <aside className="local-test-tools">
      <details className="tester-inbox">
        <summary>{t.tester}</summary>
        <p>{t.help}</p>
        <label htmlFor="inbox-code">{t.code}</label>
        <input id="inbox-code" type="text" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} />
        <button type="button" className="registration-link" disabled={loading} onClick={() => { void showInbox() }}>{loading ? t.loading : t.open}</button>
        {failed && <p className="registration-error" role="alert">{t.failure}</p>}
        {notices && (notices.length === 0 ? <p>{t.empty}</p> : <ul>{notices.map((notice, index) => <li key={`${notice.email}-${index}`}>{t.placeholder} {notice.email}</li>)}</ul>)}
      </details>
    </aside>
  )
}
