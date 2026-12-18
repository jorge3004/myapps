// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

vi.hoisted(() => {
  vi.stubEnv('VITE_LOCAL_JIR3D_ACCESS', 'enabled')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.documentElement.lang = 'en'
  window.history.replaceState(null, '', '/')
})

test('follows device changes until a manual choice, which survives reload', async () => {
  let dark = true
  const changes = document.createElement('div')
  vi.stubGlobal('matchMedia', () => ({
    get matches() { return dark },
    addEventListener: changes.addEventListener.bind(changes),
    removeEventListener: changes.removeEventListener.bind(changes),
  }))
  const user = userEvent.setup()
  const page = render(<App />)
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('system')
  dark = false
  fireEvent(changes, new Event('change'))
  await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  expect(localStorage.getItem('rivera-theme')).toBe('dark')
  page.unmount()
  render(<App />)
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('provides Spanish labels and reports an unavailable theme store', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(await screen.findByRole('heading', { name: 'Inicia sesión en Rivera Ideas' })).toBeDefined()
  expect(document.documentElement.lang).toBe('es')
  await user.click(screen.getByRole('button', { name: 'Cambiar al tema oscuro' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(screen.getByRole('status').textContent).toContain('No se pudo guardar o leer')
})

function mockApi(code = 'test-code') {
  type Fixture = 'admin' | 'member' | 'guest' | 'invitee'
  type Application = 'jir3d' | 'example'
  let active: Fixture | undefined
  let manager = false
  let created = false
  const delegation = new Set<string>()
  const invited = new Set<Fixture>()
  const managed = new Set<Fixture>()
  const printerGrants = new Set<string>()
  const grants = {
    admin: { jir3d: true, example: true },
    member: { jir3d: true, example: true },
    guest: { jir3d: false, example: false },
    invitee: { jir3d: false, example: false },
  }
  const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body)) as {
      action: string; fixture?: Fixture; app?: Application; granted?: boolean; expected?: boolean;
      enabled?: boolean; printer?: string; permission?: string
    }
    if (new Headers(options.headers).get('X-Walkthrough-Code') !== code) return new Response('{}', { status: 403 })
    if (body.action === 'status') return Response.json({ status: 'status', granted: true })
    if (body.action === 'session-login') {
      if (body.fixture === 'invitee' && !created) return Response.json({ status: 'invalid-session' })
      active = body.fixture
      return Response.json({ status: 'signed-in', fixture: active })
    }
    if (body.action === 'session-logout') {
      active = undefined
      return Response.json({ status: 'signed-out' })
    }
    if (body.action === 'admin-manager-status' && active === 'admin') return Response.json({ status: 'manager-configuration', manager, delegation: [...delegation] })
    if (body.action === 'admin-manager' && active === 'admin') {
      manager = body.enabled === true
      if (!manager) delegation.clear()
      return Response.json({ status: 'manager-configuration', manager, delegation: [...delegation] })
    }
    if (body.action === 'admin-delegation' && active === 'admin' && manager) {
      const key = `${body.printer}:${body.permission}`
      if (body.enabled) delegation.add(key)
      else delegation.delete(key)
      return Response.json({ status: 'manager-configuration', manager, delegation: [...delegation] })
    }
    if (body.action === 'jir3d-manager-status' && active) return Response.json({ status: 'manager-status', manager: active === 'member' && manager && grants.member.jir3d })
    if (body.action === 'jir3d-invite' && active === 'member' && manager && body.fixture) {
      invited.add(body.fixture)
      return Response.json({ status: 'invitation-requested' })
    }
    if (body.action === 'invitation-accept' && body.fixture) {
      if (!invited.has(body.fixture)) return Response.json({ status: 'invitation-unavailable' })
      invited.delete(body.fixture)
      managed.add(body.fixture)
      if (body.fixture === 'invitee') created = true
      return Response.json({ status: 'invitation-accepted' })
    }
    if (body.action === 'jir3d-users' && active === 'member' && manager) return Response.json({
      status: 'managed-users', delegation: [...delegation],
      users: [...managed].map((fixture) => ({
        fixture, jir3d: grants[fixture].jir3d,
        permissions: [...printerGrants].filter((key) => key.startsWith(`${fixture}:`)).map((key) => key.slice(fixture.length + 1)),
      })),
    })
    if (body.action === 'jir3d-grant' && active === 'member' && manager && body.fixture && managed.has(body.fixture)) {
      grants[body.fixture].jir3d = body.granted === true
      return Response.json({ status: 'updated' })
    }
    if (body.action === 'printer-grant' && active === 'member' && manager && body.fixture && managed.has(body.fixture) &&
      delegation.has(`${body.printer}:${body.permission}`)) {
      const key = `${body.fixture}:${body.printer}:${body.permission}`
      if (body.granted) printerGrants.add(key)
      else printerGrants.delete(key)
      return Response.json({ status: 'updated' })
    }
    if (body.action === 'printer-check' && active) return Response.json({
      status: printerGrants.has(`${active}:${body.printer}:${body.permission}`) ? 'permission-granted' : 'access-denied',
    })
    if (body.action === 'admin-users' && active === 'admin') return Response.json({
      status: 'users',
      users: [
        { fixture: 'member', ...grants.member },
        { fixture: 'guest', ...grants.guest },
        ...(created ? [{ fixture: 'invitee', ...grants.invitee }] : []),
      ],
    })
    if (body.action === 'admin-grant' && active === 'admin' && body.fixture && body.app && typeof body.granted === 'boolean') {
      if (grants[body.fixture][body.app] !== body.expected) return Response.json({ status: 'grant-changed' })
      grants[body.fixture][body.app] = body.granted
      return Response.json({ status: 'updated', fixture: body.fixture, app: body.app, granted: body.granted })
    }
    if (body.action === 'session-applications' && active) {
      const current = active
      return Response.json({ status: 'applications', applications: (['jir3d', 'example'] as const).filter((app) => grants[current][app]) })
    }
    if (body.action === 'session-open' && active && body.app) {
      return Response.json({ status: grants[active][body.app] ? 'allowed' : 'access-denied' })
    }
    return Response.json({ status: 'access-denied' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('enables setup through a private link without exposing it in the visible URL', async () => {
  const code = 'a'.repeat(32)
  mockApi(code)
  window.history.replaceState(null, '', `/#local-setup=${code}`)
  const user = userEvent.setup()
  render(<App />)
  const signIn = await screen.findByRole('button', { name: 'Sign in' })
  await waitFor(() => expect(signIn.hasAttribute('disabled')).toBe(false))
  await user.click(signIn)
  expect(await screen.findByRole('heading', { name: 'Access management' })).toBeDefined()
  expect(window.location.hash).toBe('')
  expect(screen.queryByRole('heading', { name: 'Developer setup' })).toBeNull()
})

test('reports an invalid setup link and keeps manual setup available', async () => {
  mockApi()
  window.history.replaceState(null, '', `/#local-setup=${'a'.repeat(32)}`)
  render(<App />)
  expect((await screen.findByRole('alert')).textContent).toContain('could not be confirmed')
  expect(await screen.findByRole('heading', { name: 'Developer setup' })).toBeDefined()
  expect(window.location.hash).toBe('')
  expect(screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled')).toBe(true)
})

test('accepts a setup link opened in an already loaded tab', async () => {
  const code = 'a'.repeat(32)
  mockApi(code)
  render(<App />)
  expect((await screen.findByRole('button', { name: 'Sign in' })).hasAttribute('disabled')).toBe(true)
  window.location.hash = `local-setup=${code}`
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' }).hasAttribute('disabled')).toBe(false))
  expect(window.location.hash).toBe('')
})

async function enableSetup(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('heading', { name: 'Developer setup' }))
  await user.type(screen.getByLabelText('Temporary tester code'), 'test-code')
  await user.click(screen.getByRole('button', { name: 'Enable tester controls' }))
  await screen.findByText('Local setup enabled for this tab.')
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sign out' }).hasAttribute('disabled')).toBe(false))
}

async function signOut(user: ReturnType<typeof userEvent.setup>) {
  await openMenu(user)
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))
  await screen.findByRole('heading', { name: 'Sign in to Rivera Ideas' })
}

async function signInAs(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.clear(screen.getByLabelText('Email address'))
  await user.type(screen.getByLabelText('Email address'), email)
  await user.clear(screen.getByLabelText('Password'))
  await user.type(screen.getByLabelText('Password'), 'local test password')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

test('simulates administrator grants and the user access and denial workflow', async () => {
  mockApi()
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Sign in to Rivera Ideas' })).toBeDefined()
  expect(screen.getByText('Enable developer setup below before signing in.')).toBeDefined()
  await enableSetup(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('heading', { name: 'Access management' })).toBeDefined()
  const table = screen.getByRole('table')
  expect(within(table).getByRole('columnheader', { name: 'JIR3D' })).toBeDefined()
  const guestRow = within(table).getByRole('row', { name: /Fictional user B/ })
  expect(within(guestRow).getAllByText('No grant', { selector: 'span' })).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Open navigation menu' }).closest('header')).not.toBeNull()
  await user.click(screen.getByRole('button', { name: 'Grant JIR3D to Fictional user B' }))
  expect(screen.getByText('Before: No grant')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('button', { name: 'Grant JIR3D to Fictional user B' })).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Grant JIR3D to Fictional user B' }))
  expect(screen.getByText('After: Grant present')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Confirm change' }))
  expect(await screen.findByRole('button', { name: 'Remove JIR3D from Fictional user B' })).toBeDefined()
  await signOut(user)
  await signInAs(user, 'user-b@example.test')
  expect(await screen.findByRole('heading', { name: 'JIR3D dashboard' })).toBeDefined()
  await openMenu(user)
  expect(await screen.findByText('Fictional user B')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Access management' })).toBeNull()
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open navigation menu' }))
  await user.click(screen.getByRole('button', { name: 'Search 3D models' }))
  const search = screen.getByRole('searchbox', { name: 'Search 3D models' })
  await user.type(search, 'STIRRER')
  expect(screen.getByRole('heading', { name: 'Paint Stirrer' })).toBeDefined()
  expect(screen.queryByRole('heading', { name: 'Modular Corner Block' })).toBeNull()
  await user.clear(search)
  await user.type(search, 'unmatched')
  expect(screen.getByText('No examples match your search.')).toBeDefined()
  await user.clear(search)
  await openMenu(user)
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('heading', { name: 'Búsqueda de modelos 3D' })).toBeDefined()
  expect(screen.getByRole('link', { name: 'Ver modelo en Thingiverse' }).getAttribute('href')).toBe('https://www.thingiverse.com/thing:7444228')
  await user.click(screen.getByRole('button', { name: 'English' }))
  await user.keyboard('{Escape}')
  await signOut(user)
  await signInAs(user, 'admin@example.test')
  await user.click(await screen.findByRole('button', { name: 'Remove JIR3D from Fictional user B' }))
  await user.click(screen.getByRole('button', { name: 'Confirm change' }))
  expect(await screen.findByRole('button', { name: 'Grant JIR3D to Fictional user B' })).toBeDefined()
  await signOut(user)
  await signInAs(user, 'user-b@example.test')
  expect(await within(screen.getByRole('main')).findByText('This fictional user has no available applications.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Test direct JIR3D entry' }))
  expect(await screen.findByRole('heading', { name: 'Application access unavailable' })).toBeDefined()
}, 10000)

test('switches among granted applications from the navigation menu', async () => {
  mockApi()
  const user = userEvent.setup()
  render(<App />)
  await enableSetup(user)
  await signInAs(user, 'user-a@example.test')
  expect(await screen.findByRole('heading', { name: 'Your applications' })).toBeDefined()
  await openMenu(user)
  expect(await screen.findByText('Fictional user A')).toBeDefined()
  await user.click(within(screen.getByRole('region', { name: 'Available applications' })).getByRole('button', { name: 'Open example app' }))
  expect(await screen.findByRole('heading', { name: 'Example app' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Example app' }))
  await openMenu(user)
  await user.click(await screen.findByRole('button', { name: 'Open JIR3D' }))
  expect(await screen.findByRole('heading', { name: 'JIR3D dashboard' })).toBeDefined()
  await openMenu(user)
  expect(await screen.findByText('JIR3D — Current app')).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Open JIR3D' })).toBeNull()
})

test('provides keyboard-accessible JIR3D navigation and keeps manager controls scoped', async () => {
  mockApi()
  const user = userEvent.setup()
  render(<App />)
  await enableSetup(user)
  await signInAs(user, 'user-a@example.test')
  expect(await screen.findByRole('heading', { name: 'Your applications' })).toBeDefined()
  expect(screen.queryByRole('navigation', { name: 'JIR3D navigation' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Open JIR3D' }))
  const nav = await screen.findByRole('navigation', { name: 'JIR3D navigation' })
  await openMenu(user)
  expect(within(nav).getByRole('button', { name: 'JIR3D dashboard' }).getAttribute('aria-current')).toBe('page')
  expect(within(nav).queryByRole('button', { name: 'JIR3D access management' })).toBeNull()
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(within(nav).getByRole('button', { name: 'Open navigation menu' }))
  await user.click(within(nav).getByRole('button', { name: 'Open navigation menu' }))
  await user.click(within(nav).getByRole('button', { name: '3D model search' }))
  expect(screen.getByRole('heading', { name: '3D model search' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '3D model search' }))
  await user.click(within(nav).getByRole('button', { name: 'Open navigation menu' }))
  expect(within(nav).getByRole('button', { name: '3D model search' }).getAttribute('aria-current')).toBe('page')
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('navigation', { name: 'Navegación de JIR3D' })).toBeDefined()
  expect(within(nav).getByRole('button', { name: 'Panel de JIR3D' })).toBeDefined()
  await user.click(within(nav).getByRole('button', { name: 'Cerrar menú de navegación' }))
  expect(screen.queryByRole('button', { name: 'Panel de JIR3D' })).toBeNull()
  expect(document.activeElement).toBe(within(nav).getByRole('button', { name: 'Abrir menú de navegación' }))
})

test('searches local models from the JIR3D header and keeps search out of the platform', async () => {
  mockApi()
  const user = userEvent.setup()
  render(<App />)
  await enableSetup(user)
  await signInAs(user, 'user-a@example.test')
  await screen.findByRole('heading', { name: 'Your applications' })
  expect(screen.queryByRole('searchbox', { name: 'Search local 3D models' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Open JIR3D' }))
  const header = (await screen.findByRole('navigation', { name: 'JIR3D navigation' })).closest('header')
  expect(header).not.toBeNull()
  expect(screen.getByText(/LOCAL SIMULATION ONLY/).closest('header')).toBeNull()
  const search = screen.getByRole('searchbox', { name: 'Search local 3D models' })
  await user.type(search, 'STIRRER')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { name: '3D model search' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '3D model search' }))
  expect(screen.getByRole('heading', { name: 'Paint Stirrer' })).toBeDefined()
  expect(screen.queryByRole('heading', { name: 'Modular Corner Block' })).toBeNull()
  const pageSearch = screen.getByRole('searchbox', { name: 'Search 3D models' }) as HTMLInputElement
  expect(pageSearch.value).toBe('STIRRER')
  await user.clear(pageSearch)
  await user.type(pageSearch, 'corner')
  expect((search as HTMLInputElement).value).toBe('corner')
  expect(screen.getByRole('heading', { name: 'Modular Corner Block' })).toBeDefined()
  await openMenu(user)
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('searchbox', { name: 'Buscar modelos 3D locales' })).toBeDefined()
  await user.click(await screen.findByRole('button', { name: 'Todas las aplicaciones' }))
  expect(screen.queryByRole('searchbox', { name: 'Buscar modelos 3D locales' })).toBeNull()
})

test('provides platform navigation and restricts administration to the administrator', async () => {
  mockApi()
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Sign in to Rivera Ideas' })).toBeDefined()
  expect(screen.queryByRole('navigation', { name: 'Platform navigation' })).toBeNull()
  await enableSetup(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await screen.findByRole('heading', { name: 'Access management' })
  const nav = screen.getByRole('navigation', { name: 'Platform navigation' })
  await openMenu(user)
  expect(within(nav).getByRole('button', { name: 'Access management' }).getAttribute('aria-current')).toBe('page')
  expect(document.activeElement).toBe(within(nav).getByRole('button', { name: 'Close navigation menu' }))
  await user.click(within(nav).getByRole('button', { name: 'All applications' }))
  expect(await screen.findByRole('heading', { name: 'Your applications' })).toBeDefined()
  await openMenu(user)
  await user.click(within(nav).getByRole('button', { name: 'Access management' }))
  expect(await screen.findByRole('heading', { name: 'Access management' })).toBeDefined()
  await signOut(user)
  await signInAs(user, 'user-a@example.test')
  await screen.findByRole('heading', { name: 'Your applications' })
  const memberNav = screen.getByRole('navigation', { name: 'Platform navigation' })
  await openMenu(user)
  expect(within(memberNav).queryByRole('button', { name: 'Access management' })).toBeNull()
})

test('walks through manager assignment, invitation and delegated printer permission', async () => {
  mockApi()
  const user = userEvent.setup()
  render(<App />)
  await enableSetup(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  const config = await screen.findByRole('heading', { name: 'JIR3D manager assignment' })
  const section = config.closest('section')
  if (!section) throw new Error('Missing configuration')
  await user.click(within(section).getByRole('button', { name: 'Assign' }))
  await user.click(within(section).getByRole('button', { name: 'Confirm change' }))
  await user.click(await within(section).findByRole('button', { name: 'Fictional printer A — Pause: Not assigned' }))
  await user.click(within(section).getByRole('button', { name: 'Confirm change' }))
  expect(await within(section).findByRole('button', { name: 'Fictional printer A — Pause: Assigned' })).toBeDefined()
  await signOut(user)
  await signInAs(user, 'user-a@example.test')
  await user.click(await screen.findByRole('button', { name: 'Open JIR3D' }))
  await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))
  await user.click(within(screen.getByRole('navigation', { name: 'JIR3D navigation' })).getByRole('button', { name: 'JIR3D access management' }))
  await user.click(await screen.findByRole('button', { name: 'Send simulated invitation' }))
  expect(await screen.findByText('If eligible, the simulated invitation is available to the recipient.')).toBeDefined()
  await signOut(user)
  await user.click(screen.getByRole('button', { name: 'Simulate user C accepting an invitation' }))
  expect(await screen.findByText(/Invitation accepted and fictional user C created/)).toBeDefined()
  await signInAs(user, 'user-a@example.test')
  await user.click(await screen.findByRole('button', { name: 'Open JIR3D' }))
  await user.click(await screen.findByRole('button', { name: 'JIR3D access management' }))
  const person = (await screen.findByRole('heading', { name: 'New fictional user C' })).closest('section')
  if (!person) throw new Error('Missing participant')
  await user.click(within(person).getByRole('button', { name: 'Grant JIR3D application access — New fictional user C' }))
  await user.click(screen.getByRole('button', { name: 'Confirm change' }))
  await user.click(await within(person).findByRole('button', { name: 'New fictional user C — Fictional printer A — Pause: Not assigned' }))
  await user.click(screen.getByRole('button', { name: 'Confirm change' }))
  expect(await within(person).findByRole('button', { name: 'New fictional user C — Fictional printer A — Pause: Assigned' })).toBeDefined()
  expect(within(person).queryByRole('button', { name: /Start:/ })).toBeNull()
  await signOut(user)
  await signInAs(user, 'user-c@example.test')
  await screen.findByRole('heading', { name: 'JIR3D dashboard' })
  await user.selectOptions(screen.getByLabelText('Printer action'), 'pause')
  await user.click(screen.getByRole('button', { name: 'Check permission' }))
  expect(await screen.findByText(/Permission granted in the simulation/)).toBeDefined()
  await user.selectOptions(screen.getByLabelText('Printer action'), 'start')
  await user.click(screen.getByRole('button', { name: 'Check permission' }))
  expect(await screen.findByText('Permission not available in the simulation.')).toBeDefined()
}, 10000)

test('rejects non-fixture credentials locally and reports API failures', async () => {
  const fetchMock = mockApi()
  const user = userEvent.setup()
  render(<App />)
  await enableSetup(user)
  const calls = fetchMock.mock.calls.length
  await user.clear(screen.getByLabelText('Email address'))
  await user.type(screen.getByLabelText('Email address'), 'other@example.test')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(screen.getByRole('alert').textContent).toContain('fictional accounts')
  expect(fetchMock.mock.calls.length).toBe(calls)
  fetchMock.mockRejectedValueOnce(new Error('Unavailable'))
  await signInAs(user, 'admin@example.test')
  expect((await screen.findByRole('alert')).textContent).toContain('could not be confirmed')
  expect(screen.queryByRole('heading', { name: 'Access management' })).toBeNull()
})

test('requires a new review if the application grant changed meanwhile', async () => {
  const fetchMock = mockApi()
  const user = userEvent.setup()
  render(<App />)
  await enableSetup(user)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  await user.click(await screen.findByRole('button', { name: 'Grant JIR3D to Fictional user B' }))
  fetchMock.mockResolvedValueOnce(Response.json({ status: 'grant-changed' }))
  await user.click(screen.getByRole('button', { name: 'Confirm change' }))
  expect((await screen.findByRole('alert')).textContent).toContain('changed since your review')
  expect(screen.queryByRole('heading', { name: 'Review grant change' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Grant JIR3D to Fictional user B' })).toBeDefined()
})
