import { Router } from 'express';
import { myProfile, saveProfile } from '../controllers/userController.js';
import { requireSession } from '../middlewares/auth.js';

const router = Router();
router.use(requireSession);
router.get('/profile', myProfile);
router.post('/profile', saveProfile);
export default router;
