
import { db, serverTimestamp } from '../config/firebase.js';

import {
    getPeriodConfiguration,
    getPeriodConfigurationInTransaction
} from '../models/periodModel.js';

import {
    staffSites
} from '../validators/periodRules.js';

import {
    canonicalCampus
} from '../validators/campusCatalog.js';

import {
    validateAccessories
} from '../validators/loanAccessoryRules.js';

import {
    notifyRecipientsInTransaction
} from '../models/notificationModel.js';

import {
    getAdministratorRecipients
} from './notificationRecipients.js';

const collection = db.collection('inventory');

const fail = (message, status = 400) =>
    Object.assign(new Error(message), { status });


function authorizedSites(config, uid) {

    return new Set(
        Object.values(config.periods || {})
            .flatMap(period =>
                staffSites(period, uid, 'technicians')
            )
            .map(canonicalCampus)
            .filter(Boolean)
    );
}


export async function listMaintenance(uid) {

    const config = await getPeriodConfiguration();

    const sites = authorizedSites(config, uid);

    const snapshot = await collection
        .where('status', '==', 'maintenance')
        .get();

    return snapshot.docs
        .filter(doc => {

            const equipment = doc.data();

            return !equipment.currentLoanId &&
                sites.has(
                    canonicalCampus(equipment.campus)
                );
        })
        .map(doc => {

            const equipment = doc.data();

            return {
                id: doc.id,
                assetCode: equipment.assetCode,
                brand: equipment.brand,
                model: equipment.model,
                campus: equipment.campus,
                condition: equipment.condition,
                status: equipment.status,
                reason: equipment.reason || '',
                accessories: equipment.accessories || {},
                lastMaintenance:
                    equipment.lastMaintenance || null
            };
        });
}


export async function registerMaintenance(id, input, uid) {

    if (!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(id)) {
        throw fail('Equipo no encontrado.', 404);
    }

    const diagnosis =
        typeof input?.diagnosis === 'string'
            ? input.diagnosis.trim()
            : '';

    const repair =
        typeof input?.repair === 'string'
            ? input.repair.trim()
            : '';

    const condition = input?.condition;
    const completed = input?.completed;

    if (
        diagnosis.length < 10 ||
        diagnosis.length > 500
    ) {
        throw fail(
            'Registra un diagnóstico de 10 a 500 caracteres.'
        );
    }

    if (
        repair.length < 10 ||
        repair.length > 500
    ) {
        throw fail(
            'Describe el trabajo realizado de 10 a 500 caracteres.'
        );
    }

    if (
        !['excellent', 'good', 'fair', 'damaged']
            .includes(condition)
    ) {
        throw fail('Selecciona una condición válida.');
    }

    if (typeof completed !== 'boolean') {
        throw fail('Selecciona el resultado del mantenimiento.');
    }

    const accessories =
        validateAccessories(input.accessories);

    if (
        completed &&
        (condition === 'damaged' || !accessories.charger)
    ) {
        throw fail(
            'No puedes habilitar un equipo dañado o sin cargador.'
        );
    }

    return db.runTransaction(async tx => {

        const actor = await tx.get(
            db.collection('users').doc(uid)
        );

        const config =
            await getPeriodConfigurationInTransaction(tx);

        const reference = collection.doc(id);
        const snapshot = await tx.get(reference);

        if (
            !actor.exists ||
            actor.data().active !== true ||
            actor.data().role !== 'technician'
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!snapshot.exists) {
            throw fail('Equipo no encontrado.', 404);
        }

        const equipment = snapshot.data();

        const sites = authorizedSites(config, uid);

        if (
            !sites.has(
                canonicalCampus(equipment.campus)
            )
        ) {
            throw fail(
                'No tienes permiso para atender equipos de esta sede.',
                403
            );
        }

        if (
            equipment.status !== 'maintenance' ||
            equipment.currentLoanId
        ) {
            throw fail(
                'El equipo no está disponible para mantenimiento independiente.',
                409
            );
        }

        const administrators = completed
            ? await getAdministratorRecipients(tx)
            : [];

        const historyRef = reference
            .collection('maintenanceHistory')
            .doc();

        const result = {
            diagnosis,
            repair,
            condition,
            accessories,
            completed,
            previousCondition: equipment.condition || null,
            technicianId: uid,
            technicianName: actor.data().name || 'Técnico',
            registeredAt: serverTimestamp()
        };

        tx.create(historyRef, result);

        tx.update(reference, {

            condition,
            accessories,

            status: completed
                ? 'available'
                : 'maintenance',

            enabledForLoan: completed,

            reason: completed
                ? ''
                : diagnosis,

            lastMaintenance: result,

            updatedAt: serverTimestamp(),
            updatedBy: uid
        });

        if (completed) {

            notifyRecipientsInTransaction(
                tx,
                administrators,
                {
                    type: 'maintenance_completed',

                    title: 'Mantenimiento finalizado',

                    message:
                        `La computadora ${equipment.assetCode || id} fue reparada y está disponible nuevamente para préstamos.`,

                    referenceId: id,
                    referenceType: 'equipment',
                    route: '/app/inventory',

                    eventKey:
                        `maintenance_completed:${id}:${historyRef.id}`
                }
            );
        }

        return {
            id,
            status: completed
                ? 'available'
                : 'maintenance'
        };
    });
}
