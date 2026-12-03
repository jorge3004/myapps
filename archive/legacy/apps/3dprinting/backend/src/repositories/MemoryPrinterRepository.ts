import { randomUUID } from 'node:crypto';
import type { Printer, PrinterStateReport } from '../contracts/printer';
import type { IPrinterRepository, NewPrinter } from './printerRepository';

export class MemoryPrinterRepository implements IPrinterRepository {
    private readonly printers = new Map<string, Printer>();

    async list(): Promise<Printer[]> {
        return [...this.printers.values()];
    }

    async findById(id: string): Promise<Printer | undefined> {
        return this.printers.get(id);
    }

    async create(data: NewPrinter): Promise<Printer> {
        const printer: Printer = { id: randomUUID(), name: data.name, isActive: true, status: 'offline', lastSeen: null };
        this.printers.set(printer.id, printer);
        return printer;
    }

    async update(id: string, data: Partial<Pick<Printer, 'name' | 'isActive'>>): Promise<Printer | undefined> {
        const current = this.printers.get(id);
        if (!current) return undefined;
        const updated: Printer = { ...current, ...data };
        this.printers.set(id, updated);
        return updated;
    }

    async remove(id: string): Promise<boolean> {
        return this.printers.delete(id);
    }

    async applyReport(id: string, report: PrinterStateReport, at: string): Promise<Printer | undefined> {
        const current = this.printers.get(id);
        if (!current) return undefined;
        const updated: Printer = { ...current, status: report.status, lastSeen: at };
        this.printers.set(id, updated);
        return updated;
    }
}
