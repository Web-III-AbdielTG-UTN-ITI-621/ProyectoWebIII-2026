import { Router } from 'express';
import multer from 'multer';
import { list, create, detail, reply, image, claim, resolve, recipients } from '../controllers/supportController.js';import { requireSession, requireProfile, allowRoles } from '../middlewares/auth.js';

const router = Router();
const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
router.use(requireSession, requireProfile,
  allowRoles('student', 'supervisor', 'administrator', 'technician', 'delivery'));
router.get('/', list);
router.get('/recipients',
  allowRoles('student', 'administrator'), recipients);
router.post('/', allowRoles('student', 'administrator'), receive.single('file'), create);
router.get('/:id', detail);
router.post('/:id/messages', receive.single('file'), reply);
router.get('/:id/messages/:messageId/image', image);
router.patch('/:id/claim', allowRoles('supervisor', 'administrator'), claim);
router.patch('/:id/resolve',
  allowRoles('supervisor', 'administrator', 'technician', 'delivery'), resolve);
export default router;
