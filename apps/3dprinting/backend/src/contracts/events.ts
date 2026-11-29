import type { Printer, PrinterStateReport } from './printer';

// Eventos servidor → cliente (SSE o sockets). Un mapa nombre → payload evita emitir eventos sin tipo.
export interface ServerEvents {
    'printer:state': { printerId: string; state: PrinterStateReport; at: string };
    'printer:list': { printers: Printer[] };
}

export type ServerEventName = keyof ServerEvents;

export const printerRoom = (printerId: string): string => `printer:${printerId}`;
