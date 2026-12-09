
import { db, serverTimestamp } from '../config/firebase.js';
import { createHash } from 'node:crypto';

function notificationCollection(uid) {
    return db.collection('notifications')
        .doc(uid)
        .collection('items');
}

// Crear una notificación sin duplicarla.
export async function createNotification(data) {

    if (!data.recipientId || !data.title || !data.message || !data.eventKey) {
        throw new Error('Datos de notificación incompletos.');
    }

    const collection = notificationCollection(data.recipientId);

    const id = createHash('sha256')
        .update(data.eventKey)
        .digest('hex');

    const reference = collection.doc(id);

    try {
        await reference.create({
            recipientId: data.recipientId,
            recipientRole: data.recipientRole || null,
            type: data.type || 'general',
            title: data.title,
            message: data.message,
            referenceId: data.referenceId || null,
            referenceType: data.referenceType || null,
            route: data.route || '/app',
            eventKey: data.eventKey,
            read: false,
            readAt: null,
            createdAt: serverTimestamp()
        });

    } catch (error) {

        // El evento ya generó una notificación.
        if (error.code !== 6 && error.code !== 'already-exists') {
            throw error;
        }
    }

    return id;
}

// Obtener las últimas notificaciones del usuario.
export async function getNotifications(uid) {

    const snapshot = await notificationCollection(uid)
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();

    return snapshot.docs.map(doc => {

        const data = doc.data();

        return {
            ...data,
            id: doc.id,
            createdAt: data.createdAt?.toDate()?.toISOString() || null,
            readAt: data.readAt?.toDate()?.toISOString() || null
        };
    });
}

// Obtener cantidad de notificaciones sin leer.
export async function getUnreadCount(uid) {

    const snapshot = await notificationCollection(uid)
        .where('read', '==', false)
        .count()
        .get();

    return snapshot.data().count;
}

// Marcar una notificación como leída.
export async function markNotificationAsRead(uid, notificationId) {

    const reference = notificationCollection(uid)
        .doc(notificationId);

    return db.runTransaction(async transaction => {

        const snapshot = await transaction.get(reference);

        if (!snapshot.exists) {
            const error = new Error('Notificación no encontrada.');
            error.status = 404;
            throw error;
        }

        if (!snapshot.data().read) {

            transaction.update(reference, {
                read: true,
                readAt: serverTimestamp()
            });
        }

        return { success: true };
    });
}

// Marcar todas las notificaciones como leídas.
export async function markAllNotificationsAsRead(uid) {

    const snapshot = await notificationCollection(uid)
        .where('read', '==', false)
        .get();

    const documents = snapshot.docs;

    for (let i = 0; i < documents.length; i += 400) {

        const batch = db.batch();

        documents.slice(i, i + 400).forEach(doc => {

            batch.update(doc.ref, {
                read: true,
                readAt: serverTimestamp()
            });
        });

        await batch.commit();
    }

    return {
        success: true,
        updated: documents.length
    };
}


export function createNotificationInTransaction(tx, data) {

    if (
        !data.recipientId ||
        !data.title ||
        !data.message ||
        !data.eventKey
    ) {
        throw new Error('Datos de notificación incompletos.');
    }

    const id = createHash('sha256')
        .update(data.eventKey)
        .digest('hex');

    const reference = notificationCollection(
        data.recipientId
    ).doc(id);

    tx.create(reference, {
        recipientId: data.recipientId,
        recipientRole: data.recipientRole || null,
        type: data.type || 'general',
        title: data.title,
        message: data.message,
        referenceId: data.referenceId || null,
        referenceType: data.referenceType || null,
        route: data.route || '/app',
        eventKey: data.eventKey,
        read: false,
        readAt: null,
        createdAt: serverTimestamp()
    });

    return id;
}


export function notifyRecipientsInTransaction(
    tx,
    recipients,
    data
) {

    const unique = [
        ...new Map(
            recipients.map(user => [user.uid, user])
        ).values()
    ];

    for (const user of unique) {

        createNotificationInTransaction(tx, {
            ...data,
            recipientId: user.uid,
            recipientRole: user.role,
            eventKey: `${data.eventKey}:${user.uid}`
        });
    }
}


