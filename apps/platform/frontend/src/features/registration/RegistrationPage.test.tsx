// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render as renderComponent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'
import type { Language } from '../auth/messages'
import { ThemeProvider } from '../auth/ThemeProvider'
import { LocalTestBanner, LocalTesterInbox } from './LocalTesterInbox'
import { RegistrationPage } from './RegistrationPage'
import { VerificationPage } from './VerificationPage'
import { RecoveryPage } from './RecoveryPage'

function render(element: ReactElement) {
  return renderComponent(element, { wrapper: ThemeProvider })
}

function RegistrationHarness() {
  const [language, setLanguage] = useState<Language>('en')
  return <RegistrationPage onBack={() => {}} onRestart={() => {}} language={language} onLanguageChange={setLanguage} />
}

test('theme remains selected across registration and recovery screens and translates with the language', async () => {
  const user = userEvent.setup()
  const view = render(<RegistrationHarness />)
  await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('button', { name: 'Cambiar al tema claro' })).toBeDefined()
  view.rerender(<RecoveryPage language="es" onLanguageChange={() => {}} onBack={() => {}} />)
  expect(screen.getByRole('button', { name: 'Cambiar al tema claro' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.documentElement.lang = 'en'
})

test('submits synthetic email and shows a neutral pending screen without credentials', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({
    message: 'If this address is eligible, we may send verification instructions.',
  }), { status: 202 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<RegistrationHarness />)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { name: 'Check for verification instructions' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Check for verification instructions' }))
  expect(screen.getByText(/Only fictional setup values are accepted/)).toBeDefined()
  expect(document.querySelector('input[type="password"]')).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith('/registrations', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ email: 'user@example.test' }),
  }))
  await user.click(screen.getByRole('button', { name: 'Try a different address' }))
  expect(screen.getByRole('heading', { name: 'Try account registration' })).toBeDefined()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Try account registration' }))
})

test('rejects real addresses and reports API failure in the chosen language', async () => {
  const fetchMock = vi.fn(async () => new Response('', { status: 503 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<RegistrationHarness />)
  await user.click(screen.getByRole('button', { name: 'Español' }))
  const email = screen.getByLabelText('Correo electrónico sintético')
  await user.clear(email)
  await user.type(email, 'person@example.com')
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  expect(screen.getByRole('alert').textContent).toContain('dirección sintética')
  expect(fetchMock).not.toHaveBeenCalled()
  await user.clear(email)
  await user.type(email, 'bad..address@example.test')
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  expect(screen.getByRole('alert').textContent).toContain('dirección sintética')
  expect(fetchMock).not.toHaveBeenCalled()
  await user.clear(email)
  await user.type(email, 'user@example.test')
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  expect((await screen.findByRole('alert')).textContent).toContain('El registro no está disponible')
  expect(document.documentElement.lang).toBe('es')
})

test('simulated inbox requires the tester code and presents only local links', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({
    messages: [{ email: 'user@example.test', type: 'verification', token: 'a'.repeat(43) }],
  }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<><LocalTestBanner language="en" /><LocalTesterInbox language="en" /></>)
  expect(screen.getByText(/Use synthetic example.test addresses/)).toBeDefined()
  await user.click(screen.getByText('Tester-only simulated inbox'))
  await user.type(screen.getByLabelText('Temporary inbox code'), 'temporary-code')
  await user.click(screen.getByRole('button', { name: 'View simulated messages' }))
  const link = await screen.findByRole('link', { name: 'Open verification for user@example.test' })
  expect(link.getAttribute('href')).toBe(`/verify-email?lang=en#${'a'.repeat(43)}`)
  expect(fetchMock).toHaveBeenCalledWith('/local/inbox', {
    headers: { 'X-Local-Inbox-Code': 'temporary-code' },
  })
})

test('opening a link does not confirm it and setup checks readiness again before continuing', async () => {
  const fetchMock = vi.fn(async (path: string, _options: RequestInit) => path === '/email-verification/confirm'
    ? new Response(null, { status: 204 })
    : new Response(JSON.stringify({ email: 'user@example.test' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<VerificationPage kind="verification" token={'a'.repeat(43)} language="en" onLanguageChange={() => {}} onBack={() => {}} onRegistration={() => {}} onRestart={() => {}} />)
  expect(fetchMock).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeDefined()
  expect(screen.getByText('user@example.test')).toBeDefined()
  const confirmation = JSON.parse(String(fetchMock.mock.calls[0]?.[1].body)) as { marker: string }
  expect(confirmation.marker).toMatch(/^[a-f0-9]{32}$/)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByRole('heading', { name: 'Initial setup' })).toBeDefined()
  expect(fetchMock).toHaveBeenLastCalledWith('/initial-password-setup/readiness', expect.objectContaining({
    body: JSON.stringify({ marker: confirmation.marker }),
  }))
  expect(screen.getByLabelText('Password')).toBeDefined()
})

test('local setup rejects other values before sending and completes with fictional fixtures', async () => {
  const fetchMock = vi.fn(async (path: string) => {
    if (path === '/email-verification/confirm' || path === '/initial-password-setup/complete') return new Response(null, { status: 204 })
    return new Response(JSON.stringify({ email: 'user@example.test' }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<VerificationPage kind="verification" token={'a'.repeat(43)} language="en" onLanguageChange={() => {}} onBack={() => {}} onRegistration={() => {}} onRestart={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }))
  expect(screen.getByText(/Do not enter real names or passwords/)).toBeDefined()
  expect(screen.getByText(/given name Alex/)).toBeDefined()
  await user.type(screen.getByLabelText('Given name(s)'), 'Alex')
  await user.type(screen.getByLabelText('First last name'), 'Sample')
  await user.type(screen.getByLabelText('Password'), 'not a fixture')
  await user.click(screen.getByRole('button', { name: 'Complete setup' }))
  expect(screen.getByRole('alert').textContent).toContain('fictional test values')
  expect(fetchMock.mock.calls.filter(([path]) => path === '/initial-password-setup/complete')).toHaveLength(0)
  await user.type(screen.getByLabelText('Password'), 'local test password')
  await user.click(screen.getByRole('button', { name: 'Complete setup' }))
  expect(await screen.findByRole('heading', { name: 'Local setup simulated' })).toBeDefined()
  expect(screen.getByRole('status').textContent).toContain('No real password was saved')
  expect(fetchMock).toHaveBeenLastCalledWith('/initial-password-setup/complete', expect.objectContaining({ method: 'POST' }))
})

test('unknown setup outcome does not retry and offers recovery', async () => {
  const fetchMock = vi.fn(async (path: string) => {
    if (path === '/email-verification/confirm') return new Response(null, { status: 204 })
    if (path === '/initial-password-setup/complete') throw new Error('Connection lost')
    return new Response(JSON.stringify({ email: 'user@example.test' }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<VerificationPage kind="verification" token={'a'.repeat(43)} language="en" onLanguageChange={() => {}} onBack={() => {}} onRegistration={() => {}} onRestart={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }))
  await user.type(screen.getByLabelText('Given name(s)'), 'Alex')
  await user.type(screen.getByLabelText('First last name'), 'Sample')
  await user.type(screen.getByLabelText('Password'), 'local test password')
  await user.click(screen.getByRole('button', { name: 'Complete setup' }))
  expect((await screen.findByRole('alert')).textContent).toContain('could not determine whether setup completed')
  expect(screen.queryByRole('button', { name: 'Complete setup' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Request a setup email' })).toBeDefined()
  expect(fetchMock.mock.calls.filter(([path]) => path === '/initial-password-setup/complete')).toHaveLength(1)
})

test('a replaced setup cookie stops the earlier tab before continuing', async () => {
  let checks = 0
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    if (path === '/email-verification/confirm') return new Response(null, { status: 204 })
    checks++
    return checks === 1
      ? new Response(JSON.stringify({ email: 'user@example.test' }), { status: 200 })
      : new Response('{}', { status: 403 })
  }))
  const user = userEvent.setup()
  render(<VerificationPage kind="verification" token={'a'.repeat(43)} language="en" onLanguageChange={() => {}} onBack={() => {}} onRegistration={() => {}} onRestart={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }))
  expect((await screen.findByRole('alert')).textContent).toContain('browser permission changed')
  expect(screen.queryByText('user@example.test')).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Initial setup' })).toBeNull()
})

test('recovery shows a neutral result and rejects real addresses', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: 'Neutral' }), { status: 202 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<RecoveryPage language="en" onLanguageChange={() => {}} onBack={() => {}} />)
  const email = screen.getByLabelText('Synthetic email address')
  await user.clear(email)
  await user.type(email, 'user@example.com')
  await user.click(screen.getByRole('button', { name: 'Request setup email' }))
  expect(screen.getByRole('alert').textContent).toContain('synthetic address')
  expect(fetchMock).not.toHaveBeenCalled()
  await user.clear(email)
  await user.type(email, 'user@example.test')
  await user.click(screen.getByRole('button', { name: 'Request setup email' }))
  expect((await screen.findByRole('status')).textContent).toContain('may send')
  expect(fetchMock).toHaveBeenCalledWith('/initial-password-setup/restart', expect.objectContaining({
    body: JSON.stringify({ email: 'user@example.test' }),
  }))
})

test('an unknown confirmation outcome does not automatically retry', async () => {
  const fetchMock = vi.fn(async () => { throw new Error('Connection lost') })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<VerificationPage kind="verification" token={'a'.repeat(43)} language="en" onLanguageChange={() => {}} onBack={() => {}} onRegistration={() => {}} onRestart={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  expect((await screen.findByRole('alert')).textContent).toContain('could not determine the result')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Request a setup email' })).toBeDefined()
})

test('does not present malformed registration responses as successful', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 202 })))
  const user = userEvent.setup()
  render(<RegistrationHarness />)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Registration is unavailable')
  expect(screen.queryByRole('heading', { name: 'Check for verification instructions' })).toBeNull()
})

test('waits uniformly before resend and shows a neutral result', async () => {
  vi.useFakeTimers()
  const fetchMock = vi.fn(async () => ({ status: 202, json: async () => ({ message: 'Neutral response' }) }))
  vi.stubGlobal('fetch', fetchMock)
  render(<RegistrationHarness />)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue' })) })
  const button = screen.getByRole('button', { name: 'Request another email' }) as HTMLButtonElement
  expect(button.disabled).toBe(true)
  await act(async () => { await vi.advanceTimersByTimeAsync(59_999) })
  expect(button.disabled).toBe(true)
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(button.disabled).toBe(false)
  await act(async () => { fireEvent.click(button) })
  expect(fetchMock).toHaveBeenLastCalledWith('/email-verification/resend', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ email: 'user@example.test' }),
  }))
  expect(screen.getByRole('status').textContent).toContain('we may send a link')
  expect(button.disabled).toBe(true)
})

test('shows a resend failure rather than a success message', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/registrations'
    ? { status: 202, json: async () => ({ message: 'Neutral response' }) }
    : { status: 503 }))
  render(<RegistrationHarness />)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue' })) })
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Request another email' })) })
  expect(screen.getByRole('alert').textContent).toContain('unavailable')
  expect(screen.queryByRole('status')).toBeNull()
})
