import type { Request, Response } from 'express';
import type { ServerEventName, ServerEvents } from '../contracts/events';
import { snapshotStates, subscribe } from '../services/eventBus';
import { listPrinters } from '../services/printerService';

const HEARTBEAT_MS = 25_000;

function write<K extends ServerEventName>(res: Response, name: K, payload: ServerEvents[K]): void {
    res.write(`event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`);
}

export async function streamPrinters(req: Request, res: Response): Promise<void> {
    res.status(200).set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();

    write(res, 'printer:list', { printers: await listPrinters() });
    for (const state of snapshotStates()) write(res, 'printer:state', state);

    const unsubscribe = subscribe((name, payload) => write(res, name, payload));
    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);

    req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
    });
}
