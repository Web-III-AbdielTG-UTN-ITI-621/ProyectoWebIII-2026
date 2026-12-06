import { Router } from 'express';
import { list, create } from '../controllers/messageController.js';
import { requireSession, requireProfile, allowRoles } from '../middlewares/auth.js';

const router = Router();
router.use(requireSession, requireProfile, allowRoles('student', 'supervisor', 'administrator'));
router.get('/:id', list);
router.post('/:id', create);
export default router;
