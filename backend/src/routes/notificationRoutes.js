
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

export default router;
