
import { Router } from 'express';

import {
    requireSession,
    requireProfile,
    allowRoles
} from '../middlewares/auth.js';

import {
    listNotifications,
    unreadCount,
    readNotification,
    readAllNotifications
} from '../controllers/notificationController.js';

import {
    registerPushToken,
    removePushToken,
    sendPushNotification
} from '../services/pushNotificationService.js';

const router = Router();

router.use(
    requireSession,
    requireProfile,

    allowRoles(
        'student',
        'administrator',
        'supervisor',
        'technician',
        'delivery'
    )
);

router.get('/', listNotifications);

router.get('/unread-count', unreadCount);

router.patch('/read-all', readAllNotifications);

router.patch('/:id/read', readNotification);


router.post(
    '/push-token',

    async (request, response, next) => {

        try {

            const result = await registerPushToken(
                request.user.uid,
                request.body?.token
            );

            response.json(result);

        } catch (error) {
            next(error);
        }
    }
);


router.delete(
    '/push-token',

    async (request, response, next) => {

        try {

            const result = await removePushToken(
                request.user.uid,
                request.body?.token
            );

            response.json(result);

        } catch (error) {
            next(error);
        }
    }
);


// Prueba de FCM únicamente para la cuenta autenticada.

router.post(
    '/push-test',

    async (request, response, next) => {

        try {

            response.json(
                await sendPushNotification(
                    request.user.uid
                )
            );

        } catch (error) {
            next(error);
        }
    }
);

export default router;
