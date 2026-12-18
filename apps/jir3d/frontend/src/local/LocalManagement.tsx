import { useEffect, useState } from 'react'
import type { Language } from '../AccessScreen'
import { request } from './LocalAccessPanel'

type Printer = 'printer-a' | 'printer-b'
type Permission = 'view' | 'start' | 'pause' | 'resume' | 'cancel'
type ManagedUser = 'guest' | 'invitee'
type Managed = { fixture: ManagedUser; jir3d: boolean; permissions: string[] }
type Proposal = { action: string; fixture?: ManagedUser; printer?: Printer; permission?: Permission; expected: boolean }

const printers: Printer[] = ['printer-a', 'printer-b']
const permissions: Permission[] = ['view', 'start', 'pause', 'resume', 'cancel']
const copy = {
  en: {
    title: 'JIR3D manager assignment', manager: 'Fictional user A: JIR3D Access Manager',
    roleHelp: 'Assigning this role does not grant JIR3D access, printer access, or delegation authority.',
    authority: 'Delegation authority', authorityHelp: 'Choose which actions the manager may grant or revoke. This does not grant the manager personal printer access.',
    assign: 'Assign', remove: 'Remove', enabled: 'Assigned', disabled: 'Not assigned', review: 'Review change',
    before: 'Before', after: 'After', confirm: 'Confirm change', cancel: 'Cancel',
    management: 'JIR3D access management', help: 'Only accepted invitees appear here. Application and printer access require separate grants. No real email is sent.',
    invite: 'Invite a fictional participant', existing: 'Fictional user B (existing fixture)', newUser: 'New fictional user C',
    send: 'Send simulated invitation', sent: 'If eligible, the simulated invitation is available to the recipient.',
    noUsers: 'No accepted participants in your scope.', app: 'JIR3D application access',
    permissions: 'Fictional printer permissions', noDelegation: 'No delegation authority assigned.',
    safety: 'Permission checks only: no real printers or commands. Training, readiness, restrictions, and audit workflows are not implemented.',
    failure: 'The operation failed or your authority changed. Refresh this page and try again.',
    conflict: 'The access changed since your review. Review the current state and try again.',
    printerA: 'Fictional printer A', printerB: 'Fictional printer B',
    view: 'View status', start: 'Start', pause: 'Pause', resume: 'Resume', cancelAction: 'Cancel print',
    grant: 'Grant', revoke: 'Revoke',
    removeHelp: 'Removing this role also removes its delegation authority. Existing participant grants remain; the administrator review workflow is not implemented.',
    loading: 'Loading simulated access…',
  },
  es: {
    title: 'Asignación de gestor de JIR3D', manager: 'Usuario ficticio A: Gestor de acceso de JIR3D',
    roleHelp: 'Asignar este rol no concede acceso a JIR3D, a impresoras ni autoridad para delegar.',
    authority: 'Autoridad de delegación', authorityHelp: 'Elige las acciones que el gestor puede conceder o retirar. Esto no le concede acceso personal a impresoras.',
    assign: 'Asignar', remove: 'Retirar', enabled: 'Asignado', disabled: 'No asignado', review: 'Revisar cambio',
    before: 'Antes', after: 'Después', confirm: 'Confirmar cambio', cancel: 'Cancelar',
    management: 'Gestión de acceso de JIR3D', help: 'Solo aparecen invitados que aceptaron. El acceso a la aplicación y a impresoras requiere permisos separados. No se envían correos reales.',
    invite: 'Invitar a un participante ficticio', existing: 'Usuario ficticio B (cuenta existente)', newUser: 'Nuevo usuario ficticio C',
    send: 'Enviar invitación simulada', sent: 'Si cumple los requisitos, la invitación simulada estará disponible para el destinatario.',
    noUsers: 'No hay participantes aceptados en tu alcance.', app: 'Acceso a la aplicación JIR3D',
    permissions: 'Permisos de impresoras ficticias', noDelegation: 'No hay autoridad de delegación asignada.',
    safety: 'Solo comprobación de permisos: no hay impresoras ni comandos reales. La capacitación, evaluación, restricciones y auditoría aún no están implementadas.',
    failure: 'La operación falló o cambió tu autoridad. Actualiza esta página e inténtalo de nuevo.',
    conflict: 'El acceso cambió desde tu revisión. Revisa el estado actual e inténtalo de nuevo.',
    printerA: 'Impresora ficticia A', printerB: 'Impresora ficticia B',
    view: 'Ver estado', start: 'Iniciar', pause: 'Pausar', resume: 'Reanudar', cancelAction: 'Cancelar impresión',
    grant: 'Conceder', revoke: 'Retirar',
    removeHelp: 'Al retirar este rol también se retira su autoridad de delegación. Los permisos existentes permanecen; la revisión administrativa aún no está implementada.',
    loading: 'Cargando acceso simulado…',
  },
} as const

function readKeys(value: unknown): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string' &&
    printers.some((printer) => permissions.some((permission) => item === `${printer}:${permission}`))) ||
    new Set(value).size !== value.length) throw new Error('Invalid delegation')
  return value
}

function readManaged(value: unknown): Managed[] {
  if (!Array.isArray(value)) throw new Error('Invalid users')
  const users: Managed[] = value.map((item: unknown) => {
    if (!item || typeof item !== 'object' || !('fixture' in item) || (item.fixture !== 'guest' && item.fixture !== 'invitee') ||
      !('jir3d' in item) || typeof item.jir3d !== 'boolean' || !('permissions' in item)) throw new Error('Invalid user')
    return { fixture: item.fixture, jir3d: item.jir3d, permissions: readKeys(item.permissions) }
  })
  if (new Set(users.map((item) => item.fixture)).size !== users.length) throw new Error('Duplicate user')
  return users
}

export default function LocalManagement({ language, code, mode }: { language: Language; code: string; mode: 'admin' | 'manager' }) {
  const text = copy[language]
  const [manager, setManager] = useState(false)
  const [delegation, setDelegation] = useState<string[]>([])
  const [users, setUsers] = useState<Managed[]>([])
  const [target, setTarget] = useState<ManagedUser>('invitee')
  const [proposal, setProposal] = useState<Proposal>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'failure' | 'conflict'>()
  const [sent, setSent] = useState(false)
  const [ready, setReady] = useState(false)

  async function load() {
    const data = await request(code, { action: mode === 'admin' ? 'admin-manager-status' : 'jir3d-users' })
    if (mode === 'admin') {
      if (data.status !== 'manager-configuration' || typeof data.manager !== 'boolean') throw new Error('Invalid configuration')
      setManager(data.manager)
    } else {
      if (data.status !== 'managed-users') throw new Error('Manager access denied')
      setUsers(readManaged(data.users))
    }
    setDelegation(readKeys(data.delegation))
  }

  useEffect(() => {
    let active = true
    void request(code, { action: mode === 'admin' ? 'admin-manager-status' : 'jir3d-users' }).then((data) => {
      if (mode === 'admin') {
        if (data.status !== 'manager-configuration' || typeof data.manager !== 'boolean') throw new Error('Invalid configuration')
        const keys = readKeys(data.delegation)
        if (active) { setManager(data.manager); setDelegation(keys); setReady(true) }
      } else {
        if (data.status !== 'managed-users') throw new Error('Manager access denied')
        const managed = readManaged(data.users)
        const keys = readKeys(data.delegation)
        if (active) { setUsers(managed); setDelegation(keys); setReady(true) }
      }
    }).catch(() => { if (active) setError('failure') })
    return () => { active = false }
  }, [code, mode])

  async function submit() {
    if (!proposal || busy) return
    setBusy(true)
    setError(undefined)
    try {
      const { action, expected, fixture, printer, permission } = proposal
      const data = await request(code, {
        action, expected,
        ...(fixture ? { fixture } : {}),
        ...(printer ? { printer } : {}),
        ...(permission ? { permission } : {}),
        ...(action.startsWith('admin-') ? { enabled: !expected } : { granted: !expected }),
      })
      if (data.status === 'grant-changed') {
        await load()
        setProposal(undefined)
        setError('conflict')
      } else {
        if (data.status !== (mode === 'admin' ? 'manager-configuration' : 'updated')) throw new Error('Change denied')
        await load()
        setProposal(undefined)
      }
    } catch {
      setError('failure')
    } finally {
      setBusy(false)
    }
  }

  async function invite() {
    if (busy) return
    setBusy(true)
    setError(undefined)
    setSent(false)
    try {
      const result = await request(code, { action: 'jir3d-invite', fixture: target })
      if (result.status !== 'invitation-requested') throw new Error('Invitation denied')
      setSent(true)
    } catch {
      setError('failure')
    } finally {
      setBusy(false)
    }
  }

  function printerName(printer: Printer) { return printer === 'printer-a' ? text.printerA : text.printerB }
  function permissionName(permission: Permission) { return permission === 'cancel' ? text.cancelAction : text[permission] }
  function userName(fixture: ManagedUser) { return fixture === 'guest' ? text.existing : text.newUser }
  function proposalName(item: Proposal) {
    if (item.action === 'admin-manager') return text.manager
    const prefix = item.fixture ? `${userName(item.fixture)} — ` : ''
    return prefix + (item.printer && item.permission ? `${printerName(item.printer)} — ${permissionName(item.permission)}` : text.app)
  }

  if (!ready) return <section className={mode === 'admin' ? 'walkthrough-card grant-review' : 'walkthrough-page'}>
    {mode === 'admin' ? <h2>{text.title}</h2> : <h1 tabIndex={-1}>{text.management}</h1>}
    {error ? <p role="alert">{text.failure}</p> : <p role="status">{text.loading}</p>}
  </section>

  return <section className={mode === 'admin' ? 'walkthrough-card grant-review' : 'walkthrough-page'}>
    {mode === 'admin' ? <h2>{text.title}</h2> : <h1 tabIndex={-1}>{text.management}</h1>}
    {mode === 'admin' ? <>
      <p>{text.roleHelp}</p>
      <p><strong>{text.manager}</strong> — {manager ? text.enabled : text.disabled}</p>
      <button type="button" disabled={busy} onClick={() => setProposal({ action: 'admin-manager', expected: manager })}>
        {manager ? text.remove : text.assign}
      </button>
      {manager && <><h3>{text.authority}</h3><p>{text.authorityHelp}</p>
        {printers.map((printer) => <section key={printer}><h4>{printerName(printer)}</h4><div className="tester-actions">
          {permissions.map((permission) => {
            const assigned = delegation.includes(`${printer}:${permission}`)
            return <button type="button" key={permission} disabled={busy} aria-label={`${printerName(printer)} — ${permissionName(permission)}: ${assigned ? text.enabled : text.disabled}`} onClick={() => setProposal({ action: 'admin-delegation', printer, permission, expected: assigned })}>
              {permissionName(permission)}: {assigned ? text.enabled : text.disabled}
            </button>
          })}
        </div></section>)}
      </>}
    </> : <>
      <p>{text.help}</p><p>{text.safety}</p>
      <label htmlFor="invite-fixture">{text.invite}</label>
      <select id="invite-fixture" value={target} onChange={(event) => {
        if (event.target.value === 'guest' || event.target.value === 'invitee') setTarget(event.target.value)
      }}><option value="invitee">{text.newUser}</option><option value="guest">{text.existing}</option></select>
      <p><button type="button" disabled={busy} onClick={() => { void invite() }}>{text.send}</button></p>
      {sent && <p role="status">{text.sent}</p>}
      {users.length === 0 && <p>{text.noUsers}</p>}
      {users.map((item) => <section className="walkthrough-card grant-review" key={item.fixture}>
        <h2>{userName(item.fixture)}</h2>
        <p>{text.app}: {item.jir3d ? text.enabled : text.disabled}</p>
        <button type="button" disabled={busy} aria-label={`${item.jir3d ? text.revoke : text.grant} ${text.app} — ${userName(item.fixture)}`} onClick={() => setProposal({ action: 'jir3d-grant', fixture: item.fixture, expected: item.jir3d })}>
          {item.jir3d ? text.revoke : text.grant} {text.app}
        </button>
        <h3>{text.permissions}</h3>
        {delegation.length === 0 && <p>{text.noDelegation}</p>}
        {printers.map((printer) => {
          const allowed = permissions.filter((permission) => delegation.includes(`${printer}:${permission}`))
          return allowed.length > 0 && <section key={printer}><h4>{printerName(printer)}</h4><div className="tester-actions">
            {allowed.map((permission) => {
              const assigned = item.permissions.includes(`${printer}:${permission}`)
              return <button type="button" key={permission} disabled={busy} aria-label={`${userName(item.fixture)} — ${printerName(printer)} — ${permissionName(permission)}: ${assigned ? text.enabled : text.disabled}`} onClick={() => setProposal({ action: 'printer-grant', fixture: item.fixture, printer, permission, expected: assigned })}>
                {permissionName(permission)}: {assigned ? text.enabled : text.disabled}
              </button>
            })}
          </div></section>
        })}
      </section>)}
    </>}
    {proposal && <section className="walkthrough-card grant-review" aria-labelledby="scoped-review-heading">
      <h2 id="scoped-review-heading">{text.review}</h2><p>{proposalName(proposal)}</p>
      <p>{text.before}: {proposal.expected ? text.enabled : text.disabled}</p>
      <p>{text.after}: {proposal.expected ? text.disabled : text.enabled}</p>
      {proposal.action === 'admin-manager' && proposal.expected && <p>{text.removeHelp}</p>}
      <div className="tester-actions">
        <button type="button" disabled={busy} onClick={() => { void submit() }}>{text.confirm}</button>
        <button type="button" disabled={busy} onClick={() => setProposal(undefined)}>{text.cancel}</button>
      </div>
    </section>}
    {error && <p role="alert">{error === 'conflict' ? text.conflict : text.failure}</p>}
  </section>
}
