// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OwnerRecoveryCode } from './OwnerRecoveryCode'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const code = `RI-TEST-${Array(5).fill('ABCDEF01').join('-')}`
const metadata = (generation: number | null, saved = false) => new Response(JSON.stringify({ generation, saved }), { status: 200 })
const issued = (generation: number) => new Response(JSON.stringify({ generation, code }), { status: 200 })

test('opening reads metadata only; one code requires one explicit saved acknowledgment and never posts or stores the code', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(metadata(null)).mockResolvedValueOnce(issued(1))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
  const checked = vi.fn()
  const user = userEvent.setup()
  render(<OwnerRecoveryCode language="en" onCheckStatus={checked} />)
  const issue = await screen.findByRole('button', { name: 'Generate one recovery code' })
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/administrator-setup/recovery-code/status')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await user.click(issue)
  await screen.findByText(code)
  const acknowledge = screen.getByRole('button', { name: 'Confirm code saved' })
  expect((acknowledge as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByLabelText('I saved this recovery code in a safe place'))
  await user.click(acknowledge)
  expect(fetchMock.mock.calls[2]?.[1].body).toBe(JSON.stringify({ generation: 1 }))
  expect(screen.queryByText(code)).toBeNull()
  expect(checked).toHaveBeenCalledTimes(2)
  expect(JSON.stringify(localStorage)).not.toContain(code)
})

test('reloading loses display and offers explicit replacement without issuing or revealing the old code', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(metadata(1)).mockResolvedValueOnce(issued(2))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<OwnerRecoveryCode language="en" onCheckStatus={() => {}} />)
  const replace = await screen.findByRole('button', { name: 'Replace missing code and invalidate the old one' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('checkbox')).toBeNull()
  await user.click(replace)
  await screen.findByText(code)
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/administrator-setup/recovery-code/replace')
  expect(fetchMock.mock.calls[1]?.[1].body).toBe(JSON.stringify({ generation: 1 }))
})

test('unknown issuance reads current metadata and requires explicit replacement, never automatically repeats', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(metadata(null)).mockRejectedValueOnce(new Error('Lost response'))
    .mockResolvedValueOnce(metadata(1))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<OwnerRecoveryCode language="en" onCheckStatus={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Generate one recovery code' }))
  await screen.findByRole('button', { name: 'Replace missing code and invalidate the old one' })
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect(fetchMock.mock.calls[2]?.[0]).toBe('/administrator-setup/recovery-code/status')
  expect(screen.queryByText(code)).toBeNull()
  expect(await screen.findByRole('alert')).toBeDefined()
})

test('a stale acknowledgment discards the old code and checkbox; unknown successful acknowledgment uses status rather than replay', async () => {
  for (const saved of [false, true]) {
    const fetchMock = vi.fn().mockResolvedValueOnce(metadata(null)).mockResolvedValueOnce(issued(1))
      .mockResolvedValueOnce(new Response(null, { status: saved ? 503 : 409 }))
      .mockResolvedValueOnce(metadata(saved ? 1 : 2, saved))
    vi.stubGlobal('fetch', fetchMock)
    const checked = vi.fn()
    const user = userEvent.setup()
    render(<OwnerRecoveryCode language="en" onCheckStatus={checked} />)
    await user.click(await screen.findByRole('button', { name: 'Generate one recovery code' }))
    await screen.findByText(code)
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Confirm code saved' }))
    await screen.findByRole('alert')
    expect(screen.queryByText(code)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(checked).toHaveBeenCalledTimes(2)
    cleanup()
  }
})
