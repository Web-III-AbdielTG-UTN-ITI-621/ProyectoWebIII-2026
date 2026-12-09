
import {
    db,
    serverTimestamp
} from '../config/firebase.js';

import {
    createNotificationInTransaction
} from './notificationModel.js';

const tickets = db.collection('supportTickets');

const fail = (message, status) =>
    Object.assign(new Error(message), { status });


// VALIDAR ACCESO

function canAccessTicket(ticket, role, userId) {

    if (ticket.userId === userId) {
        return true;
    }

    if (ticket.recipientId) {
        return ticket.recipientId === userId &&
            ticket.recipientRole === role;
    }

    if (role === 'administrator') {
        return true;
    }

    return role === 'supervisor' &&
        (
            !ticket.assignedTo ||
            ticket.assignedTo === userId
        );
}


// OBTENER DESTINATARIOS ACTIVOS

async function getActiveRecipient(
    tx,
    uid,
    expectedRole = null
) {

    if (!uid) return null;

    const snapshot = await tx.get(
        db.collection('users').doc(uid)
    );

    if (!snapshot.exists) return null;

    const profile = snapshot.data();

    if (!profile.active) return null;

    if (
        expectedRole &&
        profile.role !== expectedRole
    ) {
        return null;
    }

    return {
        uid,
        role: profile.role
    };
}


async function getTicketRecipients(
    tx,
    ticket,
    authorId
) {

    const recipients = [];

    // Conversaciones con destinatario específico.

    if (ticket.recipientId) {

        const targetId =
            ticket.userId === authorId
                ? ticket.recipientId
                : ticket.userId;

        const expectedRole =
            ticket.userId === authorId
                ? ticket.recipientRole
                : ticket.senderRole;

        const recipient = await getActiveRecipient(
            tx,
            targetId,
            expectedRole
        );

        if (recipient && recipient.uid !== authorId) {
            recipients.push(recipient);
        }

        return recipients;
    }

    // Respuestas de funcionarios al estudiante.

    if (ticket.userId !== authorId) {

        const recipient = await getActiveRecipient(
            tx,
            ticket.userId,
            ticket.senderRole || 'student'
        );

        if (recipient) {
            recipients.push(recipient);
        }

        return recipients;
    }

    // Conversación asignada a un funcionario.

    if (ticket.assignedTo) {

        const recipient = await getActiveRecipient(
            tx,
            ticket.assignedTo
        );

        if (
            recipient &&
            ['administrator', 'supervisor']
                .includes(recipient.role) &&
            recipient.uid !== authorId
        ) {
            recipients.push(recipient);
        }

        return recipients;
    }

    // Reportes generales sin funcionario asignado.

    const snapshot = await tx.get(
        db.collection('users')
            .where('active', '==', true)
    );

    for (const doc of snapshot.docs) {

        const user = doc.data();

        if (
            doc.id !== authorId &&
            ['administrator', 'supervisor']
                .includes(user.role) &&
            canAccessTicket(
                ticket,
                user.role,
                doc.id
            )
        ) {
            recipients.push({
                uid: doc.id,
                role: user.role
            });
        }
    }

    return recipients;
}


// CREAR NOTIFICACIONES

function notifySupport(
    tx,
    recipients,
    ticketId,
    eventKey,
    type,
    title,
    message
) {

    const processed = new Set();

    for (const recipient of recipients) {

        if (
            !recipient.uid ||
            processed.has(recipient.uid)
        ) {
            continue;
        }

        processed.add(recipient.uid);

        createNotificationInTransaction(tx, {
            recipientId: recipient.uid,
            recipientRole: recipient.role,
            type,
            title,
            message,
            referenceId: ticketId,
            referenceType: 'support',
            route: '/app/support',
            eventKey: `${eventKey}:${recipient.uid}`
        });
    }
}


// LISTAR REPORTES

export async function listSupportTickets(role, userId) {

    const query = role === 'student'
        ? tickets.where('userId', '==', userId)
        : tickets;

    const snapshot = await query.get();

    return snapshot.docs
        .map(doc => ({
            id: doc.id,
            ...doc.data()
        }))
        .filter(item =>
            canAccessTicket(item, role, userId)
        )
        .sort(
            (a, b) =>
                (
                    b.updatedAt?.seconds ||
                    b.updatedAt?._seconds ||
                    0
                ) -
                (
                    a.updatedAt?.seconds ||
                    a.updatedAt?._seconds ||
                    0
                )
        );
}


// CONSULTAR REPORTE

export async function readSupportTicket(
    id,
    role,
    userId
) {

    const snapshot = await tickets.doc(id).get();

    const ticket = snapshot.exists
        ? {
            id: snapshot.id,
            ...snapshot.data()
        }
        : null;

    if (
        !ticket ||
        !canAccessTicket(ticket, role, userId)
    ) {
        throw fail('El reporte no está disponible.', 404);
    }

    return ticket;
}


// CREAR CONVERSACIÓN

export async function createSupportTicket(
    userId,
    name,
    data,
    attachment,
    id
) {

    const ticket = tickets.doc(id);

    const message =
        ticket.collection('messages').doc();

    return db.runTransaction(async tx => {

        const actor = await tx.get(
            db.collection('users').doc(userId)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== data.senderRole
        ) {
            throw fail('No tienes permiso.', 403);
        }

        const record = {
            userId,
            studentName: name,
            senderRole: data.senderRole,
            recipientId: data.recipientId,
            recipientName: data.recipientName,
            recipientRole: data.recipientRole,
            category: data.category,
            subject: data.subject,
            status: data.recipientId
                ? 'active'
                : 'open',
            assignedTo: data.recipientId || null,
            assignedName: data.recipientName || '',
            lastMessage: data.description.slice(0, 180),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        };

        const recipients = await getTicketRecipients(
            tx,
            record,
            userId
        );

        if (data.recipientId && !recipients.length) {
            throw fail(
                'El destinatario no está disponible.',
                400
            );
        }

        tx.create(ticket, record);

        tx.create(message, {
            authorId: userId,
            authorName: name,
            authorRole: data.senderRole,
            text: data.description,
            ...attachment,
            createdAt: serverTimestamp()
        });

        notifySupport(
            tx,
            recipients,
            ticket.id,
            `support_created:${ticket.id}`,
            'support_created',
            'Nueva conversación de soporte',
            `${name || 'Un usuario'} ha iniciado una conversación contigo.`
        );

        return {
            id: ticket.id,
            status: record.status
        };
    });
}


// CONSULTAR MENSAJES

export async function readSupportMessages(id) {

    const snapshot = await tickets
        .doc(id)
        .collection('messages')
        .get();

    return snapshot.docs
        .map(doc => {

            const {
                imageKey,
                ...data
            } = doc.data();

            return {
                id: doc.id,
                ...data
            };
        })
        .sort(
            (a, b) =>
                (
                    a.createdAt?.seconds ||
                    a.createdAt?._seconds ||
                    0
                ) -
                (
                    b.createdAt?.seconds ||
                    b.createdAt?._seconds ||
                    0
                )
        );
}


// CONSULTAR MENSAJE CON IMAGEN

export async function readSupportMessage(id, messageId) {

    const snapshot = await tickets
        .doc(id)
        .collection('messages')
        .doc(messageId)
        .get();

    if (
        !snapshot.exists ||
        !snapshot.data().imageKey
    ) {
        throw fail('Imagen no encontrada.', 404);
    }

    return snapshot.data();
}


// ENVIAR MENSAJE

export async function saveSupportMessage(
    id,
    userId,
    profile,
    text,
    attachment
) {

    const ticketRef = tickets.doc(id);

    const messageRef =
        ticketRef.collection('messages').doc();

    await db.runTransaction(async tx => {

        const snapshot = await tx.get(ticketRef);

        const actor = await tx.get(
            db.collection('users').doc(userId)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== profile.role
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Reporte no encontrado.', 404);
        }

        const ticket = snapshot.data();

        if (
            !canAccessTicket(
                ticket,
                profile.role,
                userId
            )
        ) {
            throw fail('Reporte no disponible.', 404);
        }

        if (ticket.status === 'resolved') {
            throw fail(
                'Esta conversación ya está cerrada.',
                409
            );
        }

        const recipients = await getTicketRecipients(
            tx,
            ticket,
            userId
        );

        const update = {
            lastMessage: text
                ? text.slice(0, 180)
                : 'Imagen adjunta',
            updatedAt: serverTimestamp()
        };

        if (
            ticket.userId !== userId &&
            !ticket.assignedTo
        ) {
            Object.assign(update, {
                assignedTo: userId,
                assignedName: profile.name || 'Usuario',
                status: 'active'
            });
        }

        tx.create(messageRef, {
            authorId: userId,
            authorName: profile.name || 'Usuario',
            authorRole: profile.role,
            text,
            ...attachment,
            createdAt: serverTimestamp()
        });

        tx.update(ticketRef, update);

        notifySupport(
            tx,
            recipients,
            id,
            `support_message:${messageRef.id}`,
            'support_message',
            'Nuevo mensaje de soporte',
            `${profile.name || 'Un usuario'} te ha enviado un mensaje.`
        );
    });

    return {
        id: messageRef.id
    };
}


// ASIGNAR REPORTE

export async function claimSupportTicket(
    id,
    userId,
    name,
    role
) {

    const ref = tickets.doc(id);

    await db.runTransaction(async tx => {

        const snapshot = await tx.get(ref);

        const actor = await tx.get(
            db.collection('users').doc(userId)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== role ||
            !['administrator', 'supervisor'].includes(role)
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Reporte no encontrado.', 404);
        }

        const data = snapshot.data();

        if (
            !canAccessTicket(data, role, userId)
        ) {
            throw fail('Reporte no disponible.', 404);
        }

        if (data.recipientId) {
            throw fail(
                'Esta conversación tiene un destinatario específico.',
                409
            );
        }

        if (data.status === 'resolved') {
            throw fail(
                'El reporte ya está resuelto.',
                409
            );
        }

        if (
            data.assignedTo &&
            data.assignedTo !== userId
        ) {
            throw fail(
                'Otro usuario ya atiende este reporte.',
                409
            );
        }

        if (!data.assignedTo) {

            const recipient = await getActiveRecipient(
                tx,
                data.userId,
                data.senderRole || 'student'
            );

            tx.update(ref, {
                assignedTo: userId,
                assignedName: name || 'Supervisión',
                status: 'active',
                updatedAt: serverTimestamp()
            });

            notifySupport(
                tx,
                recipient ? [recipient] : [],
                id,
                `support_claimed:${id}`,
                'support_claimed',
                'Reporte en atención',
                `${name || 'Un funcionario'} está atendiendo tu reporte.`
            );
        }
    });

    return {
        id,
        status: 'active'
    };
}


// CERRAR CONVERSACIÓN

export async function closeSupportTicket(
    id,
    userId,
    role
) {

    const ref = tickets.doc(id);

    await db.runTransaction(async tx => {

        const snapshot = await tx.get(ref);

        const actor = await tx.get(
            db.collection('users').doc(userId)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== role ||
            role === 'student'
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Reporte no encontrado.', 404);
        }

        const data = snapshot.data();

        if (!canAccessTicket(data, role, userId)) {
            throw fail('Reporte no disponible.', 404);
        }

        if (data.recipientId) {

            if (data.recipientId !== userId) {
                throw fail(
                    'Solo el destinatario puede cerrar la conversación.',
                    403
                );
            }

        } else if (
            role !== 'administrator' &&
            data.assignedTo !== userId
        ) {
            throw fail(
                'Este reporte no está asignado a tu cuenta.',
                403
            );
        }

        if (data.status !== 'resolved') {

            const recipient = await getActiveRecipient(
                tx,
                data.userId,
                data.senderRole || 'student'
            );

            tx.update(ref, {
                status: 'resolved',
                resolvedAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            notifySupport(
                tx,
                recipient && recipient.uid !== userId
                    ? [recipient]
                    : [],
                id,
                `support_resolved:${id}`,
                'support_resolved',
                'Conversación finalizada',
                'Tu conversación de soporte fue cerrada correctamente.'
            );
        }
    });

    return {
        id,
        status: 'resolved'
    };
}
