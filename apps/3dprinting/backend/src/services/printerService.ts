import { isPrinterCommandType, isPrinterStatus } from '../contracts/printer';
import type { Printer, PrinterCommand, PrinterReportResponse, PrinterStateReport } from '../contracts/printer';
import { forgetPrinter, publish, publishState } from './eventBus';
import { enqueueCommand, takePendingCommand } from './commandQueue';
import type { IPrinterRepository } from '../repositories/printerRepository';
import { MemoryPrinterRepository } from '../repositories/MemoryPrinterRepository';

export class ValidationError extends Error {}

let repository: IPrinterRepository = new MemoryPrinterRepository();

export function setPrinterRepository(next: IPrinterRepository): void {
    repository = next;
}

function parseName(value: unknown): string {
    if (typeof value !== 'string' || value.trim().length === 0 || value.length > 100) {
        throw new ValidationError('name debe ser un texto de 1 a 100 caracteres');
    }
    return value.trim();
}

export const listPrinters = (): Promise<Printer[]> => repository.list();
export const getPrinter = (id: string): Promise<Printer | undefined> => repository.findById(id);
async function publishPrinterList(): Promise<void> {
    publish('printer:list', { printers: await repository.list() });
}

export async function removePrinter(id: string): Promise<boolean> {
    const removed = await repository.remove(id);
    if (removed) {
        forgetPrinter(id);
        await publishPrinterList();
    }
    return removed;
}

export async function createPrinter(input: { name?: unknown }): Promise<Printer> {
    const printer = await repository.create({ name: parseName(input.name) });
    await publishPrinterList();
    return printer;
}

export async function updatePrinter(id: string, input: { name?: unknown; isActive?: unknown }): Promise<Printer | undefined> {
    const patch: Partial<Pick<Printer, 'name' | 'isActive'>> = {};
    if (input.name !== undefined) patch.name = parseName(input.name);
    if (input.isActive !== undefined) {
        if (typeof input.isActive !== 'boolean') throw new ValidationError('isActive debe ser booleano');
        patch.isActive = input.isActive;
    }
    return repository.update(id, patch);
}

function nullableNumber(value: unknown, field: string): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new ValidationError(`${field} debe ser un número`);
    return value;
}

export function parseReport(input: unknown): PrinterStateReport {
    if (typeof input !== 'object' || input === null) throw new ValidationError('Reporte inválido');
    const body = input as Record<string, unknown>;
    if (!isPrinterStatus(body.status)) throw new ValidationError('status inválido');
    const temps = (typeof body.temperatures === 'object' && body.temperatures !== null ? body.temperatures : {}) as Record<string, unknown>;
    const currentFile = body.currentFile;
    if (currentFile !== undefined && currentFile !== null && typeof currentFile !== 'string') {
        throw new ValidationError('currentFile debe ser texto');
    }
    return {
        status: body.status,
        temperatures: { nozzle: nullableNumber(temps.nozzle, 'nozzle'), bed: nullableNumber(temps.bed, 'bed') },
        progress: nullableNumber(body.progress, 'progress'),
        currentFile: currentFile ?? null,
    };
}

export async function reportState(id: string, input: unknown): Promise<PrinterReportResponse | undefined> {
    const report = parseReport(input);
    const printer = await repository.applyReport(id, report, new Date().toISOString());
    if (!printer) return undefined;
    publishState(id, report);
    return { command: takePendingCommand(id) ?? null };
}

export async function sendCommand(id: string, input: { type?: unknown; file?: unknown }): Promise<PrinterCommand | undefined> {
    if (!isPrinterCommandType(input.type)) throw new ValidationError('type inválido');
    if (input.file !== undefined && typeof input.file !== 'string') throw new ValidationError('file debe ser texto');
    if (input.type === 'start' && !input.file) throw new ValidationError('start requiere file');
    if (!(await repository.findById(id))) return undefined;
    return enqueueCommand(id, input.type, input.file);
}
