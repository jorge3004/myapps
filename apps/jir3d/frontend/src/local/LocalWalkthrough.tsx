import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Box, Grid2X2, House, Menu, Search, ShieldCheck, X } from 'lucide-react'
import type { Language } from '../AccessScreen'
import LocalAccessPanel, { request } from './LocalAccessPanel'
import LocalManagement from './LocalManagement'

type Application = 'jir3d' | 'example'
type Participant = 'member' | 'guest' | 'invitee'
type Fixture = 'admin' | Participant
type Page = 'login' | 'management' | 'jir3d-management' | 'home' | 'search' | 'applications' | 'example' | 'denied'
type UserGrants = { fixture: Participant; jir3d: boolean; example: boolean }

const copy = {
  en: {
    platform: 'Account portal',
    signInTitle: 'Sign in to Rivera Ideas',
    signInHelp: 'Local simulation only. Never enter real credentials.',
    accounts: 'Fictional accounts: admin@example.test, user-a@example.test, user-b@example.test. User C can be created through a simulated invitation. Password: local test password.',
    email: 'Email address',
    password: 'Password',
    signIn: 'Sign in',
    setupRequired: 'Enable developer setup below before signing in.',
    invalidLogin: 'Use one of the fictional accounts and its local test password.',
    adminMfa: 'Administrator MFA is simulated; no real authentication takes place.',
    management: 'Access management',
    managementHelp: 'Manage application grants for fictional users. Application access does not grant printer access.',
    userA: 'Fictional user A',
    userB: 'Fictional user B',
    userC: 'Fictional user C',
    user: 'User',
    granted: 'Grant present',
    notGranted: 'No grant',
    grant: 'Grant',
    remove: 'Remove',
    to: 'to',
    from: 'from',
    review: 'Review grant change',
    before: 'Before',
    after: 'After',
    confirm: 'Confirm change',
    cancel: 'Cancel',
    conflict: 'The grant changed since your review. Review the current grant and try again.',
    apps: 'All applications',
    switcherHeading: 'Available applications',
    admin: 'Fictional administrator',
    signOut: 'Sign out',
    appsHeading: 'Your applications',
    appsIntro: 'Applications available to this fictional user.',
    emptyApps: 'This fictional user has no available applications.',
    tryJir3d: 'Test direct JIR3D entry',
    exampleApp: 'Example app',
    exampleAppText: 'A placeholder for a second application. No features are connected.',
    openJir3d: 'Open JIR3D',
    openExample: 'Open example app',
    currentApp: 'Current app',
    navigation: 'JIR3D navigation',
    platformNavigation: 'Platform navigation',
    openNavigation: 'Open navigation menu',
    closeNavigation: 'Close navigation menu',
    headerSearch: 'Search local 3D models',
    submitSearch: 'Submit model search',
    preferences: 'Preferences',
    jir3dManagement: 'JIR3D access management',
    acceptNew: 'Simulate user C accepting an invitation',
    acceptExisting: 'Simulate accepting user B’s invitation',
    acceptedNew: 'Invitation accepted and fictional user C created. Sign in as user-c@example.test; application access is still separate.',
    acceptedExisting: 'Invitation accepted. Application access is still separate.',
    invitationUnavailable: 'No valid simulated invitation is available for this user.',
    checkPermission: 'Check a fictional printer permission',
    printer: 'Fictional printer',
    printerA: 'Printer A',
    printerB: 'Printer B',
    printerAction: 'Printer action',
    view: 'View status',
    start: 'Start',
    pause: 'Pause',
    resume: 'Resume',
    cancelPrint: 'Cancel print',
    check: 'Check permission',
    permissionGranted: 'Permission granted in the simulation. Training and readiness are not checked; no command is sent.',
    permissionDenied: 'Permission not available in the simulation.',
    home: 'JIR3D dashboard',
    dashboardIntro: 'Explore a local preview of JIR3D.',
    searchAction: 'Search 3D models',
    printers: 'Printers',
    printersEmpty: 'No printers are connected in this simulation.',
    activity: 'Current activity',
    activityEmpty: 'There are no active prints in this simulation.',
    searchTitle: '3D model search',
    back: 'Back to dashboard',
    searchHelp: 'Search local examples. This does not connect to Thingiverse.',
    noResults: 'No examples match your search.',
    results: 'Matching examples',
    exampleModel: 'Example model',
    fictionalModel: 'Fictional example',
    exampleMaker: 'Example maker',
    placeholder: 'Placeholder illustration; no model image is shown.',
    by: 'By',
    source: 'View model on Thingiverse',
    denied: 'Application access unavailable',
    deniedText: 'This fictional user cannot open the selected application.',
    loading: 'Checking simulated access…',
    failure: 'The simulated operation could not be confirmed. Check the local API or restart the simulation, then sign in again.',
  },
  es: {
    platform: 'Portal de cuenta',
    signInTitle: 'Inicia sesión en Rivera Ideas',
    signInHelp: 'Solo simulación local. Nunca ingreses credenciales reales.',
    accounts: 'Cuentas ficticias: admin@example.test, user-a@example.test, user-b@example.test. El usuario C se puede crear mediante una invitación simulada. Contraseña: local test password.',
    email: 'Correo electrónico',
    password: 'Contraseña',
    signIn: 'Iniciar sesión',
    setupRequired: 'Activa la configuración de desarrollo abajo antes de iniciar sesión.',
    invalidLogin: 'Usa una de las cuentas ficticias y su contraseña de prueba local.',
    adminMfa: 'La MFA del administrador está simulada; no hay autenticación real.',
    management: 'Gestión de acceso',
    managementHelp: 'Administra permisos de aplicaciones para usuarios ficticios. El acceso a una aplicación no concede acceso a impresoras.',
    userA: 'Usuario ficticio A',
    userB: 'Usuario ficticio B',
    userC: 'Usuario ficticio C',
    user: 'Usuario',
    granted: 'Permiso presente',
    notGranted: 'Sin permiso',
    grant: 'Conceder',
    remove: 'Retirar',
    to: 'a',
    from: 'a',
    review: 'Revisar cambio de permiso',
    before: 'Antes',
    after: 'Después',
    confirm: 'Confirmar cambio',
    cancel: 'Cancelar',
    conflict: 'El permiso cambió desde tu revisión. Revisa el permiso actual e inténtalo de nuevo.',
    apps: 'Todas las aplicaciones',
    switcherHeading: 'Aplicaciones disponibles',
    admin: 'Administrador ficticio',
    signOut: 'Cerrar sesión',
    appsHeading: 'Tus aplicaciones',
    appsIntro: 'Aplicaciones disponibles para este usuario ficticio.',
    emptyApps: 'Este usuario ficticio no tiene aplicaciones disponibles.',
    tryJir3d: 'Probar acceso directo a JIR3D',
    exampleApp: 'Aplicación de ejemplo',
    exampleAppText: 'Una página de ejemplo para una segunda aplicación. No hay funciones conectadas.',
    openJir3d: 'Abrir JIR3D',
    openExample: 'Abrir aplicación de ejemplo',
    currentApp: 'Aplicación actual',
    navigation: 'Navegación de JIR3D',
    platformNavigation: 'Navegación de la plataforma',
    openNavigation: 'Abrir menú de navegación',
    closeNavigation: 'Cerrar menú de navegación',
    headerSearch: 'Buscar modelos 3D locales',
    submitSearch: 'Buscar modelos',
    preferences: 'Preferencias',
    jir3dManagement: 'Gestión de acceso de JIR3D',
    acceptNew: 'Simular aceptación de invitación del usuario C',
    acceptExisting: 'Simular aceptación de invitación del usuario B',
    acceptedNew: 'Invitación aceptada y usuario ficticio C creado. Inicia sesión como user-c@example.test; el acceso a la aplicación es independiente.',
    acceptedExisting: 'Invitación aceptada. El acceso a la aplicación es independiente.',
    invitationUnavailable: 'No hay una invitación simulada válida para este usuario.',
    checkPermission: 'Comprobar un permiso de impresora ficticia',
    printer: 'Impresora ficticia',
    printerA: 'Impresora A',
    printerB: 'Impresora B',
    printerAction: 'Acción de impresora',
    view: 'Ver estado',
    start: 'Iniciar',
    pause: 'Pausar',
    resume: 'Reanudar',
    cancelPrint: 'Cancelar impresión',
    check: 'Comprobar permiso',
    permissionGranted: 'Permiso concedido en la simulación. No se comprueba la capacitación ni la evaluación; no se envía ningún comando.',
    permissionDenied: 'Permiso no disponible en la simulación.',
    home: 'Panel de JIR3D',
    dashboardIntro: 'Explora una vista previa local de JIR3D.',
    searchAction: 'Buscar modelos 3D',
    printers: 'Impresoras',
    printersEmpty: 'No hay impresoras conectadas en esta simulación.',
    activity: 'Actividad actual',
    activityEmpty: 'No hay impresiones activas en esta simulación.',
    searchTitle: 'Búsqueda de modelos 3D',
    back: 'Volver al panel',
    searchHelp: 'Busca ejemplos locales. Esto no se conecta a Thingiverse.',
    noResults: 'Ningún ejemplo coincide con tu búsqueda.',
    results: 'Ejemplos encontrados',
    exampleModel: 'Modelo de ejemplo',
    fictionalModel: 'Ejemplo ficticio',
    exampleMaker: 'Creador de ejemplo',
    placeholder: 'Ilustración de ejemplo; no se muestra la imagen del modelo.',
    by: 'Por',
    source: 'Ver modelo en Thingiverse',
    denied: 'Acceso a la aplicación no disponible',
    deniedText: 'Este usuario ficticio no puede abrir la aplicación seleccionada.',
    loading: 'Comprobando acceso simulado…',
    failure: 'No se pudo confirmar la operación simulada. Revisa la API local o reinicia la simulación y vuelve a iniciar sesión.',
  },
} as const

const models = [
  { title: 'Paint Stirrer', creator: 'skbrandt', source: 'https://www.thingiverse.com/thing:7444228' },
  { title: 'Modular Corner Block', creator: 'Example maker', source: null },
  { title: 'Desk Cable Guide', creator: 'Example maker', source: null },
] as const

function isApplication(value: unknown): value is Application {
  return value === 'jir3d' || value === 'example'
}

function readApplications(data: Record<string, unknown>): Application[] {
  if (data.status !== 'applications' || !Array.isArray(data.applications) ||
      !data.applications.every(isApplication) || new Set(data.applications).size !== data.applications.length) {
    throw new Error('Invalid application list')
  }
  return data.applications
}

function readUsers(data: Record<string, unknown>): UserGrants[] {
  if (data.status !== 'users' || !Array.isArray(data.users) || data.users.length < 2 || data.users.length > 3) throw new Error('Invalid users')
  const users: UserGrants[] = data.users.map((value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid user')
    if (!('fixture' in value) || (value.fixture !== 'member' && value.fixture !== 'guest' && value.fixture !== 'invitee') ||
        !('jir3d' in value) || typeof value.jir3d !== 'boolean' ||
        !('example' in value) || typeof value.example !== 'boolean') throw new Error('Invalid grants')
    return { fixture: value.fixture, jir3d: value.jir3d, example: value.example }
  })
  if (new Set(users.map((user) => user.fixture)).size !== users.length ||
    !users.some((user) => user.fixture === 'member') || !users.some((user) => user.fixture === 'guest')) throw new Error('Invalid users')
  return users
}

export default function LocalWalkthrough({ language, renderHeader }: {
  language: Language
  renderHeader: (brand?: { name: string; subtitle: string }, navigation?: (preferences: ReactNode) => ReactNode, search?: ReactNode) => ReactNode
}) {
  const text = copy[language]
  const [code, setCode] = useState<string>()
  const [linkedSetup, setLinkedSetup] = useState(false)
  const [email, setEmail] = useState('admin@example.test')
  const [password, setPassword] = useState('local test password')
  const [user, setUser] = useState<Fixture>()
  const [page, setPage] = useState<Page>('login')
  const [applications, setApplications] = useState<Application[]>([])
  const [users, setUsers] = useState<UserGrants[]>([])
  const [isManager, setIsManager] = useState(false)
  const [invitationMessage, setInvitationMessage] = useState<'new' | 'existing' | 'unavailable'>()
  const [printer, setPrinter] = useState<'printer-a' | 'printer-b'>('printer-a')
  const [permission, setPermission] = useState<'view' | 'start' | 'pause' | 'resume' | 'cancel'>('view')
  const [permissionResult, setPermissionResult] = useState<'granted' | 'denied'>()
  const [proposal, setProposal] = useState<{ fixture: Participant; app: Application; granted: boolean }>()
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [error, setError] = useState<'login' | 'failure' | 'conflict'>()
  const pending = useRef(false)
  const navigationButton = useRef<HTMLButtonElement>(null)
  const navigationCloseButton = useRef<HTMLButtonElement>(null)
  const main = useRef<HTMLElement>(null)
  const focusPage = useRef(false)
  const setupLinkCode = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    let attempt = 0
    function setupFromLink(initial: boolean) {
      const match = /^#local-setup=([A-Za-z0-9_-]{32})$/.exec(window.location.hash)
      if (match?.[1]) {
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`)
        if (pending.current) {
          setLinkedSetup(false)
          setError('failure')
          return
        }
        setupLinkCode.current = match[1]
        setCode(undefined)
        setLinkedSetup(false)
        setUser(undefined)
        setPage('login')
        setApplications([])
        setUsers([])
        setIsManager(false)
        setProposal(undefined)
        setNavigationOpen(false)
        setError(undefined)
        setInvitationMessage(undefined)
        setPermissionResult(undefined)
      } else if (!initial) return
      const linkCode = setupLinkCode.current
      if (!linkCode) return
      const currentAttempt = ++attempt
      void request(linkCode, { action: 'status' }).then((result) => {
        if (result.status !== 'status' || typeof result.granted !== 'boolean') throw new Error('Invalid setup result')
        if (active && currentAttempt === attempt) {
          setCode(linkCode)
          setLinkedSetup(true)
          setError(undefined)
        }
      }).catch(() => {
        if (active && currentAttempt === attempt) setError('failure')
      })
    }
    const onHashChange = () => setupFromLink(false)
    setupFromLink(true)
    window.addEventListener('hashchange', onHashChange)
    return () => {
      active = false
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])

  useEffect(() => {
    if (!loading && focusPage.current) {
      focusPage.current = false
      main.current?.querySelector('h1')?.focus()
    }
  }, [loading, page])

  useEffect(() => {
    if (navigationOpen) navigationCloseButton.current?.focus()
  }, [navigationOpen])

  function fail() {
    focusPage.current = true
    setUser(undefined)
    setPage('login')
    setApplications([])
    setUsers([])
    setIsManager(false)
    setProposal(undefined)
    setNavigationOpen(false)
    setError('failure')
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!code || pending.current) return
    const address = email.trim().toLowerCase()
    const fixture: Fixture | undefined = address === 'admin@example.test' ? 'admin'
      : address === 'user-a@example.test' ? 'member' : address === 'user-b@example.test' ? 'guest'
        : address === 'user-c@example.test' ? 'invitee' : undefined
    if (!fixture || password !== 'local test password') {
      setError('login')
      return
    }
    pending.current = true
    focusPage.current = true
    setLoading(true)
    setError(undefined)
    setInvitationMessage(undefined)
    setPermissionResult(undefined)
    try {
      const login = await request(code, { action: 'session-login', fixture })
      if (login.status !== 'signed-in' || login.fixture !== fixture) throw new Error('Invalid login result')
      setPassword('')
      if (fixture === 'admin') {
        setUsers(readUsers(await request(code, { action: 'admin-users' })))
        setPage('management')
      } else {
        const managerStatus = await request(code, { action: 'jir3d-manager-status' })
        if (managerStatus.status !== 'manager-status' || typeof managerStatus.manager !== 'boolean') throw new Error('Invalid manager status')
        setIsManager(managerStatus.manager)
        const available = readApplications(await request(code, { action: 'session-applications' }))
        setApplications(available)
        if (available.length === 1) {
          const result = await request(code, { action: 'session-open', app: available[0] })
          if (result.status === 'allowed') setPage(available[0] === 'jir3d' ? 'home' : 'example')
          else if (result.status === 'access-denied') setPage('denied')
          else throw new Error('Invalid application access result')
        } else setPage('applications')
      }
      setUser(fixture)
    } catch {
      fail()
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  async function navigate(action: 'menu' | 'applications' | 'open' | 'management' | 'logout', app?: Application) {
    if (!code || !user || pending.current) return
    pending.current = true
    if (action !== 'menu') focusPage.current = true
    if (action !== 'menu') setNavigationOpen(false)
    if (action !== 'menu') setProposal(undefined)
    setLoading(true)
    setError(undefined)
    try {
      if (action === 'logout') {
        const result = await request(code, { action: 'session-logout' })
        if (result.status !== 'signed-out') throw new Error('Invalid logout result')
        setUser(undefined)
        setPage('login')
        setApplications([])
        setUsers([])
        setIsManager(false)
        setProposal(undefined)
        setPassword('')
        setInvitationMessage(undefined)
        setPermissionResult(undefined)
      } else if (action === 'management') {
        setUsers(readUsers(await request(code, { action: 'admin-users' })))
        setProposal(undefined)
        setPage('management')
      } else if (action === 'open') {
        if (!app) throw new Error('Missing application')
        const result = await request(code, { action: 'session-open', app })
        if (result.status === 'allowed') setPage(app === 'jir3d' ? 'home' : 'example')
        else if (result.status === 'access-denied') setPage('denied')
        else throw new Error('Invalid application access result')
        setQuery('')
      } else {
        setApplications(readApplications(await request(code, { action: 'session-applications' })))
        if (action === 'applications') setPage('applications')
      }
    } catch {
      fail()
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  async function acceptInvitation(fixture: 'guest' | 'invitee') {
    if (!code || pending.current) return
    pending.current = true
    setLoading(true)
    setInvitationMessage(undefined)
    setError(undefined)
    try {
      const result = await request(code, { action: 'invitation-accept', fixture })
      if (result.status === 'invitation-unavailable') setInvitationMessage('unavailable')
      else if (result.status === 'invitation-accepted') setInvitationMessage(fixture === 'guest' ? 'existing' : 'new')
      else throw new Error('Invitation failed')
    } catch {
      setError('failure')
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  async function checkPermission() {
    if (!code || !user || pending.current) return
    pending.current = true
    setLoading(true)
    setPermissionResult(undefined)
    try {
      const result = await request(code, { action: 'printer-check', printer, permission })
      if (result.status === 'permission-granted') setPermissionResult('granted')
      else if (result.status === 'access-denied') setPermissionResult('denied')
      else throw new Error('Permission check failed')
    } catch {
      fail()
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  async function changeGrant(fixture: Participant, app: Application, granted: boolean) {
    if (!code || user !== 'admin' || pending.current) return
    pending.current = true
    setLoading(true)
    setError(undefined)
    try {
      const result = await request(code, { action: 'admin-grant', fixture, app, expected: !granted, granted })
      if (result.status === 'grant-changed') {
        setUsers(readUsers(await request(code, { action: 'admin-users' })))
        setProposal(undefined)
        setError('conflict')
        return
      }
      if (result.status !== 'updated' || result.fixture !== fixture || result.app !== app || result.granted !== granted) {
        throw new Error('Invalid grant result')
      }
      setUsers(readUsers(await request(code, { action: 'admin-users' })))
    } catch {
      fail()
    } finally {
      pending.current = false
      setLoading(false)
    }
  }

  function navigateFromMenu(action: 'applications' | 'open' | 'management' | 'logout', app?: Application) {
    navigationButton.current?.focus()
    void navigate(action, app)
  }

  function navigateJir3d(destination: 'home' | 'search' | 'jir3d-management') {
    if (navigationOpen) navigationButton.current?.focus()
    setNavigationOpen(false)
    if (page === destination) return
    focusPage.current = true
    setPage(destination)
  }

  function navigatePlatform(destination: 'applications' | 'management') {
    if (navigationOpen) navigationButton.current?.focus()
    setNavigationOpen(false)
    if (page === destination) return
    void navigate(destination)
  }

  function submitHeaderSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (page === 'search') main.current?.querySelector('h1')?.focus()
    else {
      focusPage.current = true
      setPage('search')
    }
  }

  const results = models.filter((model) =>
    `${model.title} ${model.source ? model.creator : text.exampleMaker}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const userLabel = user === 'admin' ? text.admin : user === 'member' ? text.userA : user === 'guest' ? text.userB : text.userC
  const currentJir3d = page === 'home' || page === 'search' || page === 'jir3d-management'

  return (
    <>
      {renderHeader(page === 'login' || page === 'management' || page === 'applications'
        ? { name: 'Rivera Ideas', subtitle: text.platform }
        : page === 'example' ? { name: text.exampleApp, subtitle: 'by Rivera Ideas' } : undefined,
      user ? (preferences) => <nav className="local-nav" aria-label={currentJir3d ? text.navigation : text.platformNavigation} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setNavigationOpen(false)
      }} onKeyDown={(event) => {
        if (event.key === 'Escape' && navigationOpen) {
          event.preventDefault()
          setNavigationOpen(false)
          navigationButton.current?.focus()
        }
      }}>
        <div className="local-nav__content">
          <button ref={navigationButton} type="button" className="local-nav__icon" aria-label={text.openNavigation}
            title={text.openNavigation} aria-expanded={navigationOpen} disabled={loading && !navigationOpen}
            aria-controls="local-navigation-panel" onClick={() => {
              if (navigationOpen) setNavigationOpen(false)
              else { setNavigationOpen(true); void navigate('menu') }
            }}>
            <Menu size={21} aria-hidden="true" />
          </button>
          <div id="local-navigation-panel" className="local-nav__panel" aria-hidden={!navigationOpen} inert={!navigationOpen}>
            <div className="local-nav__panel-heading">
              <strong>{currentJir3d ? text.navigation : text.platformNavigation}</strong>
              <button ref={navigationCloseButton} type="button" className="local-nav__close" aria-label={text.closeNavigation}
                title={text.closeNavigation} onClick={() => { setNavigationOpen(false); navigationButton.current?.focus() }}>
                <X size={21} aria-hidden="true" />
              </button>
            </div>
            <p className="local-nav__user">{userLabel}</p>
            {currentJir3d && <>
            <button type="button" aria-current={page === 'home' ? 'page' : undefined} onClick={() => navigateJir3d('home')}><House size={20} aria-hidden="true" />{text.home}</button>
            <button type="button" aria-current={page === 'search' ? 'page' : undefined} onClick={() => navigateJir3d('search')}><Search size={20} aria-hidden="true" />{text.searchTitle}</button>
            {isManager && <button type="button" aria-current={page === 'jir3d-management' ? 'page' : undefined} onClick={() => navigateJir3d('jir3d-management')}><ShieldCheck size={20} aria-hidden="true" />{text.jir3dManagement}</button>}
            </>}
            {user === 'admin' && <button type="button" disabled={loading} aria-current={page === 'management' ? 'page' : undefined} onClick={() => navigatePlatform('management')}><ShieldCheck size={20} aria-hidden="true" />{text.management}</button>}
            <section className="local-nav__section" aria-label={text.switcherHeading}>
              <h2>{text.switcherHeading}</h2>
              {loading ? <p role="status">{text.loading}</p> : <>
                {applications.length === 0 && <p>{text.emptyApps}</p>}
                {applications.includes('jir3d') && (currentJir3d ? <p>JIR3D — {text.currentApp}</p> : <button type="button" onClick={() => navigateFromMenu('open', 'jir3d')}>{text.openJir3d}</button>)}
                {applications.includes('example') && (page === 'example' ? <p>{text.exampleApp} — {text.currentApp}</p> : <button type="button" onClick={() => navigateFromMenu('open', 'example')}>{text.openExample}</button>)}
                <button type="button" aria-current={page === 'applications' ? 'page' : undefined} onClick={() => navigatePlatform('applications')}><Grid2X2 size={20} aria-hidden="true" />{text.apps}</button>
              </>}
            </section>
            <section className="local-nav__section local-nav__preferences" aria-label={text.preferences}>
              <h2>{text.preferences}</h2>
              {preferences}
            </section>
            <div className="local-nav__section">
              <button type="button" disabled={loading} onClick={() => navigateFromMenu('logout')}>{text.signOut}</button>
            </div>
          </div>
        </div>
      </nav> : undefined,
      currentJir3d && <div className="header-search">
        <form id="header-model-search" className="header-search__form" role="search" onSubmit={submitHeaderSearch}>
          <label className="visually-hidden" htmlFor="header-model-query">{text.headerSearch}</label>
          <input id="header-model-query" type="search" value={query} placeholder={text.searchAction}
            onChange={(event) => setQuery(event.target.value)} />
          <button type="submit" aria-label={text.submitSearch} title={text.submitSearch}><Search size={20} aria-hidden="true" /></button>
        </form>
      </div>)}
      <main ref={main}>
        {loading && !navigationOpen ? <p role="status">{text.loading}</p> : (
          <>
            {page === 'login' && <section className="walkthrough-page local-login">
              <h1 tabIndex={-1}>{text.signInTitle}</h1><p>{text.signInHelp}</p><p>{text.accounts}</p>
              <form onSubmit={(event) => { void signIn(event) }}>
                <label htmlFor="local-email">{text.email}</label>
                <input id="local-email" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
                <label htmlFor="local-password">{text.password}</label>
                <input id="local-password" type="password" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} />
                <button className="walkthrough-primary" type="submit" disabled={!code || loading}>{text.signIn}</button>
              </form>
              {!code && <p>{text.setupRequired}</p>}
              <button type="button" disabled={!code} onClick={() => { void acceptInvitation('invitee') }}>{text.acceptNew}</button>
            </section>}
            {page === 'management' && <section className="walkthrough-page">
              <h1 tabIndex={-1}>{text.management}</h1><p>{text.adminMfa}</p><p>{text.managementHelp}</p>
              <table className="grants-table">
                <thead><tr><th scope="col">{text.user}</th><th scope="col">JIR3D</th><th scope="col">{text.exampleApp}</th></tr></thead>
                <tbody>{users.map((item) => {
                  const name = item.fixture === 'member' ? text.userA : item.fixture === 'guest' ? text.userB : text.userC
                  return <tr key={item.fixture}>
                    <th scope="row">{name}</th>
                    {(['jir3d', 'example'] as const).map((app) => {
                      const appName = app === 'jir3d' ? 'JIR3D' : text.exampleApp
                      const action = item[app] ? `${text.remove} ${appName} ${text.from} ${name}` : `${text.grant} ${appName} ${text.to} ${name}`
                      return <td key={app} data-label={appName}>
                        <span>{item[app] ? text.granted : text.notGranted}</span>
                        <button type="button" aria-label={action} onClick={() => setProposal({ fixture: item.fixture, app, granted: !item[app] })}>
                          {item[app] ? text.remove : text.grant}
                        </button>
                      </td>
                    })}
                  </tr>
                })}</tbody>
              </table>
              {proposal && <section className="walkthrough-card grant-review" aria-labelledby="grant-review-heading">
                <h2 id="grant-review-heading">{text.review}</h2>
                <p>{proposal.fixture === 'member' ? text.userA : proposal.fixture === 'guest' ? text.userB : text.userC} — {proposal.app === 'jir3d' ? 'JIR3D' : text.exampleApp}</p>
                <p>{text.before}: {proposal.granted ? text.notGranted : text.granted}</p>
                <p>{text.after}: {proposal.granted ? text.granted : text.notGranted}</p>
                <div className="tester-actions">
                  <button type="button" onClick={() => { void changeGrant(proposal.fixture, proposal.app, proposal.granted) }}>{text.confirm}</button>
                  <button type="button" onClick={() => setProposal(undefined)}>{text.cancel}</button>
                </div>
              </section>}
              {code && <LocalManagement language={language} code={code} mode="admin" />}
            </section>}
            {page === 'jir3d-management' && code && <div className="walkthrough-page">
              <button type="button" onClick={() => { focusPage.current = true; setPage('home') }}>{text.back}</button>
              <LocalManagement language={language} code={code} mode="manager" />
            </div>}
            {page === 'home' && <section className="walkthrough-page">
              <h1 tabIndex={-1}>{text.home}</h1><p>{text.dashboardIntro}</p>
              <button className="walkthrough-primary" type="button" onClick={() => { focusPage.current = true; setPage('search') }}><Search size={20} aria-hidden="true" /> {text.searchAction}</button>
              {isManager && <p><button type="button" onClick={() => { focusPage.current = true; setPage('jir3d-management') }}>{text.jir3dManagement}</button></p>}
              {user === 'guest' && <p><button type="button" onClick={() => { void acceptInvitation('guest') }}>{text.acceptExisting}</button></p>}
              <section className="walkthrough-card grant-review">
                <h2>{text.checkPermission}</h2>
                <label htmlFor="test-printer">{text.printer}</label>
                <select id="test-printer" value={printer} onChange={(event) => {
                  if (event.target.value === 'printer-a' || event.target.value === 'printer-b') setPrinter(event.target.value)
                  setPermissionResult(undefined)
                }}><option value="printer-a">{text.printerA}</option><option value="printer-b">{text.printerB}</option></select>
                <label htmlFor="test-permission">{text.printerAction}</label>
                <select id="test-permission" value={permission} onChange={(event) => {
                  const value = event.target.value
                  if (value === 'view' || value === 'start' || value === 'pause' || value === 'resume' || value === 'cancel') setPermission(value)
                  setPermissionResult(undefined)
                }}><option value="view">{text.view}</option><option value="start">{text.start}</option><option value="pause">{text.pause}</option><option value="resume">{text.resume}</option><option value="cancel">{text.cancelPrint}</option></select>
                <p><button type="button" onClick={() => { void checkPermission() }}>{text.check}</button></p>
                {permissionResult && <p role="status">{permissionResult === 'granted' ? text.permissionGranted : text.permissionDenied}</p>}
              </section>
              <div className="walkthrough-grid">
                <section className="walkthrough-card"><h2>{text.printers}</h2><p>{text.printersEmpty}</p></section>
                <section className="walkthrough-card"><h2>{text.activity}</h2><p>{text.activityEmpty}</p></section>
              </div>
            </section>}
            {page === 'applications' && <section className="walkthrough-page">
              <h1 tabIndex={-1}>{text.appsHeading}</h1><p>{text.appsIntro}</p>
              {applications.length === 0 && <p>{text.emptyApps}</p>}
              <div className="walkthrough-grid">
                {applications.includes('jir3d') && <section className="walkthrough-card"><h2>JIR3D</h2><button type="button" onClick={() => { void navigate('open', 'jir3d') }}>{text.openJir3d}</button></section>}
                {applications.includes('example') && <section className="walkthrough-card"><h2>{text.exampleApp}</h2><p>{text.exampleAppText}</p><button type="button" onClick={() => { void navigate('open', 'example') }}>{text.openExample}</button></section>}
              </div>
              {!applications.includes('jir3d') && <p><button type="button" onClick={() => { void navigate('open', 'jir3d') }}>{text.tryJir3d}</button></p>}
              {user === 'guest' && <p><button type="button" onClick={() => { void acceptInvitation('guest') }}>{text.acceptExisting}</button></p>}
            </section>}
            {page === 'example' && <section className="walkthrough-page"><h1 tabIndex={-1}>{text.exampleApp}</h1><p>{text.exampleAppText}</p></section>}
            {page === 'denied' && <section className="walkthrough-page"><h1 tabIndex={-1}>{text.denied}</h1><p>{text.deniedText}</p></section>}
            {page === 'search' && <section className="walkthrough-page">
              <button type="button" onClick={() => { focusPage.current = true; setPage('home') }}>{text.back}</button><h1 tabIndex={-1}>{text.searchTitle}</h1><p>{text.searchHelp}</p>
              <label htmlFor="model-search">{text.searchAction}</label>
              <input id="model-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
              <p role="status">{results.length ? `${text.results}: ${results.length}` : text.noResults}</p>
              <div className="walkthrough-grid">{results.map((model) => <article className="local-model" key={model.title}>
                <p>{model.source ? text.exampleModel : text.fictionalModel}</p>
                <div className="local-model__placeholder" aria-hidden="true"><Box size={48} /></div>
                <h2 lang="en">{model.title}</h2><p>{text.by} {model.source ? model.creator : text.exampleMaker}</p>
                <p>{text.placeholder}</p>{model.source && <a href={model.source}>{text.source}</a>}
              </article>)}</div>
            </section>}
          </>
        )}
        {error && <p role="alert">{error === 'login' ? text.invalidLogin : error === 'conflict' ? text.conflict : text.failure}</p>}
        {invitationMessage && <p role="status">{invitationMessage === 'new' ? text.acceptedNew : invitationMessage === 'existing' ? text.acceptedExisting : text.invitationUnavailable}</p>}
      </main>
      {!linkedSetup && <LocalAccessPanel language={language} onAccessChange={() => {}} onReady={setCode} />}
    </>
  )
}
