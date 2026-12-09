
import { db, serverTimestamp } from '../config/firebase.js';

import {
    getPeriodConfigurationInTransaction
} from './periodModel.js';

import {
    canWorkAt,
    canSupervise
} from '../validators/periodRules.js';

import {
    hasActiveLoan
} from '../validators/returnNoticeRules.js';

import {
    getIncidentRecipients,
    notifyIncidentEvent
} from '../services/incidentNotificationService.js';

const collection = db.collection('incidents');

const fail = (message, status = 409) =>
    Object.assign(new Error(message), { status });

function canAccess(record, application, config, uid, role) {

    if (role === 'administrator') return true;

    if (role === 'student') {
        return record.userId === uid;
    }

    if (!application) return false;

    const campus =
        application.loanCampus ||
        application.academicCampus;

    if (role === 'supervisor') {
        return canSupervise(application, config, uid);
    }

    if (role === 'technician') {
        return canWorkAt(
            application,
            config,
            uid,
            'technicians',
            campus
        );
    }

    if (role === 'delivery') {
        return canWorkAt(
            application,
            config,
            uid,
            'returns',
            campus
        );
    }

    return false;
}


// CONSULTAR INCIDENCIAS

export async function getIncidents(role, userId) {

    return db.runTransaction(async tx => {

        const actor = await tx.get(
            db.collection('users').doc(userId)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== role
        ) {
            throw fail('No tienes permiso.', 403);
        }

        const query = role === 'student'
            ? collection.where('userId', '==', userId)
            : collection;

        const snapshot = await tx.get(query);

        const config =
            await getPeriodConfigurationInTransaction(tx);

        const records = [];

        for (const doc of snapshot.docs) {

            const record = doc.data();

            let application = null;

            if (record.applicationId) {

                const app = await tx.get(
                    db.collection('applications')
                        .doc(record.applicationId)
                );

                if (app.exists) {
                    application = app.data();
                }
            }

            if (
                canAccess(
                    record,
                    application,
                    config,
                    userId,
                    role
                )
            ) {
                records.push({
                    id: doc.id,
                    ...record
                });
            }
        }

        return records.sort(
            (a, b) =>
                (b.createdAt?.seconds || 0) -
                (a.createdAt?.seconds || 0)
        );
    });
}


// CREAR INCIDENCIA

export async function saveIncident(data) {

    return db.runTransaction(async tx => {

        const actor = await tx.get(
            db.collection('users').doc(data.userId)
        );

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== 'student'
        ) {
            throw fail('No tienes permiso.', 403);
        }

        const reference = collection.doc();

        const config =
            await getPeriodConfigurationInTransaction(tx);

        let recipients = {};

        const record = {
            ...data,
            status: 'open',
            createdAt: serverTimestamp()
        };

        if (data.type === 'equipment') {

            const applications = await tx.get(
                db.collection('applications')
                    .where('userId', '==', data.userId)
            );

            const loan = applications.docs.find(
                doc => hasActiveLoan(doc.data())
            );

            if (!loan) {
                throw fail('No tienes un préstamo activo.');
            }

            const application = loan.data();

            if (
                application.pendingIncident ||
                application.incidentPending
            ) {
                throw fail(
                    'Ya tienes una incidencia técnica pendiente.'
                );
            }

            const equipmentId =
                application.equipmentId ||
                application.assetCode;

            if (!equipmentId) {
                throw fail('No se encontró el equipo prestado.');
            }

            const equipment = await tx.get(
                db.collection('inventory').doc(equipmentId)
            );

            if (
                !equipment.exists ||
                equipment.data().currentLoanId !== loan.id ||
                equipment.data().status !== 'loaned'
            ) {
                throw fail(
                    'No se pudo verificar el préstamo del equipo.'
                );
            }

            record.applicationId = loan.id;
            record.equipmentId = equipmentId;
            record.assetCode = equipment.data().assetCode;

            record.campus =
                application.loanCampus ||
                application.academicCampus;

            recipients = await getIncidentRecipients(
                tx,
                application,
                config,
                'created'
            );

            tx.update(loan.ref, {
                pendingIncident: true,
                incidentId: reference.id
            });

        } else {

            recipients = await getIncidentRecipients(
                tx,
                null,
                config,
                'general_created'
            );
        }

        tx.create(reference, record);

        notifyIncidentEvent(
            tx,
            reference.id,
            record,
            data.type === 'equipment'
                ? 'created'
                : 'general_created',
            recipients
        );

        return {
            id: reference.id,
            status: 'open'
        };
    });
}


// RESOLVER INCIDENCIA GENERAL

export async function resolveIncident(id, uid, role) {

    return db.runTransaction(async tx => {

        const reference = collection.doc(id);

        const snapshot = await tx.get(reference);

        const actor = await tx.get(
            db.collection('users').doc(uid)
        );

        const config =
            await getPeriodConfigurationInTransaction(tx);

        if (
            !actor.exists ||
            !actor.data().active ||
            actor.data().role !== role
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Incidencia no encontrada.', 404);
        }

        const record = snapshot.data();

        if (record.status === 'resolved') {
            throw fail('La incidencia ya está resuelta.');
        }

        let application = null;

        if (record.applicationId) {

            const applicationRef =
                db.collection('applications')
                    .doc(record.applicationId);

            const app = await tx.get(applicationRef);

            if (app.exists) {
                application = app.data();
            }
        }

        if (
            !canAccess(
                record,
                application,
                config,
                uid,
                role
            )
        ) {
            throw fail(
                'No tienes permiso para esta incidencia.',
                403
            );
        }

        if (
            ![
                'administrator',
                'supervisor',
                'technician'
            ].includes(role)
        ) {
            throw fail(
                'No tienes permiso para resolver incidencias.',
                403
            );
        }

        if (
            record.type === 'equipment' &&
            record.applicationId
        ) {
            throw fail(
                'La incidencia requiere completar el proceso técnico.'
            );
        }

        tx.update(reference, {
            status: 'resolved',
            resolvedBy: uid,
            resolvedAt: serverTimestamp()
        });

        notifyIncidentEvent(
            tx,
            id,
            record,
            'resolved'
        );

        return {
            id,
            status: 'resolved'
        };
    });
}


// ACTUALIZAR INCIDENCIA TÉCNICA

export async function updateTechnicalIncident(
    id,
    input,
    uid,
    role
) {

    const {
        action,
        diagnosis,
        replacementAssetCode
    } = input || {};

    const actions = [
        'diagnose',
        'remote_resolution',
        'request_reception',
        'receive',
        'repair',
        'replace',
        'pickup'
    ];

    if (!actions.includes(action)) {
        throw fail('Acción no válida.', 400);
    }

    const allowedRoles = ['receive', 'pickup'].includes(action)
        ? ['delivery', 'administrator']
        : ['technician', 'administrator'];

    if (!allowedRoles.includes(role)) {
        throw fail('No tienes permiso.', 403);
    }

    const detail = typeof diagnosis === 'string'
        ? diagnosis.trim()
        : '';

    if (detail.length < 10 || detail.length > 1000) {
        throw fail(
            'Describe la operación entre 10 y 1000 caracteres.',
            400
        );
    }

    return db.runTransaction(async tx => {

        const reference = collection.doc(id);

        const snapshot = await tx.get(reference);

        const actor = await tx.get(
            db.collection('users').doc(uid)
        );

        const config =
            await getPeriodConfigurationInTransaction(tx);

        if (
            !actor.exists ||
            actor.data().active !== true ||
            actor.data().role !== role
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Incidencia no encontrada.', 404);
        }

        const record = snapshot.data();

        if (
            record.type !== 'equipment' ||
            !record.applicationId
        ) {
            throw fail('No es una incidencia técnica.');
        }

        const applicationRef =
            db.collection('applications')
                .doc(record.applicationId);

        const applicationSnapshot =
            await tx.get(applicationRef);

        if (!applicationSnapshot.exists) {
            throw fail('Préstamo no encontrado.', 404);
        }

        const application = applicationSnapshot.data();

        if (
            !canAccess(
                record,
                application,
                config,
                uid,
                role
            )
        ) {
            throw fail(
                'No tienes permiso para esta incidencia.',
                403
            );
        }

        if (
            !hasActiveLoan(application) ||
            !application.pendingIncident ||
            application.incidentId !== id
        ) {
            throw fail(
                'La incidencia no corresponde a un préstamo activo.'
            );
        }

        const equipmentId =
            application.equipmentId ||
            application.assetCode;

        if (!equipmentId) {
            throw fail('No se encontró el equipo asociado.');
        }

        if (
            action !== 'pickup' &&
            equipmentId !== record.equipmentId
        ) {
            throw fail(
                'El equipo original no corresponde a la incidencia.'
            );
        }

        const equipmentRef =
            db.collection('inventory').doc(equipmentId);

        const equipmentSnapshot =
            await tx.get(equipmentRef);

        if (!equipmentSnapshot.exists) {
            throw fail('Equipo no encontrado.', 404);
        }

        const equipment = equipmentSnapshot.data();

        if (equipment.currentLoanId !== record.applicationId) {
            throw fail('El equipo no corresponde al préstamo.');
        }

        const expectedStatus =
            action === 'pickup'
                ? 'reserved'
                : ['repair', 'replace'].includes(action)
                    ? 'maintenance'
                    : 'loaned';

        if (equipment.status !== expectedStatus) {
            throw fail(
                'El estado del equipo no permite esta operación.'
            );
        }

        // Obtener destinatarios antes de realizar escrituras.

        const recipients = await getIncidentRecipients(
            tx,
            application,
            config,
            action
        );


        // REGISTRAR DIAGNÓSTICO

        if (action === 'diagnose') {

            if (!['open', 'diagnosed'].includes(record.status)) {
                throw fail(
                    'No se puede diagnosticar esta incidencia.'
                );
            }

            tx.update(reference, {
                status: 'diagnosed',
                diagnosis: detail,
                diagnosedBy: uid,
                diagnosedAt: serverTimestamp()
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'diagnose',
                recipients
            );

            return {
                id,
                status: 'diagnosed'
            };
        }


        // RESOLVER REMOTAMENTE

        if (action === 'remote_resolution') {

            if (record.status !== 'diagnosed') {
                throw fail(
                    'Primero registra el diagnóstico.'
                );
            }

            tx.update(reference, {
                status: 'resolved',
                resolution: detail,
                resolutionType: 'remote',
                resolvedBy: uid,
                resolvedAt: serverTimestamp()
            });

            tx.update(applicationRef, {
                pendingIncident: false,
                incidentPending: false,
                incidentId: null
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'remote_resolution',
                recipients
            );

            return {
                id,
                status: 'resolved'
            };
        }


        // SOLICITAR RECEPCIÓN DEL EQUIPO

        if (action === 'request_reception') {

            if (record.status !== 'diagnosed') {
                throw fail(
                    'Primero registra el diagnóstico.'
                );
            }

            tx.update(reference, {
                status: 'awaiting_reception',
                receptionReason: detail,
                receptionRequestedBy: uid,
                receptionRequestedAt: serverTimestamp()
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'request_reception',
                recipients
            );

            return {
                id,
                status: 'awaiting_reception'
            };
        }


        // RECIBIR EQUIPO DAÑADO

        if (action === 'receive') {

            if (record.status !== 'awaiting_reception') {
                throw fail(
                    'La incidencia no está pendiente de recepción.'
                );
            }

            tx.update(reference, {
                status: 'in_repair',
                receptionNotes: detail,
                receivedBy: uid,
                receivedAt: serverTimestamp()
            });

            tx.update(equipmentRef, {
                status: 'maintenance',
                enabledForLoan: false,
                reason: detail,
                updatedBy: uid,
                updatedAt: serverTimestamp()
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'receive',
                recipients
            );

            return {
                id,
                status: 'in_repair'
            };
        }


        // REGISTRAR REPARACIÓN

        if (action === 'repair') {

            if (record.status !== 'in_repair') {
                throw fail(
                    'Primero registra la recepción del equipo.'
                );
            }

            if (!equipment.accessories?.charger) {
                throw fail(
                    'El equipo debe contar con su cargador.'
                );
            }

            tx.update(reference, {
                status: 'awaiting_pickup',
                resolutionType: 'repair',
                resolution: detail,
                repairedBy: uid,
                repairedAt: serverTimestamp()
            });

            tx.update(equipmentRef, {
                status: 'reserved',
                condition: 'good',
                enabledForLoan: false,
                reason: '',
                updatedBy: uid,
                updatedAt: serverTimestamp()
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'repair',
                recipients
            );

            return {
                id,
                status: 'awaiting_pickup'
            };
        }


        // SUSTITUIR EQUIPO DAÑADO

        if (action === 'replace') {

            if (record.status !== 'in_repair') {
                throw fail(
                    'Primero registra la recepción del equipo.'
                );
            }

            if (
                typeof replacementAssetCode !== 'string' ||
                !/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(
                    replacementAssetCode
                ) ||
                replacementAssetCode === equipmentId
            ) {
                throw fail(
                    'Selecciona un equipo de sustitución válido.',
                    400
                );
            }

            const replacementRef =
                db.collection('inventory')
                    .doc(replacementAssetCode);

            const replacementSnapshot =
                await tx.get(replacementRef);

            if (!replacementSnapshot.exists) {
                throw fail(
                    'El equipo de sustitución no existe.',
                    404
                );
            }

            const replacement =
                replacementSnapshot.data();

            if (
                replacement.status !== 'available' ||
                replacement.enabledForLoan === false ||
                replacement.currentLoanId ||
                !['good', 'excellent', 'fair'].includes(
                    replacement.condition
                ) ||
                !replacement.accessories?.charger
            ) {
                throw fail(
                    'El equipo de sustitución no está disponible.'
                );
            }

            if (
                !equipment.campus ||
                replacement.campus !== equipment.campus
            ) {
                throw fail(
                    'El equipo debe pertenecer a la misma sede.'
                );
            }

            tx.update(equipmentRef, {
                status: 'maintenance',
                condition: 'damaged',
                enabledForLoan: false,
                currentLoanId: null,
                reason: detail,
                updatedBy: uid,
                updatedAt: serverTimestamp()
            });

            tx.update(replacementRef, {
                status: 'reserved',
                enabledForLoan: false,
                currentLoanId: record.applicationId,
                updatedBy: uid,
                updatedAt: serverTimestamp()
            });

            tx.update(applicationRef, {
                equipmentId: replacementSnapshot.id,
                assetCode: replacement.assetCode
            });

            tx.update(reference, {
                status: 'awaiting_pickup',
                resolutionType: 'replacement',
                resolution: detail,
                replacementEquipmentId: replacementSnapshot.id,
                replacementAssetCode: replacement.assetCode,
                replacedBy: uid,
                replacedAt: serverTimestamp()
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'replace',
                recipients
            );

            return {
                id,
                status: 'awaiting_pickup'
            };
        }


        // ENTREGAR EQUIPO REPARADO O SUSTITUIDO

        if (action === 'pickup') {

            if (record.status !== 'awaiting_pickup') {
                throw fail(
                    'El equipo todavía no está listo para entregar.'
                );
            }

            const expectedEquipmentId =
                record.resolutionType === 'replacement'
                    ? record.replacementEquipmentId
                    : record.equipmentId;

            if (equipmentId !== expectedEquipmentId) {
                throw fail(
                    'El equipo no corresponde a la resolución.'
                );
            }

            if (
                role === 'delivery' &&
                !canWorkAt(
                    application,
                    config,
                    uid,
                    'delivery',
                    application.deliveryCampus ||
                    application.loanCampus
                )
            ) {
                throw fail(
                    'No tienes permiso para entregar este equipo.',
                    403
                );
            }

            const updates = {
                status: 'loaned',
                enabledForLoan: false,
                updatedBy: uid,
                updatedAt: serverTimestamp()
            };

            if (record.resolutionType === 'replacement') {
                updates.totalLoans =
                    (equipment.totalLoans || 0) + 1;
            }

            tx.update(equipmentRef, updates);

            tx.update(applicationRef, {
                status: 'delivered',
                pendingIncident: false,
                incidentPending: false,
                incidentId: null
            });

            tx.update(reference, {
                status: 'resolved',
                pickupNotes: detail,
                pickupBy: uid,
                pickupAt: serverTimestamp(),
                resolvedBy: uid,
                resolvedAt: serverTimestamp()
            });

            notifyIncidentEvent(
                tx,
                id,
                record,
                'pickup',
                recipients
            );

            return {
                id,
                status: 'resolved'
            };
        }
    });
}


// CONSULTAR EQUIPOS DISPONIBLES PARA SUSTITUCIÓN

export async function getReplacementEquipment(
    id,
    uid,
    role
) {

    if (!['technician', 'administrator'].includes(role)) {
        throw fail('No tienes permiso.', 403);
    }

    return db.runTransaction(async tx => {

        const actor = await tx.get(
            db.collection('users').doc(uid)
        );

        const incident = await tx.get(
            collection.doc(id)
        );

        const config =
            await getPeriodConfigurationInTransaction(tx);

        if (
            !actor.exists ||
            actor.data().active !== true ||
            actor.data().role !== role
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!incident.exists) {
            throw fail('Incidencia no encontrada.', 404);
        }

        const record = incident.data();

        if (
            record.status !== 'in_repair' ||
            !record.applicationId
        ) {
            throw fail(
                'La incidencia no permite una sustitución.'
            );
        }

        const application = await tx.get(
            db.collection('applications')
                .doc(record.applicationId)
        );

        if (
            !application.exists ||
            !canAccess(
                record,
                application.data(),
                config,
                uid,
                role
            )
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (
            !application.data().pendingIncident ||
            application.data().incidentId !== id
        ) {
            throw fail(
                'La incidencia no corresponde al préstamo.'
            );
        }

        const original = await tx.get(
            db.collection('inventory')
                .doc(record.equipmentId)
        );

        if (
            !original.exists ||
            original.data().status !== 'maintenance' ||
            original.data().currentLoanId !== record.applicationId
        ) {
            throw fail(
                'El equipo original no está en mantenimiento.'
            );
        }

        const campus = original.data().campus;

        if (!campus) {
            throw fail('No se pudo confirmar la sede.');
        }

        const inventory = await tx.get(
            db.collection('inventory')
                .where('status', '==', 'available')
        );

        return inventory.docs
            .map(doc => ({
                ...doc.data(),
                id: doc.id
            }))
            .filter(item =>
                item.campus === campus &&
                item.enabledForLoan !== false &&
                !item.currentLoanId &&
                ['good', 'excellent', 'fair'].includes(
                    item.condition
                ) &&
                item.accessories?.charger
            )
            .map(item => ({
                id: item.id,
                assetCode: item.assetCode,
                brand: item.brand,
                model: item.model
            }));
    });
}
