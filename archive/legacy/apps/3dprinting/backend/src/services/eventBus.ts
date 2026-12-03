import type { ServerEventName, ServerEvents } from '../contracts/events';
import type { PrinterStateReport } from '../contracts/printer';

export type Listener = <K extends ServerEventName>(name: K, payload: ServerEvents[K]) => void;

const listeners = new Set<Listener>();
const latestStates = new Map<string, ServerEvents['printer:state']>();

export function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function publish<K extends ServerEventName>(name: K, payload: ServerEvents[K]): void {
    if (name === 'printer:state') {
        const state = payload as ServerEvents['printer:state'];
        latestStates.set(state.printerId, state);
    }
    for (const listener of listeners) listener(name, payload);
}

export function snapshotStates(): ServerEvents['printer:state'][] {
    return [...latestStates.values()];
}

export function forgetPrinter(printerId: string): void {
    latestStates.delete(printerId);
}

export function publishState(printerId: string, state: PrinterStateReport): void {
    publish('printer:state', { printerId, state, at: new Date().toISOString() });
}
