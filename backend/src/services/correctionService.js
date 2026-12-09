
import admin from 'firebase-admin';

import { randomUUID } from 'node:crypto';

import {
    db,
    serverTimestamp
} from '../config/firebase.js';

import {
    DOCUMENT_TYPES
} from '../validators/inputValidator.js';

import {
    canSupervise,
    initialConfiguration,
    fail
} from '../validators/periodRules.js';

import {
    createNotificationInTransaction
} from '../models/notificationModel.js';

const documentNames = {
    enrollment: 'documento de matrícula',
    application: 'formulario de solicitud',
    guarantor: 'documento del garante',
    socioeconomic_support: 'documento de respaldo socioeconómico'
};

export async function changeCorrection(
    applicationId,
    type,
    enabled,
    uid,
    role
) {

    if (
        !DOCUMENT_TYPES.includes(type) ||
        typeof enabled !== 'boolean'
    ) {
        throw fail('Corrección no válida.');
    }

    const ref = db.collection('applications')
        .doc(applicationId);

    const eventId = randomUUID();

    return db.runTransaction(async tx => {

        const applicationSnapshot = await tx.get(ref);

        const configurationSnapshot = await tx.get(
            db.collection('applicationPeriods')
                .doc('configuration')
        );

        const actor = await tx.get(
            db.collection('users').doc(uid)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== role ||
            !['supervisor', 'administrator'].includes(role)
        ) {
            throw fail('Acceso no autorizado.', 403);
        }

        const config = configurationSnapshot.exists
            ? configurationSnapshot.data()
            : initialConfiguration();

        if (
            !applicationSnapshot.exists ||
            (
                role === 'supervisor' &&
                !canSupervise(
                    applicationSnapshot.data(),
                    config,
                    uid
                )
            )
        ) {
            throw fail('Solicitud no encontrada.', 404);
        }

        const application = applicationSnapshot.data();

        if (application.status !== 'pending_review') {
            throw fail(
                'La solicitud no se encuentra pendiente de revisión.',
                409
            );
        }

        if (
            type === 'socioeconomic_support' &&
            application.scholarshipType !== 'nonScholarship'
        ) {
            throw fail('Documento no aplicable.');
        }

        const corrections = Array.isArray(
            application.correctionTypes
        )
            ? application.correctionTypes
            : [];

        const alreadyEnabled = corrections.includes(type);

        // No repetir cambios ni notificaciones.

        if (alreadyEnabled === enabled) {
            return {
                type,
                enabled
            };
        }

        const student = await tx.get(
            db.collection('users')
                .doc(application.userId)
        );

        tx.update(ref, {
            correctionTypes: enabled
                ? admin.firestore.FieldValue.arrayUnion(type)
                : admin.firestore.FieldValue.arrayRemove(type),
            updatedAt: serverTimestamp()
        });

        const documentName =
            documentNames[type] || 'documento solicitado';

        if (
            student.exists &&
            student.data().active &&
            student.data().role === 'student'
        ) {

            createNotificationInTransaction(tx, {
                recipientId: application.userId,
                recipientRole: 'student',

                type: enabled
                    ? 'document_correction_requested'
                    : 'document_correction_disabled',

                title: enabled
                    ? 'Corrección de documento solicitada'
                    : 'Corrección de documento cerrada',

                message: enabled
                    ? `Debes corregir y adjuntar nuevamente el ${documentName}.`
                    : `La opción de corrección del ${documentName} fue cerrada.`,

                referenceId: applicationId,
                referenceType: 'application',
                route: '/app',

                eventKey: `correction:${applicationId}:${type}:${eventId}`
            });
        }

        return {
            type,
            enabled
        };
    });
}
