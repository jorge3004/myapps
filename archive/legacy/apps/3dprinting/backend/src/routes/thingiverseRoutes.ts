import { Router } from 'express';
import { requireScope, verifyToken } from '../auth/auth';
import * as controller from '../controllers/thingiverseController';

const router = Router();

router.get('/search/:term', verifyToken, requireScope('read', 'models'), controller.search);
router.get('/things/:id', verifyToken, requireScope('read', 'models'), controller.getThing);

export default router;
