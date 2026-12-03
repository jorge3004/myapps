import { useState } from 'react';
import type { FormEvent } from 'react';
import { createPrinter } from '../api/client';

// La lista se actualiza sola: el backend publica `printer:list` por el stream.
export function AddPrinterForm({ token }: { token: string }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      await createPrinter(token, name);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <input placeholder="Nombre de la impresora" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit">Agregar impresora</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
