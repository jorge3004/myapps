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
  expect(screen.getByText(/Owner-code entry, email verification and fictional-data password setup/)).toBeDefined()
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
