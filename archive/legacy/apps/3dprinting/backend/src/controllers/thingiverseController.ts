import type { Request, Response } from 'express';
import { config } from '../config';
import { ThingiverseService, ThingiverseUpstreamError, ThingiverseValidationError } from '../services/thingiverseService';

let service: ThingiverseService | undefined;

// Se crea al primer uso para que el backend arranque aunque no haya token (solo falla /api/thingiverse).
function getService(): ThingiverseService {
    service ??= new ThingiverseService({ baseUrl: config.thingiverseUrl, token: config.thingiverseToken() });
    return service;
}

export function setThingiverseService(s: ThingiverseService | undefined): void {
    service = s;
}

function fail(res: Response, err: unknown): void {
    if (err instanceof ThingiverseValidationError) {
        res.status(400).json({ error: err.message });
    } else if (err instanceof ThingiverseUpstreamError) {
        res.status(err.status).json({ error: err.message });
    } else {
        res.status(500).json({ error: 'Internal error' });
    }
}

function intQuery(value: unknown, fallback: number): number {
    return typeof value === 'string' && value !== '' ? Number(value) : fallback;
}

export async function search(req: Request, res: Response): Promise<void> {
    try {
        const term = req.params.term;
        if (!term) throw new ThingiverseValidationError('Falta el término');
        res.json(await getService().search(term, intQuery(req.query.page, 1), intQuery(req.query.per_page, 9)));
    } catch (err) {
        fail(res, err);
    }
}

export async function getThing(req: Request, res: Response): Promise<void> {
    try {
        res.json(await getService().getThing(Number(req.params.id)));
    } catch (err) {
        fail(res, err);
    }
}
