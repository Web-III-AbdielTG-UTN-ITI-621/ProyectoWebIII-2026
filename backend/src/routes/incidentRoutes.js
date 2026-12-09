import { Router } from 'express';

import {
  list,
  create,
  resolve
} from '../controllers/incidentController.js';

import {
  requireSession,
  requireProfile,
  allowRoles
} from '../middlewares/auth.js';

import {
  updateTechnicalIncident,
  getReplacementEquipment
} from '../models/incidentModel.js';

const router = Router();

router.use(requireSession, requireProfile);

router.get(
  '/',
  allowRoles(
    'student',
    'supervisor',
    'administrator',
    'technician',
    'delivery'
  ),
  list
);

router.post(
  '/',
  allowRoles('student'),
  create
);

router.patch(
  '/:id/resolve',
  allowRoles('supervisor', 'administrator', 'technician'),
  resolve
);

router.get(
  '/:id/replacements',
  allowRoles('technician', 'administrator'),
  async (request, response, next) => {
    try {
      const result = await getReplacementEquipment(
        request.params.id,
        request.user.uid,
        request.profile.role
      );

      response.json(result);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/technical',
  allowRoles('technician', 'administrator', 'delivery'),
  async (request, response, next) => {
    try {
      const result = await updateTechnicalIncident(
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