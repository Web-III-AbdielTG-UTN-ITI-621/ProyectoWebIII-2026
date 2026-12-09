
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
    listMaintenance,
    registerMaintenance
} from '../services/maintenanceService.js';

import {
    requireSession,
    requireProfile,
    allowRoles
} from '../middlewares/auth.js';

import {
    registerLoanOperation
} from '../services/loanService.js';

import {
    listObligations,
    resolveObligation
} from '../services/obligationService.js';

const router = Router();

router.use(requireSession, requireProfile);

router.get(
    '/',
    allowRoles(
        'student',
        'supervisor',
        'administrator'
    ),
    list
);

router.get(
    '/report',
    allowRoles('supervisor', 'administrator'),
    report
);


// CONSULTAR INCUMPLIMIENTOS

router.get(
    '/obligations',
    allowRoles('administrator'),

    async (request, response, next) => {

        try {

            response.json(
                await listObligations()
            );

        } catch (error) {
            next(error);
        }
    }
);


// RESOLVER INCUMPLIMIENTO

router.patch(
    '/:id/obligations/:type',
    allowRoles('administrator'),

    async (request, response, next) => {

        try {

            const result = await resolveObligation(
                request.params.id,
                request.params.type,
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


// CONSULTAR EQUIPOS EN MANTENIMIENTO

router.get(
    '/maintenance',
    allowRoles('technician'),

    async (request, response, next) => {

        try {

            response.json(
                await listMaintenance(
                    request.user.uid
                )
            );

        } catch (error) {
            next(error);
        }
    }
);


// REGISTRAR MANTENIMIENTO

router.patch(
    '/maintenance/:id',
    allowRoles('technician'),

    async (request, response, next) => {

        try {

            const result = await registerMaintenance(
                request.params.id,
                request.body,
                request.user.uid
            );

            response.json(result);

        } catch (error) {
            next(error);
        }
    }
);


export default router;
