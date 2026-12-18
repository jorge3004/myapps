// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeProvider } from '@myapps/theme'
import { OwnerSetupPage } from './OwnerSetupPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function show() {
  return render(<OwnerSetupPage language="en" onLanguageChange={() => {}} onBack={() => {}} />, { wrapper: ThemeProvider })
}

test('owner code is submitted only in a POST body and readiness requires the returned cookie', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'account' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await screen.findByRole('button', { name: 'Authorize setup' })
  await user.type(screen.getByLabelText('One-time owner code'), 'a'.repeat(64))
  await user.click(screen.getByRole('button', { name: 'Authorize setup' }))
  expect(await screen.findByRole('heading', { name: 'Owner authorization confirmed' })).toBeDefined()
  expect(screen.getByText(/Owner-code entry, email verification, fictional-data password setup/)).toBeDefined()
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/administrator-setup/owner-code/exchange', expect.objectContaining({
    method: 'POST', redirect: 'error', body: JSON.stringify({ code: 'a'.repeat(64) }),
  }))
  expect(fetchMock.mock.calls[2]?.[0]).toBe('/administrator-setup/status')
  expect(screen.queryByLabelText('One-time owner code')).toBeNull()
  expect(JSON.stringify(localStorage)).not.toContain('a'.repeat(64))
})

test('a successful exchange without usable cookie authority does not claim authorization', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 403 }))
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await screen.findByRole('button', { name: 'Authorize setup' })
  const input = screen.getByLabelText('One-time owner code')
  await user.type(input, 'a'.repeat(64))
  await user.click(screen.getByRole('button', { name: 'Authorize setup' }))
  expect((await screen.findByRole('alert')).textContent).toContain('browser did not return valid setup authority')
  expect(screen.queryByRole('heading', { name: 'Owner authorization confirmed' })).toBeNull()
  expect((input as HTMLInputElement).value).toBe('')
})

test.each([403, 429, 503])('exchange failure %s is explicit and never automatically repeats the owner code', async status => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await screen.findByRole('button', { name: 'Authorize setup' })
  await user.type(screen.getByLabelText('One-time owner code'), 'a'.repeat(64))
  await user.click(screen.getByRole('button', { name: 'Authorize setup' }))
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.queryByRole('heading', { name: 'Owner authorization confirmed' })).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('final completion is explicit, posts an empty body and displays fresh-sign-in guidance only after confirmed success', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'completion' }), { status: 200 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  const finish = await screen.findByRole('button', { name: 'Complete initial administrator setup' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await user.click(finish)
  await screen.findByRole('heading', { name: 'Initial administrator setup completed' })
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/complete')
  expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: 'POST', credentials: 'same-origin', redirect: 'error', body: '{}' })
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(screen.getByText(/You are not signed in\. A fresh password-and-authenticator sign-in/)).toBeDefined()
  expect(screen.queryByRole('button', { name: 'Complete initial administrator setup' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Check current setup status' })).toBeNull()
  expect(screen.queryByLabelText('One-time owner code')).toBeNull()
})

test.each([403, 503])('completion failure %s reads current status and blocks replay when authority is unavailable', async status => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'completion' }), { status: 200 }))
    .mockResolvedValueOnce(new Response(null, { status }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: 'Complete initial administrator setup' }))
  await screen.findByRole('alert')
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect(fetchMock.mock.calls[2]?.[0]).toBe('/administrator-setup/status')
  expect(screen.queryByRole('heading', { name: 'Initial administrator setup completed' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Complete initial administrator setup' })).toBeNull()
  expect(screen.queryByLabelText('One-time owner code')).toBeNull()
})

test('unknown completion can only be retried manually after current authority still confirms the final step', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'completion' }), { status: 200 }))
    .mockRejectedValueOnce(new Error('Lost completion response'))
    .mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'completion' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: 'Complete initial administrator setup' }))
  await screen.findByRole('alert')
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect((screen.getByRole('button', { name: 'Complete initial administrator setup' }) as HTMLButtonElement).disabled).toBe(false)
  expect(screen.queryByRole('heading', { name: 'Initial administrator setup completed' })).toBeNull()
})

test('changed completion prerequisites follow current server progress, never a browser-selected final step', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'completion' }), { status: 200 }))
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'authenticator' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: 'Complete initial administrator setup' }))
  await screen.findByRole('button', { name: 'Start or resume authenticator setup' })
  expect(screen.queryByRole('button', { name: 'Complete initial administrator setup' })).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(3)
})

test('completion rate limits explain waiting and allow only a later manual retry', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ nextStep: 'completion' }), { status: 200 }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: 'Complete initial administrator setup' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Wait at least one minute')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('heading', { name: 'Initial administrator setup completed' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Complete initial administrator setup' }))
  await screen.findByRole('heading', { name: 'Initial administrator setup completed' })
  expect(fetchMock).toHaveBeenCalledTimes(3)
})
