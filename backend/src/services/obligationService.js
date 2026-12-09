
import { db, serverTimestamp } from '../config/firebase.js';

import {
    createNotificationInTransaction
} from '../models/notificationModel.js';

const collection = db.collection('applications');

const fail = (message, status = 400) =>
    Object.assign(new Error(message), { status });

const accessoryNames = {
    charger: 'Cargador',
    case: 'Estuche',
    mouse: 'Mouse'
};

const titles = {
    late_return: 'Devolución fuera del plazo',
    missing_accessories: 'Accesorios faltantes'
};

function getObligations(id, application) {

    const records = [];

    function add(type, description) {

        const resolution =
            application.obligationResolutions?.[type];

        records.push({
            id: `${id}:${type}`,
            applicationId: id,

            studentName:
                application.applicantName || 'Estudiante',

            assetCode:
                application.assetCode || 'Sin equipo',

            campus:
                application.loanCampus ||
                application.academicCampus ||
                '',

            academicTerm:
                application.academicTerm ||
                application.periodId ||
                '',

            type,
            title: titles[type],
            description,

            status:
                resolution?.status === 'resolved'
                    ? 'resolved'
                    : 'pending',

            resolutionNotes:
                resolution?.notes || '',

            resolvedBy:
                resolution?.resolvedBy || null,

            resolvedAt:
                resolution?.resolvedAt?.toDate?.()
                    ?.toISOString() || null,

            returnedAt:
                application.returnedAt?.toDate?.()
                    ?.toISOString() || null
        });
    }

    if (application.status !== 'returned') {
        return records;
    }

    if (application.lateReturn === true) {

        add(
            'late_return',
            'El equipo fue devuelto después del plazo establecido.'
        );
    }

    if (
        application.accessoryVerification === true &&
        Array.isArray(application.missingAccessories) &&
        application.missingAccessories.length
    ) {

        const missing = application.missingAccessories
            .map(key => accessoryNames[key] || key);

        add(
            'missing_accessories',
            `Accesorios faltantes: ${missing.join(', ')}.`
        );
    }

    return records;
}

export async function listObligations() {

    const snapshot = await collection
        .where('status', '==', 'returned')
        .get();

    return snapshot.docs
        .flatMap(doc =>
            getObligations(doc.id, doc.data())
        )
        .sort((a, b) => {

            if (a.status !== b.status) {
                return a.status === 'pending' ? -1 : 1;
            }

            return String(b.returnedAt || '')
                .localeCompare(String(a.returnedAt || ''));
        });
}

export async function resolveObligation(
    applicationId,
    type,
    input,
    uid,
    role
) {

    if (role !== 'administrator') {
        throw fail('No tienes permiso.', 403);
    }

    if (!Object.hasOwn(titles, type)) {
        throw fail('Incumplimiento no válido.');
    }

    const notes =
        typeof input?.notes === 'string'
            ? input.notes.trim()
            : '';

    if (notes.length < 10 || notes.length > 500) {
        throw fail(
            'Indica una resolución de 10 a 500 caracteres.'
        );
    }

    return db.runTransaction(async tx => {

        const reference =
            collection.doc(applicationId);

        const actorRef =
            db.collection('users').doc(uid);

        const actor = await tx.get(actorRef);
        const snapshot = await tx.get(reference);

        if (
            !actor.exists ||
            actor.data().active !== true ||
            actor.data().role !== 'administrator'
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Solicitud no encontrada.', 404);
        }

        const application = snapshot.data();

        const obligations = getObligations(
            applicationId,
            application
        );

        const obligation = obligations.find(
            item => item.type === type
        );

        if (!obligation) {
            throw fail(
                'No existe este incumplimiento.',
                404
            );
        }

        if (obligation.status === 'resolved') {
            throw fail(
                'Este incumplimiento ya fue resuelto.',
                409
            );
        }

        const remaining = obligations.filter(
            item =>
                item.type !== type &&
                item.status === 'pending'
        );

        const changes = {
            [`obligationResolutions.${type}`]: {
                status: 'resolved',
                notes,
                resolvedBy: uid,
                resolvedAt: serverTimestamp()
            },

            obligationsReviewStatus:
                remaining.length ? 'pending' : 'resolved',

            obligationsUpdatedAt: serverTimestamp()
        };

        if (type === 'missing_accessories') {

            changes['accessoryReview.status'] =
                'resolved';

            changes['accessoryReview.resolvedAt'] =
                serverTimestamp();

            changes['accessoryReview.resolvedBy'] =
                uid;

            changes['accessoryReview.resolutionNotes'] =
                notes;
        }

        tx.update(reference, changes);

        createNotificationInTransaction(tx, {
            recipientId: application.userId,
            recipientRole: 'student',

            type: 'obligation_resolved',

            title: 'Incumplimiento resuelto',

            message:
                `Se completó la revisión de tu caso: ${titles[type]}. Resolución: ${notes}`,

            referenceId: applicationId,
            referenceType: 'application',
            route: '/app',

            eventKey:
                `obligation_resolved:${applicationId}:${type}`
        });

        return {
            applicationId,
            type,
            status: 'resolved',
            remaining: remaining.length
        };
    });
}
