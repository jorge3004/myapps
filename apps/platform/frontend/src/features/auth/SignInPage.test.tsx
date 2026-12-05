// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render as renderComponent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactElement } from 'react'
import type { Language } from './messages'
import { SignInPage } from './SignInPage'
import { ThemeProvider } from './ThemeProvider'

function render(element: ReactElement) {
  return renderComponent(element, { wrapper: ThemeProvider })
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

test('switches the sign-in screen and document language with the keyboard', async () => {
  const user = userEvent.setup()
  render(<SignInPage />)

  await user.tab()
  await user.tab()
  await user.keyboard('{Enter}')

  expect(screen.getByRole('heading', { name: 'Inicia sesión en Rivera Ideas' })).toBeDefined()
  expect(screen.getByLabelText('Correo electrónico')).toBeDefined()
  expect(screen.getByText('El inicio de sesión y la recuperación de contraseña aún no están disponibles.')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Español' }).getAttribute('aria-pressed')).toBe('true')
  expect(document.documentElement.lang).toBe('es')

  await user.click(screen.getByRole('button', { name: 'English' }))
  expect(screen.getByRole('heading', { name: 'Sign in to Rivera Ideas' })).toBeDefined()
  expect(document.documentElement.lang).toBe('en')
})

test('does not accept credentials or offer authentication before services exist', () => {
  render(<SignInPage />)

  expect(screen.getByLabelText('Email address')).toHaveProperty('disabled', true)
  expect(screen.getByLabelText('Password')).toHaveProperty('disabled', true)
  expect(screen.getByRole('button', { name: 'Sign in' })).toHaveProperty('disabled', true)
  expect(screen.getByRole('button', { name: 'Forgot password?' })).toHaveProperty('disabled', true)
  expect(screen.getByText('Sign-in and password recovery are not available yet.')).toBeDefined()
})

test('uses the app-provided language so it persists with registration', async () => {
  function SignInHarness() {
    const [language, setLanguage] = useState<Language>('en')
    return <SignInPage language={language} onLanguageChange={setLanguage} />
  }

  const user = userEvent.setup()
  render(<SignInHarness />)
  await user.click(screen.getByRole('button', { name: 'Español' }))
  expect(screen.getByRole('heading', { name: 'Inicia sesión en Rivera Ideas' })).toBeDefined()
  expect(screen.getByRole('button', { name: 'Español' }).getAttribute('aria-pressed')).toBe('true')
})

test('remembers a manual theme across page reloads', async () => {
  const user = userEvent.setup()
  const view = render(<SignInPage />)
  expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('system')
  await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem('rivera-theme')).toBe('dark')

  view.unmount()
  render(<SignInPage />)
  await user.click(screen.getByRole('button', { name: 'Switch to light theme' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(localStorage.getItem('rivera-theme')).toBe('light')
})

test('follows device changes until the theme is switched with the keyboard', async () => {
  let dark = true
  const changes = document.createElement('div')
  vi.stubGlobal('matchMedia', () => ({
    get matches() { return dark },
    addEventListener: changes.addEventListener.bind(changes),
    removeEventListener: changes.removeEventListener.bind(changes),
  }))
  const user = userEvent.setup()
  render(<SignInPage />)
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('system')

  dark = false
  fireEvent(changes, new Event('change'))
  expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeDefined()

  await user.tab()
  await user.tab()
  await user.tab()
  await user.keyboard('{Enter}')
  expect(localStorage.getItem('rivera-theme')).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')

  dark = true
  fireEvent(changes, new Event('change'))
  dark = false
  fireEvent(changes, new Event('change'))
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('reports when the theme preference cannot be saved', async () => {
  const user = userEvent.setup()
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  render(<SignInPage />)
  await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(screen.getByRole('status').textContent).toContain('could not be saved or read')
  write.mockRestore()
  await user.click(screen.getByRole('button', { name: 'Switch to light theme' }))
  expect(localStorage.getItem('rivera-theme')).toBe('light')
  expect(screen.queryByRole('status')).toBeNull()
})

test('reports when the saved theme cannot be read', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  render(<SignInPage />)
  expect(document.documentElement.dataset.theme).toBe('system')
  expect(screen.getByRole('status').textContent).toContain('could not be saved or read')
})

test('applies theme changes from another tab and reports invalid stored values', () => {
  localStorage.setItem('rivera-theme', 'invalid')
  render(<SignInPage />)
  expect(screen.getByRole('status').textContent).toContain('could not be saved or read')
  expect(document.documentElement.dataset.theme).toBe('system')
  fireEvent(window, new StorageEvent('storage', { key: 'rivera-theme', newValue: 'dark', storageArea: localStorage }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeDefined()
  expect(screen.queryByRole('status')).toBeNull()
})
