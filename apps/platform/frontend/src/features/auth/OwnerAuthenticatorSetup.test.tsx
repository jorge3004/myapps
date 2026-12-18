// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OwnerAuthenticatorSetup } from './OwnerAuthenticatorSetup'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const enrollmentId = 'c'.repeat(32)
const pending = () => new Response(JSON.stringify({
  enrollmentId, expiresAt: Date.now() + 600_000, qrCode: 'data:image/png;base64,AAAA', manualKey: 'A'.repeat(32),
}), { status: 200 })

test('opening never generates or resumes a QR automatically; explicit confirmation preserves leading zeroes and checks server progress', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(pending()).mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
  const onCheckStatus = vi.fn()
  const user = userEvent.setup()
  render(<OwnerAuthenticatorSetup language="en" onCheckStatus={onCheckStatus} />)
  expect(fetchMock).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Start or resume authenticator setup' }))
  await screen.findByRole('img', { name: 'Scan this private test QR' })
  await user.type(screen.getByLabelText('Six-digit authenticator code'), '012345')
  await user.click(screen.getByRole('button', { name: 'Verify authenticator' }))
  expect(onCheckStatus).toHaveBeenCalledTimes(1)
  expect(JSON.parse(fetchMock.mock.calls[1]?.[1].body)).toEqual({ enrollmentId, code: '012345' })
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.queryByLabelText('Six-digit authenticator code')).toBeNull()
})

test('expired enrollment only creates a new QR after explicit replacement', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ enrollmentId }), { status: 409 }))
    .mockResolvedValueOnce(pending())
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<OwnerAuthenticatorSetup language="en" onCheckStatus={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Start or resume authenticator setup' }))
  await screen.findByRole('alert')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Replace pending QR and rescan' }))
  await screen.findByRole('img')
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/authenticator/restart')
  expect(fetchMock.mock.calls[1]?.[1].body).toBe(JSON.stringify({ enrollmentId }))
})

test('a pending deadline removes expired setup material without automatically rotating it', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
    enrollmentId, expiresAt: Date.now() - 1, qrCode: 'data:image/png;base64,AAAA', manualKey: 'A'.repeat(32),
  }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<OwnerAuthenticatorSetup language="en" onCheckStatus={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Start or resume authenticator setup' }))
  await screen.findByRole('alert')
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.queryByLabelText('Six-digit authenticator code')).toBeNull()
  expect(screen.getByRole('button', { name: 'Replace pending QR and rescan' })).toBeDefined()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test.each([400, 429, 503])('confirmation failure %s clears the code and never repeats or claims verification', async status => {
  const fetchMock = vi.fn().mockResolvedValueOnce(pending()).mockResolvedValueOnce(new Response(null, { status }))
  vi.stubGlobal('fetch', fetchMock)
  const onCheckStatus = vi.fn()
  const user = userEvent.setup()
  render(<OwnerAuthenticatorSetup language="en" onCheckStatus={onCheckStatus} />)
  await user.click(screen.getByRole('button', { name: 'Start or resume authenticator setup' }))
  await screen.findByRole('img')
  await user.type(screen.getByLabelText('Six-digit authenticator code'), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify authenticator' }))
  await screen.findByRole('alert')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(onCheckStatus).toHaveBeenCalledTimes(status === 503 ? 1 : 0)
  expect(screen.queryByText(/Authenticator verified\./)).toBeNull()
  const code = screen.queryByLabelText('Six-digit authenticator code')
  if (code) expect((code as HTMLInputElement).value).toBe('')
})
