import { Router } from 'express';
import { list, create, resolve } from '../controllers/incidentController.js';
import { requireSession, requireProfile, allowRoles } from '../middlewares/auth.js';

const router = Router();
router.use(requireSession, requireProfile);
router.get('/', allowRoles('student', 'supervisor', 'administrator', 'technician'), list);
router.post('/', allowRoles('student'), create);
router.patch('/:id/resolve', allowRoles('supervisor', 'administrator', 'technician'), resolve);
export default router;
