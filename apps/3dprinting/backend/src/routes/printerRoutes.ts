import { Router } from 'express';
import { requireScope, verifyToken } from '../auth/auth';
import * as controller from '../controllers/printerController';
import { streamPrinters } from '../controllers/streamController';

const router = Router();
const canRead = [verifyToken, requireScope('read', 'printers')];
const canWrite = [verifyToken, requireScope('write', 'printers')];

router.get('/', ...canRead, controller.listPrinters);
router.post('/', ...canWrite, controller.createPrinter);
router.get('/stream', ...canRead, streamPrinters);
router.get('/:id', ...canRead, controller.getPrinter);
router.patch('/:id', ...canWrite, controller.updatePrinter);
router.post('/:id/state', verifyToken, requireScope('report', 'printers'), controller.reportPrinterState);
router.post('/:id/commands', ...canWrite, controller.sendPrinterCommand);
router.delete('/:id', ...canWrite, controller.removePrinter);

export default router;
