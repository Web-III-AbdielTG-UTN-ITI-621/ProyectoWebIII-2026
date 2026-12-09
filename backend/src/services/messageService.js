
import { getApplication } from '../models/applicationModel.js';

import {
    listMessages,
    saveMessage
} from '../models/messageModel.js';

import {
    supervisorCanAccess
} from '../models/periodModel.js';

async function checkAccess(applicationId, userId, role) {

    const snapshot = await getApplication(applicationId);

    const notFound = () => Object.assign(
        new Error('Solicitud no encontrada.'),
        { status: 404 }
    );

    if (!snapshot.exists) {
        throw notFound();
    }

    const application = snapshot.data();

    if (!['student', 'supervisor', 'administrator'].includes(role)) {
        throw notFound();
    }

    if (
        role === 'student' &&
        application.userId !== userId
    ) {
        throw notFound();
    }

    if (
        role === 'supervisor' &&
        !(await supervisorCanAccess(application, userId))
    ) {
        throw notFound();
    }

    return application;
}

export async function getConversation(
    applicationId,
    userId,
    role
) {

    await checkAccess(
        applicationId,
        userId,
        role
    );

    return listMessages(applicationId);
}

export async function postMessage(
    applicationId,
    text,
    userId,
    profile
) {

    await checkAccess(
        applicationId,
        userId,
        profile.role
    );

    const content = typeof text === 'string'
        ? text.trim()
        : '';

    if (content.length < 2 || content.length > 1000) {
        throw Object.assign(
            new Error(
                'Escribe un mensaje de 2 a 1000 caracteres.'
            ),
            { status: 400 }
        );
    }

    return saveMessage({
        applicationId,
        text: content,
        authorId: userId,
        authorName: profile.name || '',
        authorRole: profile.role
    });
}
