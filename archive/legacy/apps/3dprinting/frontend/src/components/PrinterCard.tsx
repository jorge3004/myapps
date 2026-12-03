import { useState } from 'react';
import { deletePrinter, sendCommand } from '../api/client';
import type { PrinterCommandType } from '../api/types';
import type { PrinterView } from '../hooks/usePrinters';

const ACTIONS: { type: PrinterCommandType; label: string; when: readonly string[] }[] = [
  { type: 'pause', label: 'Pausar', when: ['printing'] },
  { type: 'resume', label: 'Reanudar', when: ['paused'] },
  { type: 'cancel', label: 'Cancelar', when: ['printing', 'paused'] },
];

export function PrinterCard({ view, token }: { view: PrinterView; token: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const status = view.state?.status ?? view.printer.status;
  const progress = view.state?.progress ?? null;

  async function run(type: PrinterCommandType): Promise<void> {
    try {
      await sendCommand(token, view.printer.id, type);
      setMessage(`Comando «${type}» enviado`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Error desconocido');
    }
  }

  async function remove(): Promise<void> {
    if (!window.confirm(`¿Eliminar «${view.printer.name}»?`)) return;
    try {
      await deletePrinter(token, view.printer.id);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Error desconocido');
    }
  }

  return (
    <article>
      <h3>{view.printer.name}</h3>
      <p>Estado: {status}</p>
      {view.state && (
        <p>
          Boquilla: {view.state.temperatures.nozzle ?? '—'} °C · Cama: {view.state.temperatures.bed ?? '—'} °C
        </p>
      )}
      {progress !== null && <progress value={progress} max={100} aria-label="Progreso" />}
      {view.state?.currentFile && <p>Archivo: {view.state.currentFile}</p>}
      <p>{view.at ? `Actualizado: ${new Date(view.at).toLocaleTimeString()}` : 'Sin reportes aún'}</p>
      {ACTIONS.filter((a) => a.when.includes(status)).map((a) => (
        <button key={a.type} onClick={() => void run(a.type)}>
          {a.label}
        </button>
      ))}
      <button onClick={() => void remove()}>Eliminar</button>
      {message && <p>{message}</p>}
    </article>
  );
}
