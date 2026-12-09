
import {
    listMyNotifications,
    countMyUnreadNotifications,
    readMyNotification,
    readAllMyNotifications
} from '../services/notificationService.js';

export async function listNotifications(req, res, next) {
    try {
        res.set('Cache-Control', 'no-store');

        const result = await listMyNotifications(req.user.uid);

        res.json(result);
    } catch (error) {
        next(error);
    }
}

export async function unreadCount(req, res, next) {
    try {
        res.set('Cache-Control', 'no-store');

        const result = await countMyUnreadNotifications(req.user.uid);

        res.json(result);
    } catch (error) {
        next(error);
    }
}

export async function readNotification(req, res, next) {
    try {
        const { id } = req.params;

        if (!/^[a-f0-9]{64}$/.test(id)) {
            return res.status(400).json({
                message: 'Identificador de notificación inválido.'
            });
        }

        const result = await readMyNotification(
            req.user.uid,
            id
        );

        res.json(result);
    } catch (error) {
        next(error);
    }
}

export async function readAllNotifications(req, res, next) {
    try {
        const result = await readAllMyNotifications(req.user.uid);

        res.json(result);
    } catch (error) {
        next(error);
    }
}
