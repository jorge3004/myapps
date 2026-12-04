export type Language = 'en' | 'es'

export const messages = {
  en: {
    language: 'Language',
    brandTag: 'Account portal',
    title: 'Sign in to Rivera Ideas',
    subtitle: 'Enter your email and password to continue with your Rivera Ideas account.',
    email: 'Email address',
    emailPlaceholder: 'name@example.invalid',
    password: 'Password',
    forgotPassword: 'Forgot password?',
    showPassword: 'Show password',
    signIn: 'Sign in',
    createAccount: 'Try local registration',
    unavailable: 'Sign-in and password recovery are not available yet.',
  },
  es: {
    language: 'Idioma',
    brandTag: 'Portal de cuenta',
    title: 'Inicia sesión en Rivera Ideas',
    subtitle: 'Ingresa tu correo electrónico y contraseña para continuar con tu cuenta de Rivera Ideas.',
    email: 'Correo electrónico',
    emailPlaceholder: 'nombre@ejemplo.invalid',
    password: 'Contraseña',
    forgotPassword: '¿Olvidaste tu contraseña?',
    showPassword: 'Mostrar contraseña',
    signIn: 'Iniciar sesión',
    createAccount: 'Probar registro local',
    unavailable: 'El inicio de sesión y la recuperación de contraseña aún no están disponibles.',
  },
} as const satisfies Record<Language, Record<string, string>>
