import type { Request, Response } from 'express';
import * as service from '../services/printerService';

function idParam(req: Request): string {
    const id = req.params.id;
    if (!id) throw new service.ValidationError('Falta el parámetro id');
    return id;
}

function fail(res: Response, err: unknown): void {
    if (err instanceof service.ValidationError) {
        res.status(400).json({ error: err.message });
        return;
    }
    res.status(500).json({ error: 'Internal error' });
}

export async function listPrinters(_req: Request, res: Response): Promise<void> {
    try {
        res.json(await service.listPrinters());
    } catch (err) {
        fail(res, err);
    }
}

export async function getPrinter(req: Request, res: Response): Promise<void> {
    try {
        const printer = await service.getPrinter(idParam(req));
        if (!printer) {
            res.status(404).json({ error: 'Printer not found' });
            return;
        }
        res.json(printer);
    } catch (err) {
        fail(res, err);
    }
}

export async function createPrinter(req: Request, res: Response): Promise<void> {
    try {
        res.status(201).json(await service.createPrinter(req.body ?? {}));
    } catch (err) {
        fail(res, err);
    }
}

export async function updatePrinter(req: Request, res: Response): Promise<void> {
    try {
        const printer = await service.updatePrinter(idParam(req), req.body ?? {});
        if (!printer) {
            res.status(404).json({ error: 'Printer not found' });
            return;
        }
        res.json(printer);
    } catch (err) {
        fail(res, err);
    }
}

export async function removePrinter(req: Request, res: Response): Promise<void> {
    try {
        const removed = await service.removePrinter(idParam(req));
        if (!removed) {
            res.status(404).json({ error: 'Printer not found' });
            return;
        }
        res.status(204).end();
    } catch (err) {
        fail(res, err);
    }
}

export async function reportPrinterState(req: Request, res: Response): Promise<void> {
    try {
        const result = await service.reportState(idParam(req), req.body);
        if (!result) {
            res.status(404).json({ error: 'Printer not found' });
            return;
        }
        res.json(result);
    } catch (err) {
        fail(res, err);
    }
}

export async function sendPrinterCommand(req: Request, res: Response): Promise<void> {
    try {
        const command = await service.sendCommand(idParam(req), req.body ?? {});
        if (!command) {
            res.status(404).json({ error: 'Printer not found' });
            return;
        }
        res.status(202).json(command);
    } catch (err) {
        fail(res, err);
    }
}
