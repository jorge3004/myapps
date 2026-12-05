export type AccessState = 'pending' | 'allowed' | 'denied' | 'unavailable'
export type Language = 'en' | 'es'

const copy = {
  en: {
    pending: { heading: 'JIR3D is under development', text: 'This is an early interface foundation. Accounts, printer access, and the demo are not available yet.' },
    allowed: { heading: 'Welcome to JIR3D', text: 'Application access is available. Printer access and other features are not available yet.' },
    denied: { heading: 'Access unavailable', text: 'This account cannot access JIR3D. Switching accounts and viewing available applications will be available when sign-in is ready.' },
    unavailable: { heading: 'Access could not be verified', text: 'Please try again later. Real sign-in and application access are not available yet.' },
  },
  es: {
    pending: { heading: 'JIR3D está en desarrollo', text: 'Esta es una base inicial de la interfaz. Las cuentas, el acceso a impresoras y la demostración aún no están disponibles.' },
    allowed: { heading: 'Bienvenido a JIR3D', text: 'El acceso a la aplicación está disponible. El acceso a impresoras y otras funciones aún no están disponibles.' },
    denied: { heading: 'Acceso no disponible', text: 'Esta cuenta no puede acceder a JIR3D. El cambio de cuenta y la vista de aplicaciones disponibles estarán disponibles cuando esté listo el inicio de sesión.' },
    unavailable: { heading: 'No se pudo verificar el acceso', text: 'Inténtalo más tarde. El inicio de sesión y el acceso real a la aplicación aún no están disponibles.' },
  },
} as const

export function AccessScreen({ state, language }: { state: AccessState; language: Language }) {
  const content = copy[language][state]
  return (
    <section className="notice" aria-live="polite">
      <h1>{content.heading}</h1>
      <p>{content.text}</p>
    </section>
  )
}
