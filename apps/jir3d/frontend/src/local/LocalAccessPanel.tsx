import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { AccessState, Language } from '../AccessScreen'

const messages = {
  en: {
    title: 'Local tester controls',
    warning: 'Fictional users only. Do not enter real information.',
    code: 'Temporary tester code',
    codeHelp: 'Enter the code printed by the local API in your terminal.',
    unlock: 'Enable tester controls',
    users: 'Fictional users',
    userHelp: 'User A starts with JIR3D access. User B starts without it.',
    member: 'Check user A',
    guest: 'Check user B',
    grant: 'User A’s simulated JIR3D grant',
    present: 'Last observed grant: present.',
    absent: 'Last observed grant: absent.',
    revoke: 'Remove access',
    restore: 'Restore access',
    changed: 'Grant changed. Check a user again to see the result.',
    failure: 'The test request failed. Check the code and local API, then try again.',
  },
  es: {
    title: 'Controles de prueba local',
    warning: 'Solo usuarios ficticios. No ingreses información real.',
    code: 'Código temporal de prueba',
    codeHelp: 'Ingresa el código que muestra la API local en la terminal.',
    unlock: 'Activar controles de prueba',
    users: 'Usuarios ficticios',
    userHelp: 'El usuario A comienza con acceso a JIR3D. El usuario B comienza sin acceso.',
    member: 'Comprobar usuario A',
    guest: 'Comprobar usuario B',
    grant: 'Permiso simulado de JIR3D del usuario A',
    present: 'Último permiso observado: presente.',
    absent: 'Último permiso observado: ausente.',
    revoke: 'Retirar acceso',
    restore: 'Restaurar acceso',
    changed: 'Permiso cambiado. Comprueba de nuevo a un usuario para ver el resultado.',
    failure: 'La solicitud de prueba falló. Revisa el código y la API local, e inténtalo de nuevo.',
  },
} as const

async function request(code: string, body: object): Promise<Record<string, unknown>> {
  const response = await fetch('/local-access/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walkthrough-Code': code },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('Local access request failed')
  const value: unknown = await response.json()
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid local response')
  return value as Record<string, unknown>
}

export default function LocalAccessPanel({ language, onAccessChange }: {
  language: Language
  onAccessChange: (state: AccessState) => void
}) {
  const copy = messages[language]
  const [code, setCode] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [grant, setGrant] = useState<boolean | undefined>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [changed, setChanged] = useState(false)
  const pending = useRef(false)
  const firstUser = useRef<HTMLButtonElement>(null)
  const initialFocusSet = useRef(false)

  useEffect(() => {
    if (unlocked && !busy && !initialFocusSet.current) {
      firstUser.current?.focus()
      initialFocusSet.current = true
    }
  }, [unlocked, busy])

  async function run(action: 'status' | 'check' | 'revoke' | 'restore', fixture?: 'member' | 'guest') {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setFailed(false)
    setChanged(false)
    if (action !== 'status') onAccessChange('pending')
    try {
      const data = await request(code, fixture ? { action, fixture } : { action })
      if (action === 'check') {
        if (data.status === 'allowed') onAccessChange('allowed')
        else if (data.status === 'access-denied') onAccessChange('denied')
        else if (data.status === 'invalid-session' || data.status === 'revoked' || data.status === 'expired' ||
          data.status === 'account-disabled' || data.status === 'email-unverified' || data.status === 'mfa-required') onAccessChange('unavailable')
        else throw new Error('Invalid access result')
      } else {
        if (data.status !== action || typeof data.granted !== 'boolean') throw new Error('Invalid grant result')
        setGrant(data.granted)
        if (action === 'status') setUnlocked(true)
        else setChanged(true)
      }
    } catch {
      setFailed(true)
      if (action !== 'status') onAccessChange('unavailable')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void run('status')
  }

  return (
    <aside className="tester-panel" aria-labelledby="tester-heading">
      <h2 id="tester-heading">{copy.title}</h2>
      <p>{copy.warning}</p>
      {!unlocked ? (
        <form onSubmit={submit}>
          <label htmlFor="tester-code">{copy.code}</label>
          <p id="tester-code-help">{copy.codeHelp}</p>
          <input id="tester-code" value={code} onChange={(event) => setCode(event.target.value)} aria-describedby="tester-code-help" autoComplete="off" spellCheck={false} required />
          <button type="submit" disabled={busy}>{copy.unlock}</button>
        </form>
      ) : (
        <>
          <h3>{copy.users}</h3>
          <p>{copy.userHelp}</p>
          <div className="tester-actions">
            <button type="button" ref={firstUser} disabled={busy} onClick={() => { void run('check', 'member') }}>{copy.member}</button>
            <button type="button" disabled={busy} onClick={() => { void run('check', 'guest') }}>{copy.guest}</button>
          </div>
          <h3>{copy.grant}</h3>
          <p>{grant ? copy.present : copy.absent}</p>
          <div className="tester-actions">
            <button type="button" disabled={busy} onClick={() => { void run('revoke') }}>{copy.revoke}</button>
            <button type="button" disabled={busy} onClick={() => { void run('restore') }}>{copy.restore}</button>
          </div>
          {changed && <p role="status">{copy.changed}</p>}
        </>
      )}
      {failed && <p className="tester-error" role="alert">{copy.failure}</p>}
    </aside>
  )
}
