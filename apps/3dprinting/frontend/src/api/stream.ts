import { ApiError } from './client';
import type { ServerEventName, ServerEvents } from './types';

export type StreamHandler = <K extends ServerEventName>(name: K, payload: ServerEvents[K]) => void;

const EVENT_NAMES: readonly ServerEventName[] = ['printer:list', 'printer:state'];

function isEventName(value: string): value is ServerEventName {
  return (EVENT_NAMES as readonly string[]).includes(value);
}

// EventSource no admite cabecera Authorization, por eso se lee el SSE con fetch.
export async function readPrinterStream(
  token: string,
  onEvent: StreamHandler,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/printers/stream', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
    signal,
  });
  if (!res.ok || !res.body) throw new ApiError(`Stream HTTP ${res.status}`, res.status);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    let end = buffer.indexOf('\n\n');
    while (end !== -1) {
      dispatch(buffer.slice(0, end), onEvent);
      buffer = buffer.slice(end + 2);
      end = buffer.indexOf('\n\n');
    }
  }
}

function dispatch(block: string, onEvent: StreamHandler): void {
  let name = '';
  let data = '';
  for (const line of block.split('\n')) {
    if (line.startsWith('event: ')) name = line.slice(7);
    else if (line.startsWith('data: ')) data += line.slice(6);
  }
  if (!isEventName(name) || data === '') return;
  onEvent(name, JSON.parse(data) as ServerEvents[typeof name]);
}
