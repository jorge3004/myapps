import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { readPrinterStream } from '../api/stream';
import type { Printer, PrinterStateReport } from '../api/types';

export interface PrinterView {
  printer: Printer;
  state: PrinterStateReport | null;
  at: string | null;
}

export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting';

const RETRY_MS = 3000;

export function usePrinters(token: string, onUnauthorized: () => void) {
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [states, setStates] = useState<Record<string, { state: PrinterStateReport; at: string }>>({});
  const [connection, setConnection] = useState<ConnectionStatus>('connecting');

  useEffect(() => {
    const controller = new AbortController();

    async function run(): Promise<void> {
      while (!controller.signal.aborted) {
        try {
          setConnection('connecting');
          await readPrinterStream(
            token,
            (name, payload) => {
              setConnection('online');
              if (name === 'printer:list') {
                setPrinters((payload as { printers: Printer[] }).printers);
              } else {
                const event = payload as { printerId: string; state: PrinterStateReport; at: string };
                setStates((prev) => ({ ...prev, [event.printerId]: { state: event.state, at: event.at } }));
              }
            },
            controller.signal,
          );
        } catch (err) {
          if (controller.signal.aborted) return;
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            onUnauthorized();
            return;
          }
        }
        setConnection('reconnecting');
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }

    void run();
    return () => controller.abort();
  }, [token, onUnauthorized]);

  const views: PrinterView[] = printers.map((printer) => ({
    printer,
    state: states[printer.id]?.state ?? null,
    at: states[printer.id]?.at ?? null,
  }));
  return { views, connection };
}
