// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { Language } from '../auth/messages'
import { LocalTestBanner, LocalTesterInbox } from './LocalTesterInbox'
import { RegistrationPage } from './RegistrationPage'

function RegistrationHarness() {
  const [language, setLanguage] = useState<Language>('en')
  return <RegistrationPage onBack={() => {}} language={language} onLanguageChange={setLanguage} />
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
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
  expect(screen.getByText(/Verification confirmation, passwords, sign-in, and recovery are not available/)).toBeDefined()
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

test('simulated inbox requires the tester code and never presents a working link', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({
    messages: [{ email: 'user@example.test', type: 'verification-placeholder' }],
  }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<><LocalTestBanner language="en" /><LocalTesterInbox language="en" /></>)
  expect(screen.getByText(/Use synthetic example.test addresses/)).toBeDefined()
  await user.click(screen.getByText('Tester-only simulated inbox'))
  await user.type(screen.getByLabelText('Temporary inbox code'), 'temporary-code')
  await user.click(screen.getByRole('button', { name: 'View simulated messages' }))
  expect(await screen.findByText('Verification placeholder for user@example.test')).toBeDefined()
  expect(screen.queryByRole('link')).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith('/local/inbox', {
    headers: { 'X-Local-Inbox-Code': 'temporary-code' },
  })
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
