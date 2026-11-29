import { randomUUID } from 'node:crypto';
import type { PrinterCommand, PrinterCommandType } from '../contracts/printer';

// Cola en memoria: un comando pendiente por impresora (el último reemplaza al anterior).
const pending = new Map<string, PrinterCommand>();

export function enqueueCommand(printerId: string, type: PrinterCommandType, file?: string): PrinterCommand {
    const command: PrinterCommand = file === undefined
        ? { id: randomUUID(), printerId, type }
        : { id: randomUUID(), printerId, type, file };
    pending.set(printerId, command);
    return command;
}

export function takePendingCommand(printerId: string): PrinterCommand | undefined {
    const command = pending.get(printerId);
    pending.delete(printerId);
    return command;
}
