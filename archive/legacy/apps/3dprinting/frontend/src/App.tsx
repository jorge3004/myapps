import { useCallback, useState } from 'react';
import { AddPrinterForm } from './components/AddPrinterForm';
import { LoginForm } from './components/LoginForm';
import { PrinterCard } from './components/PrinterCard';
import { usePrinters } from './hooks/usePrinters';

const TOKEN_KEY = 'myapps3d.token';

function Dashboard({ token, onLogout }: { token: string; onLogout: () => void }) {
  const { views, connection } = usePrinters(token, onLogout);
  return (
    <>
      <p>
        Conexión: {connection} · <button onClick={onLogout}>Salir</button>
      </p>
      <AddPrinterForm token={token} />
      {views.length === 0 ? <p>No hay impresoras registradas.</p> : null}
      {views.map((view) => (
        <PrinterCard key={view.printer.id} view={view} token={token} />
      ))}
    </>
  );
}

export function App() {
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(TOKEN_KEY));

  const login = useCallback((next: string) => {
    sessionStorage.setItem(TOKEN_KEY, next);
    setToken(next);
  }, []);
  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, []);

  return (
    <main>
      <h1>3DPrinting</h1>
      {token ? <Dashboard token={token} onLogout={logout} /> : <LoginForm onLogin={login} />}
    </main>
  );
}
