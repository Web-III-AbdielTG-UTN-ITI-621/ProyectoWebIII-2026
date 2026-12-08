
import { Router } from 'express';
import {
  list,
  create,
  submit,
  correction,
  report
} from '../controllers/applicationController.js';

import {
  requireSession,
  requireProfile,
  allowRoles
} from '../middlewares/auth.js';

const router = Router();

router.use(requireSession, requireProfile);

router.get(
  '/',
  allowRoles('student', 'supervisor', 'administrator'),
  list
);

router.get(
  '/report',
  allowRoles('supervisor', 'administrator'),
  report
);

router.post('/', allowRoles('student'), create);

router.post(
  '/:id/submit',
  allowRoles('student'),
  submit
);

router.patch(
  '/:id/correction',
  allowRoles('supervisor', 'administrator'),
  correction
);

export default router;

