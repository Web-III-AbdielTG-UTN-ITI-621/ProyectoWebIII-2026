
import {
    db,
    serverTimestamp
} from '../config/firebase.js';

import {
    createNotificationInTransaction,
    notifyRecipientsInTransaction
} from './notificationModel.js';

import {
    getPeriodConfigurationInTransaction
} from './periodModel.js';

import {
    getStaffRecipients,
    getAdministratorRecipients
} from '../services/notificationRecipients.js';

import {
    applicationPeriodId,
    canSupervise
} from '../validators/periodRules.js';

const collection = db.collection('messages');

const fail = (message, status = 403) =>
    Object.assign(new Error(message), { status });

export async function listMessages(applicationId) {

    const snapshot = await collection
        .where('applicationId', '==', applicationId)
        .get();

    return snapshot.docs
        .map(doc => ({
            id: doc.id,
            ...doc.data()
        }))
        .sort(
            (a, b) =>
                (a.createdAt?.seconds || 0) -
                (b.createdAt?.seconds || 0)
        );
}

export async function saveMessage(data) {

    const reference = collection.doc();

    return db.runTransaction(async tx => {

        const applicationSnapshot = await tx.get(
            db.collection('applications')
                .doc(data.applicationId)
        );

        const actor = await tx.get(
            db.collection('users').doc(data.authorId)
        );

        const config =
            await getPeriodConfigurationInTransaction(tx);

        if (!applicationSnapshot.exists) {
            throw fail('Solicitud no encontrada.', 404);
        }

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== data.authorRole
        ) {
            throw fail('No tienes permiso.');
        }

        const application = applicationSnapshot.data();

        if (
            !['student', 'supervisor', 'administrator']
                .includes(data.authorRole)
        ) {
            throw fail('No tienes permiso.');
        }

        if (
            data.authorRole === 'student' &&
            application.userId !== data.authorId
        ) {
            throw fail('No tienes permiso.');
        }

        if (
            data.authorRole === 'supervisor' &&
            !canSupervise(
                application,
                config,
                data.authorId
            )
        ) {
            throw fail('No tienes permiso.');
        }

        let recipients = [];
        let student = null;

        if (data.authorRole === 'student') {

            const period =
                config.periods[
                    applicationPeriodId(application)
                ];

            const supervisors = await getStaffRecipients(
                tx,
                period,
                application.academicCampus,
                'supervisors'
            );

            const administrators =
                await getAdministratorRecipients(tx);

            recipients = [
                ...supervisors,
                ...administrators
            ];

        } else {

            student = await tx.get(
                db.collection('users')
                    .doc(application.userId)
            );
        }

        tx.create(reference, {
            ...data,
            createdAt: serverTimestamp()
        });

        const notification = {
            type: 'application_message',
            title: 'Nuevo mensaje',
            message: `${data.authorName || 'Un usuario'} te ha enviado un mensaje relacionado con una solicitud.`,
            referenceId: data.applicationId,
            referenceType: 'application',
            eventKey: `application_message:${reference.id}`
        };

        if (data.authorRole === 'student') {

            notifyRecipientsInTransaction(
                tx,
                recipients,
                {
                    ...notification,
                    route: `/app/review/${data.applicationId}`
                }
            );

        } else if (
            student?.exists &&
            student.data().active &&
            student.data().role === 'student'
        ) {

            createNotificationInTransaction(tx, {
                ...notification,
                recipientId: application.userId,
                recipientRole: 'student',
                route: '/app'
            });
        }

        return {
            id: reference.id
        };
    });
}
