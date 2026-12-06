import { Router } from 'express';
import { getRecord } from '../controllers/academicController.js';
import { requireSession, requireProfile, allowRoles } from '../middlewares/auth.js';

const router = Router();
router.use(requireSession, requireProfile);
router.get('/my-record', allowRoles('student'), getRecord);
export default router;
