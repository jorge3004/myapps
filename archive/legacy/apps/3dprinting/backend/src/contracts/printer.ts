export const APP_ID = '3dprinting';

export const PRINTER_SCOPES = {
    read: `${APP_ID}:read:printers`,
    write: `${APP_ID}:write:printers`,
} as const;

export const PRINTER_STATUSES = ['offline', 'idle', 'printing', 'paused', 'error'] as const;
export type PrinterStatus = (typeof PRINTER_STATUSES)[number];

export interface Printer {
    id: string;
    name: string;
    isActive: boolean;
    status: PrinterStatus;
    lastSeen: string | null;
}

export interface PrinterTemperatures {
    nozzle: number | null;
    bed: number | null;
}

// Lo que el plugin de OctoPrint reporta al backend.
export interface PrinterStateReport {
    status: PrinterStatus;
    temperatures: PrinterTemperatures;
    progress: number | null;
    currentFile: string | null;
}

export const PRINTER_COMMANDS = ['start', 'pause', 'resume', 'cancel'] as const;
export type PrinterCommandType = (typeof PRINTER_COMMANDS)[number];

export interface PrinterCommand {
    id: string;
    printerId: string;
    type: PrinterCommandType;
    file?: string;
}

export function isPrinterStatus(value: unknown): value is PrinterStatus {
    return typeof value === 'string' && (PRINTER_STATUSES as readonly string[]).includes(value);
}

export function isPrinterCommandType(value: unknown): value is PrinterCommandType {
    return typeof value === 'string' && (PRINTER_COMMANDS as readonly string[]).includes(value);
}

// Respuesta al reporte del plugin: el siguiente comando a ejecutar, si lo hay.
export interface PrinterReportResponse {
    command: PrinterCommand | null;
}
