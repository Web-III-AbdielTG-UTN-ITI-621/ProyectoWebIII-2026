import { Router } from 'express';
import { openTemplate } from '../controllers/templateController.js';

const router = Router();
router.get('/:type', openTemplate);
export default router;
