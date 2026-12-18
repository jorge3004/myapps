// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccessScreen, type AccessState, type Language } from '../AccessScreen'
import LocalAccessPanel from './LocalAccessPanel'

function Harness() {
  const [language, setLanguage] = useState<Language>('en')
  const [access, setAccess] = useState<AccessState>('pending')
  return (
    <>
      <button onClick={() => setLanguage('es')}>Español</button>
      <AccessScreen state={access} language={language} />
      <LocalAccessPanel language={language} onAccessChange={setAccess} />
    </>
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function mockApi() {
  let granted = true
  const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body)) as { action: string; fixture?: string }
    if (new Headers(options.headers).get('X-Walkthrough-Code') !== 'test-code') return new Response('{}', { status: 403 })
    if (body.action === 'check') return Response.json({ status: body.fixture === 'member' && granted ? 'allowed' : 'access-denied' })
    if (body.action === 'revoke') granted = false
    if (body.action === 'restore') granted = true
    return Response.json({ status: body.action, granted })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('shows application access changes separately from fictional tester controls', async () => {
  const fetchMock = mockApi()
  const user = userEvent.setup()
  render(<Harness />)
  expect(screen.getByRole('heading', { name: 'JIR3D is under development' })).toBeDefined()
  await user.click(screen.getByRole('heading', { name: 'Local tester controls' }))
  await user.type(screen.getByLabelText('Temporary tester code'), 'test-code')
  await user.click(screen.getByRole('button', { name: 'Enable tester controls' }))
  const userA = await screen.findByRole('button', { name: 'Check user A' })
  expect(document.activeElement).toBe(userA)
  await user.click(userA)
  await screen.findByRole('heading', { name: 'Welcome to JIR3D' })
  await user.click(screen.getByRole('button', { name: 'Check user B' }))
  await screen.findByRole('heading', { name: 'Access unavailable' })
  await user.click(userA)
  await screen.findByRole('heading', { name: 'Welcome to JIR3D' })
  await user.click(screen.getByRole('button', { name: 'Remove access' }))
  await screen.findByRole('heading', { name: 'JIR3D is under development' })
  expect(screen.getByText('Last observed grant: absent.')).toBeDefined()
  await user.click(userA)
  await screen.findByRole('heading', { name: 'Access unavailable' })
  await user.click(screen.getByRole('button', { name: 'Restore access' }))
  await user.click(userA)
  await screen.findByRole('heading', { name: 'Welcome to JIR3D' })
  expect(fetchMock).toHaveBeenCalledWith('/local-access/action', expect.objectContaining({
    body: '{"action":"check","fixture":"member"}',
  }))
})

test('reports invalid codes and failed checks without showing access as allowed', async () => {
  const fetchMock = mockApi()
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByRole('heading', { name: 'Local tester controls' }))
  await user.type(screen.getByLabelText('Temporary tester code'), 'wrong')
  await user.click(screen.getByRole('button', { name: 'Enable tester controls' }))
  expect((await screen.findByRole('alert')).textContent).toContain('request failed')
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('alert').textContent).toContain('solicitud de prueba falló')
  const input = screen.getByLabelText('Código temporal de prueba')
  await user.clear(input)
  await user.type(input, 'test-code')
  await user.click(screen.getByRole('button', { name: 'Activar controles de prueba' }))
  const userA = await screen.findByRole('button', { name: 'Comprobar usuario A' })
  await user.click(userA)
  await screen.findByRole('heading', { name: 'Bienvenido a JIR3D' })
  fetchMock.mockRejectedValueOnce(new Error('Unavailable'))
  await user.click(userA)
  await screen.findByRole('heading', { name: 'No se pudo verificar el acceso' })
  expect(screen.getByRole('alert').textContent).toContain('solicitud de prueba falló')
})
