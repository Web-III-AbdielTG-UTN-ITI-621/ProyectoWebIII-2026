import { Router } from 'express';

import {
  list,
  create,
  submit,
  correction,
  report,
  review
} from '../controllers/applicationController.js';

import {
  requireSession,
  requireProfile,
  allowRoles
} from '../middlewares/auth.js';

import { registerLoanOperation } from '../services/loanService.js';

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

router.post(
  '/',
  allowRoles('student'),
  create
);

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

router.patch(
  '/:id/review',
  allowRoles('supervisor', 'administrator'),
  review
);

router.patch(
  '/:id/operation',
  allowRoles('administrator', 'delivery'),
  async (request, response, next) => {
    try {
      const result = await registerLoanOperation(
        request.params.id,
        request.body,
        request.user.uid,
        request.profile.role
      );

      response.json(result);
    } catch (error) {
      next(error);
    }
  }
);

export default router;