// Los tipos vienen del contrato del backend: si cambia, el frontend deja de compilar.
export type {
  Printer,
  PrinterCommand,
  PrinterCommandType,
  PrinterStateReport,
  PrinterStatus,
} from '../../../backend/src/contracts/printer';
export type { ServerEventName, ServerEvents } from '../../../backend/src/contracts/events';
