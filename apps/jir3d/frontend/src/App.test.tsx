// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.documentElement.lang = 'en'
})

test('follows device changes until a manual choice, which survives reload', async () => {
  let dark = true
  const changes = document.createElement('div')
  vi.stubGlobal('matchMedia', () => ({
    get matches() { return dark },
    addEventListener: changes.addEventListener.bind(changes),
    removeEventListener: changes.removeEventListener.bind(changes),
  }))
  const user = userEvent.setup()
  const page = render(<App />)
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('system')
  dark = false
  fireEvent(changes, new Event('change'))
  await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  expect(localStorage.getItem('rivera-theme')).toBe('dark')
  page.unmount()
  render(<App />)
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('provides Spanish labels and reports an unavailable theme store', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('heading', { name: 'JIR3D está en desarrollo' })).toBeDefined()
  expect(document.documentElement.lang).toBe('es')
  await user.click(screen.getByRole('button', { name: 'Cambiar al tema oscuro' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(screen.getByRole('status').textContent).toContain('No se pudo guardar o leer')
})
