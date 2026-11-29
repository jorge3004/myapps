import type { Printer, PrinterStateReport } from '../contracts/printer';

export interface NewPrinter {
    name: string;
}

export interface IPrinterRepository {
    list(): Promise<Printer[]>;
    findById(id: string): Promise<Printer | undefined>;
    create(data: NewPrinter): Promise<Printer>;
    update(id: string, data: Partial<Pick<Printer, 'name' | 'isActive'>>): Promise<Printer | undefined>;
    remove(id: string): Promise<boolean>;
    applyReport(id: string, report: PrinterStateReport, at: string): Promise<Printer | undefined>;
}
