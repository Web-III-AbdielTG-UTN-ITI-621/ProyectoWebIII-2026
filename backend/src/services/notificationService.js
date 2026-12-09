
import {
    createNotification,
    getNotifications,
    getUnreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead
} from '../models/notificationModel.js';

export async function notifyUser(data) {
    return createNotification(data);
}

export async function notifyUsers(users, data) {
    const recipients = [...new Map(
        users.map(user => [user.uid, user])
    ).values()];

    return Promise.all(
        recipients.map(user =>
            notifyUser({
                ...data,
                recipientId: user.uid,
                recipientRole: user.role,
                eventKey: `${data.eventKey}:${user.uid}`
            })
        )
    );
}

export async function listMyNotifications(uid) {
    const [notifications, unreadCount] = await Promise.all([
        getNotifications(uid),
        getUnreadCount(uid)
    ]);

    return {
        notifications,
        unreadCount
    };
}

export async function countMyUnreadNotifications(uid) {
    return {
        unreadCount: await getUnreadCount(uid)
    };
}

export async function readMyNotification(uid, notificationId) {
    return markNotificationAsRead(uid, notificationId);
}

export async function readAllMyNotifications(uid) {
    return markAllNotificationsAsRead(uid);
}
