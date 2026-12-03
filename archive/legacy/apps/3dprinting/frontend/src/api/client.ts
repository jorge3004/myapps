import type { Printer, PrinterCommand, PrinterCommandType } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function readError(res: Response): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
    return body.error;
  }
  return `HTTP ${res.status}`;
}

export async function login(username: string, password: string): Promise<string> {
  const res = await fetch('/identity/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, appId: '3dprinting' }),
  });
  if (!res.ok) throw new ApiError(await readError(res), res.status);
  const body: unknown = await res.json();
  if (typeof body === 'object' && body !== null && 'token' in body && typeof body.token === 'string') {
    return body.token;
  }
  throw new ApiError('Respuesta de login inválida', 502);
}

export async function sendCommand(
  token: string,
  printerId: string,
  type: PrinterCommandType,
): Promise<PrinterCommand> {
  const res = await fetch(`/api/printers/${encodeURIComponent(printerId)}/commands`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type }),
  });
  if (!res.ok) throw new ApiError(await readError(res), res.status);
  return (await res.json()) as PrinterCommand;
}

export async function createPrinter(token: string, name: string): Promise<Printer> {
  const res = await fetch('/api/printers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new ApiError(await readError(res), res.status);
  return (await res.json()) as Printer;
}

export async function deletePrinter(token: string, printerId: string): Promise<void> {
  const res = await fetch(`/api/printers/${encodeURIComponent(printerId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new ApiError(await readError(res), res.status);
}

export type { Printer };
