// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@myapps/theme'
import { OwnerSetupPage } from './OwnerSetupPage'

const token = 'v'.repeat(43)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})
function show(fragment = '') {
  window.history.replaceState(null, '', `/administrator-setup${fragment}`)
  return render(<OwnerSetupPage language="en" onLanguageChange={() => {}} onBack={() => {}} />, { wrapper: ThemeProvider })
}
function response(body: object) { return new Response(JSON.stringify(body), { status: 200 }) }

test('opening a link only reads owner status; explicit confirmation checks a distinct marker-bound cookie before Continue', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(response({ email: 'owner@example.test' }))
    .mockResolvedValueOnce(response({ email: 'owner@example.test' }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show(`#verification=${token}`)
  await screen.findByRole('button', { name: 'Confirm email' })
  expect(window.location.hash).toBe('')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(screen.queryByLabelText('One-time owner code')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Confirm email' }))
  await screen.findByRole('heading', { name: 'Email verified' })
  const submitted = JSON.parse(fetchMock.mock.calls[1]?.[1].body)
  expect(submitted).toEqual({ token, marker: expect.stringMatching(/^[a-f0-9]{32}$/) })
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/email-verification/confirm')
  expect(fetchMock.mock.calls[2]?.[0]).toBe('/administrator-setup/initial-password/readiness')
  expect(JSON.parse(fetchMock.mock.calls[2]?.[1].body)).toEqual({ marker: submitted.marker })
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByText(/Password, authenticator and recovery enrollment are not connected/)).toBeDefined()
  expect(fetchMock.mock.calls[3]?.[0]).toBe('/administrator-setup/initial-password/readiness')
  expect(screen.queryByLabelText(/^Password$/)).toBeNull()
  expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toContain(token)
  expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toContain(submitted.marker)
})

test('a verification request is neutral, owner-gated and locally waits before another request', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(response({ nextStep: 'account' }))
    .mockResolvedValueOnce(new Response(null, { status: 202 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: 'Request verification email' }))
  expect(await screen.findByText(/If this account needs verification/)).toBeDefined()
  expect((screen.getByRole('button', { name: 'Request verification email' }) as HTMLButtonElement).disabled).toBe(true)
  expect(fetchMock.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ method: 'POST', body: '{}' }))
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('opening a fragment link in the already-open owner page displays confirmation without submitting it', async () => {
  const fetchMock = vi.fn().mockResolvedValue(response({ nextStep: 'account' }))
  vi.stubGlobal('fetch', fetchMock)
  show()
  await screen.findByRole('button', { name: 'Request verification email' })
  act(() => {
    window.history.replaceState(null, '', `/administrator-setup#verification=${token}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  await screen.findByRole('button', { name: 'Confirm email' })
  expect(window.location.hash).toBe('')
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test.each([400, 503])('confirmation %s never claims success or automatically retries', async status => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show(`#verification=${token}`)
  await user.click(await screen.findByRole('button', { name: 'Confirm email' }))
  await screen.findByRole('alert')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('heading', { name: 'Email verified' })).toBeNull()
})

test('missing or replaced permission never claims readiness or exposes the address', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show(`#verification=${token}`)
  await user.click(await screen.findByRole('button', { name: 'Confirm email' }))
  expect((await screen.findByRole('alert')).textContent).toContain('browser setup permission could not be checked')
  expect(screen.queryByRole('heading', { name: 'Email verified' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
})

test('test-inbox key travels only in its header and is cleared from the input', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(response({ nextStep: 'account' }))
    .mockResolvedValueOnce(response({ messages: [{ email: 'owner@example.test', type: 'verification', token }] }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await screen.findByRole('button', { name: 'Request verification email' })
  await user.click(screen.getByText('Developer test inbox'))
  await user.type(screen.getByLabelText('Private inbox code'), 'd'.repeat(64))
  await user.click(screen.getByRole('button', { name: 'Read test inbox' }))
  const link = await screen.findByRole('link', { name: 'Open verification link' })
  expect(link.getAttribute('href')).toBe(`/administrator-setup#verification=${token}`)
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/test-inbox')
  expect(fetchMock.mock.calls[1]?.[1].headers).toEqual({ 'X-Setup-Inbox-Code': 'd'.repeat(64) })
  await waitFor(() => expect((screen.getByLabelText('Private inbox code') as HTMLInputElement).value).toBe(''))
})
