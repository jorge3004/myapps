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
  expect(await screen.findByRole('heading', { name: 'Fictional profile and password' })).toBeDefined()
  expect(fetchMock.mock.calls[3]?.[0]).toBe('/administrator-setup/initial-password/readiness')
  expect(screen.getByLabelText('Fictional test password')).toBeDefined()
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
  expect((await screen.findByRole('alert')).textContent).toContain('Browser setup permission or current owner authorization is unavailable')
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

async function openPasswordForm(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show(`#setup=${token}`)
  await user.click(await screen.findByRole('button', { name: 'Confirm setup link' }))
  await user.click(await screen.findByRole('button', { name: 'Continue' }))
  await screen.findByRole('heading', { name: 'Fictional profile and password' })
  return user
}

function passwordResponses() {
  return vi.fn().mockResolvedValueOnce(response({ nextStep: 'account' }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(response({ email: 'owner@example.test' }))
    .mockResolvedValueOnce(response({ email: 'owner@example.test' }))
}

test('setup restart is available after reload without an owner cookie and reports only neutral acceptance', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 202 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await user.click(screen.getByText('Restart unfinished setup'))
  await user.type(screen.getByLabelText('Synthetic account email'), 'owner@example.test')
  await user.click(screen.getByRole('button', { name: 'Request setup email' }))
  expect(await screen.findByText(/If this account needs initial setup/)).toBeDefined()
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/initial-password/restart/request')
  expect(fetchMock.mock.calls[1]?.[1].body).toBe(JSON.stringify({ email: 'owner@example.test' }))
})

test('a setup fragment in an existing tab only opens confirmation and uses its own endpoint', async () => {
  const fetchMock = passwordResponses()
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await screen.findByRole('button', { name: 'Request verification email' })
  act(() => {
    window.history.replaceState(null, '', `/administrator-setup#setup=${token}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  await screen.findByRole('button', { name: 'Confirm setup link' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(window.location.hash).toBe('')
  await user.click(screen.getByRole('button', { name: 'Confirm setup link' }))
  await screen.findByRole('button', { name: 'Continue' })
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/initial-password/restart/confirm')
})

test.each([204, 403, 503, 422])('password submission %s binds the marker, clears the password and never retries automatically', async status => {
  const fetchMock = passwordResponses().mockResolvedValueOnce(new Response(
    status === 503 ? JSON.stringify({ error: 'Outcome unknown' }) : null, { status },
  ))
  if (status === 204) fetchMock.mockResolvedValueOnce(response({ nextStep: 'recovery-code' }))
    .mockResolvedValueOnce(response({ generation: null, saved: false }))
  const user = await openPasswordForm(fetchMock)
  await user.type(screen.getByLabelText('Given name(s)'), 'Alex')
  await user.type(screen.getByLabelText('First last name'), 'Sample')
  await user.type(screen.getByLabelText('Fictional test password'), 'local test password')
  await user.click(screen.getByRole('button', { name: 'Save initial password' }))
  if (status === 204) {
    await screen.findByRole('heading', { name: 'Initial password saved' })
    await screen.findByText('Next required step: Recovery-code issuance.')
    expect(screen.getByText(/You are not signed in/)).toBeDefined()
  } else {
    await screen.findByRole('alert')
    expect(screen.queryByRole('heading', { name: 'Initial password saved' })).toBeNull()
  }
  expect(fetchMock).toHaveBeenCalledTimes(status === 204 ? 7 : 5)
  if (status === 204) expect(fetchMock.mock.calls[6]?.[0]).toBe('/administrator-setup/recovery-code/status')
  expect(fetchMock.mock.calls[4]?.[0]).toBe('/administrator-setup/initial-password/complete')
  const confirmation = JSON.parse(fetchMock.mock.calls[1]?.[1].body)
  expect(JSON.parse(fetchMock.mock.calls[4]?.[1].body)).toEqual({
    marker: confirmation.marker, givenNames: 'Alex', firstLastName: 'Sample', secondLastName: '', password: 'local test password',
  })

  const password = screen.queryByLabelText('Fictional test password')
  if (password) expect((password as HTMLInputElement).value).toBe('')
  expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toContain('local test password')
})

test('a known password-check outage retains the form for manual retry without claiming an unknown write succeeded', async () => {
  const fetchMock = passwordResponses().mockResolvedValueOnce(new Response(JSON.stringify({
    error: 'Password preparation unavailable', code: 'password-check-unavailable',
  }), { status: 503 }))
  const user = await openPasswordForm(fetchMock)
  await user.type(screen.getByLabelText('Given name(s)'), 'Alex')
  await user.type(screen.getByLabelText('First last name'), 'Sample')
  await user.type(screen.getByLabelText('Fictional test password'), 'local test password')
  await user.click(screen.getByRole('button', { name: 'Save initial password' }))
  expect((await screen.findByRole('alert')).textContent).toContain('You may submit manually while your permission remains valid')
  expect((screen.getByLabelText('Fictional test password') as HTMLInputElement).value).toBe('')
  expect(screen.getByRole('button', { name: 'Save initial password' })).toBeDefined()
  expect(fetchMock).toHaveBeenCalledTimes(5)
  expect(screen.queryByRole('heading', { name: 'Initial password saved' })).toBeNull()
})
