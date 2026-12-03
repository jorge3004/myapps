// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SignInPage } from './SignInPage'

afterEach(cleanup)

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
