// @vitest-environment jsdom
import { screen } from '@testing-library/dom'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
  document.documentElement.lang = 'en'
})

async function openWalkthrough(respond: (action: string, body?: Record<string, unknown>) => object) {
  vi.resetModules()
  document.body.innerHTML = '<main id="app"></main>'
  const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body)) as { action: string }
    return new Response(JSON.stringify(respond(body.action, body)), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  await import('../../backend/src/walkthrough/client')
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Temporary access code'), 'test-code')
  await user.click(screen.getByRole('button', { name: 'Open walkthrough' }))
  return { user, fetchMock }
}

test('walks through simulated verification and setup without real credential inputs', async () => {
  const { user } = await openWalkthrough((action) => {
    if (action === 'inbox') return { messages: [{ kind: 'verification', token: 'test-token', expiresAt: 2000000000000 }], offsetMs: 0 }
    const statuses: Record<string, string> = { register: 'neutral', inspect: 'valid', confirm: 'verified', complete: 'completed' }
    return { status: statuses[action] }
  })
  await screen.findByRole('heading', { name: 'Simulate registration' })
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await screen.findByRole('heading', { name: 'Check the simulated inbox' })
  await user.click(screen.getByRole('button', { name: 'Open simulated inbox' }))
  await screen.findByRole('heading', { name: 'Tester-only simulated inbox' })
  await user.click(screen.getByRole('button', { name: 'Open', exact: true }))
  await screen.findByRole('heading', { name: 'Confirm the simulated email' })
  await user.click(screen.getByRole('button', { name: 'Confirm', exact: true }))
  await screen.findByRole('heading', { name: 'Simulated email confirmed' })
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await screen.findByRole('heading', { name: 'Simulated initial setup' })
  expect(document.querySelector('input[type="password"]')).toBeNull()
  expect(screen.getByText(/Name collection and password entry are not implemented/)).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Simulate completion' }))
  await screen.findByRole('heading', { name: 'Simulation completed' })
  expect(screen.getByText(/No password was created and you are not signed in/)).toBeDefined()
})

test('offers restart after an expired setup and confirms a fresh setup permission', async () => {
  const { user } = await openWalkthrough((action, body) => {
    if (action === 'inbox') {
      return {
        messages: [
          { kind: 'verification', token: 'verification-token', expiresAt: 2000000000000 },
          { kind: 'restart', token: 'restart-token', expiresAt: 2000000000000 },
        ],
        offsetMs: 15 * 60_000,
      }
    }
    const statuses: Record<string, string> = {
      register: 'neutral',
      resend: 'neutral',
      restart: 'neutral',
      inspect: 'valid',
      confirm: body?.token === 'restart-token' ? 'ready' : 'verified',
      complete: 'expired',
    }
    return { status: statuses[action] }
  })

  await screen.findByRole('heading', { name: 'Simulate registration' })
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await screen.findByRole('heading', { name: 'Check the simulated inbox' })
  await user.click(screen.getByRole('button', { name: 'Open simulated inbox' }))
  await user.click(screen.getAllByRole('button', { name: 'Open', exact: true })[0]!)
  await user.click(screen.getByRole('button', { name: 'Confirm', exact: true }))
  await screen.findByRole('heading', { name: 'Simulated email confirmed' })
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await screen.findByRole('heading', { name: 'Simulated initial setup' })

  await user.click(screen.getByRole('button', { name: 'Simulate completion' }))
  expect(screen.getByRole('status').textContent).toContain('permission is invalid or expired')

  await user.click(screen.getByRole('button', { name: 'Request a setup restart' }))
  await user.click(screen.getByRole('button', { name: 'Open simulated inbox' }))
  await screen.findByRole('heading', { name: 'Tester-only simulated inbox' })
  const openButtons = screen.getAllByRole('button', { name: 'Open', exact: true })
  await user.click(openButtons[1]!)
  await screen.findByRole('heading', { name: 'Confirm the simulated restart' })
  await user.click(screen.getByRole('button', { name: 'Confirm', exact: true }))
  await screen.findByRole('heading', { name: 'Simulated initial setup' })
})

test('handles stale links and exposes resend and reset controls safely', async () => {
  vi.stubGlobal('confirm', vi.fn(() => true))
  const { user, fetchMock } = await openWalkthrough((action) => {
    if (action === 'inbox') {
      return { messages: [{ kind: 'verification', token: 'expired-token', expiresAt: 1000 }], offsetMs: 24 * 60 * 60_000 }
    }
    const statuses: Record<string, string> = { register: 'neutral', resend: 'neutral', inspect: 'expired', confirm: 'expired', reset: 'reset' }
    return { status: statuses[action] }
  })

  await screen.findByRole('heading', { name: 'Simulate registration' })
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await screen.findByRole('heading', { name: 'Check the simulated inbox' })
  await user.click(screen.getByRole('button', { name: 'Request another verification message' }))
  expect(screen.getByRole('status').textContent).toContain('No email was sent')

  await user.click(screen.getByRole('button', { name: 'Open simulated inbox' }))
  await user.click(screen.getByRole('button', { name: 'Open', exact: true }))
  await screen.findByRole('heading', { name: 'This simulated link is invalid, used, or expired' })

  await user.click(screen.getByRole('button', { name: 'Back', exact: true }))
  await screen.findByRole('heading', { name: 'Check the simulated inbox' })
  await user.click(screen.getByRole('button', { name: 'Clear all simulation data' }))
  await screen.findByRole('heading', { name: 'Simulate registration' })
  expect(fetchMock).toHaveBeenCalledWith('/api/action', expect.objectContaining({
    body: expect.stringContaining('"action":"reset"'),
  }))
})

test('rejects real email addresses and retains translated validation when switching language', async () => {
  const { user, fetchMock } = await openWalkthrough(() => ({ messages: [], offsetMs: 0 }))
  await screen.findByRole('heading', { name: 'Simulate registration' })
  const email = screen.getByLabelText('Synthetic email address')
  await user.clear(email)
  await user.type(email, 'person@example.com')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(screen.getByRole('alert').textContent).toContain('Enter a synthetic address')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'ES' }))
  expect(screen.getByRole('alert').textContent).toContain('Ingresa una dirección sintética')
  expect(document.documentElement.lang).toBe('es')
})

test('surfaces a malformed inbox response instead of showing an empty inbox', async () => {
  await openWalkthrough(() => ({}))
  expect((await screen.findByRole('alert')).textContent).toContain('The operation failed.')
  expect(screen.getByRole('heading', { name: 'Open the walkthrough' })).toBeDefined()
})
