
import { db, serverTimestamp } from '../config/firebase.js';

import {
    getPeriodConfigurationInTransaction
} from '../models/periodModel.js';

import {
    canWorkAt,
    dateCR,
    applicationPeriodId
} from '../validators/periodRules.js';

import {
    canonicalCampus
} from '../validators/campusCatalog.js';

import {
    hasActiveLoan,
    makeReturnNotice
} from '../validators/returnNoticeRules.js';

import {
    createNotificationInTransaction,
    notifyRecipientsInTransaction
} from '../models/notificationModel.js';

import {
    getStaffRecipients,
    getAdministratorRecipients
} from './notificationRecipients.js';

import {
    validateDeliveryAccessories,
    compareReturnAccessories
} from '../validators/loanAccessoryRules.js';

const fail = (message, status = 409) =>
    Object.assign(new Error(message), { status });

export async function registerLoanOperation(
    id,
    input,
    uid,
    role
) {

    const {
        operation,
        condition,
        notes,
        accessories
    } = input || {};

    if (!['delivery', 'returns'].includes(operation)) {
        throw fail('Operación no válida.', 400);
    }

    if (!['administrator', 'delivery'].includes(role)) {
        throw fail('No tienes permiso.', 403);
    }

    const observation =
        typeof notes === 'string' ? notes.trim() : '';

    if (observation.length > 500) {
        throw fail('La observación es demasiado larga.', 400);
    }

    if (operation === 'returns') {

        if (
            !['excellent', 'good', 'fair', 'damaged']
                .includes(condition)
        ) {
            throw fail(
                'Selecciona la condición del equipo.',
                400
            );
        }

        if (
            condition === 'damaged' &&
            observation.length < 10
        ) {
            throw fail(
                'Describe los daños encontrados.',
                400
            );
        }
    }

    return db.runTransaction(async tx => {

        const applicationRef =
            db.collection('applications').doc(id);

        const actorRef =
            db.collection('users').doc(uid);

        const applicationSnapshot =
            await tx.get(applicationRef);

        const actor = await tx.get(actorRef);

        const config =
            await getPeriodConfigurationInTransaction(tx);

        if (
            !actor.exists ||
            actor.data().active !== true ||
            actor.data().role !== role
        ) {
            throw fail('No tienes permiso.', 403);
        }

        if (!applicationSnapshot.exists) {
            throw fail('Solicitud no encontrada.', 404);
        }

        const application = applicationSnapshot.data();

        const campus = canonicalCampus(
            operation === 'delivery'
                ? application.deliveryCampus ||
                  application.loanCampus
                : application.returnCampus ||
                  application.loanCampus
        );

        if (!campus) {
            throw fail('No se pudo confirmar la sede.');
        }

        if (
            role === 'delivery' &&
            !canWorkAt(
                application,
                config,
                uid,
                operation,
                campus
            )
        ) {
            throw fail(
                'No tienes permiso para esta operación.',
                403
            );
        }

        const equipmentId =
            application.equipmentId ||
            application.assetCode;

        if (!equipmentId) {
            throw fail(
                'La solicitud no tiene un equipo asignado.'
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

        if (equipment.currentLoanId !== id) {
            throw fail(
                'El equipo no corresponde a este préstamo.'
            );
        }

        if (canonicalCampus(equipment.campus) !== campus) {
            throw fail(
                'El equipo pertenece a otra sede.'
            );
        }

        const period =
            config.periods[
                applicationPeriodId(application)
            ];

        const assetCode =
            equipment.assetCode || equipmentId;


        // REGISTRAR ENTREGA

        if (operation === 'delivery') {

            if (
                application.status !== 'approved' ||
                equipment.status !== 'reserved'
            ) {
                throw fail(
                    'El equipo no está pendiente de entrega.'
                );
            }

            const deliveredAccessories =
                validateDeliveryAccessories(
                    accessories,
                    equipment.accessories
                );

            tx.update(applicationRef, {
                status: 'delivered',
                deliveredAt: serverTimestamp(),
                deliveredBy: uid,
                deliveryNotes: observation,

                deliveredAccessories,
                deliveryAccessoryEquipmentId: equipmentId,
                accessoriesConfirmedAt: serverTimestamp()
            });

            tx.update(equipmentRef, {
                status: 'loaned',
                enabledForLoan: false,
                totalLoans: (equipment.totalLoans || 0) + 1,
                updatedAt: serverTimestamp(),
                updatedBy: uid
            });

            createNotificationInTransaction(tx, {
                recipientId: application.userId,
                recipientRole: 'student',
                type: 'equipment_delivered',
                title: 'Equipo entregado',
                message:
                    `La entrega de la computadora ${assetCode} y sus accesorios fue registrada correctamente. Tu préstamo se encuentra activo.`,
                referenceId: id,
                referenceType: 'application',
                route: '/app',
                eventKey: `equipment_delivered:${id}`
            });

            return {
                id,
                status: 'delivered',
                deliveredAccessories
            };
        }


        // REGISTRAR DEVOLUCIÓN

        if (
            !hasActiveLoan(application) ||
            equipment.status !== 'loaned'
        ) {
            throw fail(
                'El equipo no tiene un préstamo activo.'
            );
        }

        if (
            application.pendingIncident ||
            application.incidentPending
        ) {
            throw fail(
                'El préstamo tiene una incidencia pendiente.'
            );
        }

        // No comparar accesorios de equipos diferentes
        // después de una sustitución técnica.

        const originalAccessories =
            application.deliveryAccessoryEquipmentId === equipmentId
                ? application.deliveredAccessories || null
                : null;

        const accessoryResult =
            compareReturnAccessories(
                originalAccessories,
                accessories
            );

        const missingAccessories =
            accessoryResult.missing;

        const missingNames =
            accessoryResult.missingNames;

        const hasMissing =
            missingAccessories.length > 0;

        if (
            hasMissing &&
            observation.length < 10
        ) {
            throw fail(
                'Describe los accesorios faltantes en las observaciones.',
                400
            );
        }

        const notice = makeReturnNotice(
            application,
            config
        );

        const lateReturn =
            notice?.phase === 'overdue';

        const damaged =
            condition === 'damaged';

        const maintenance =
            damaged ||
            hasMissing ||
            !accessoryResult.returned.charger;

        const reasons = [];

        if (damaged) {
            reasons.push('Equipo con daños.');
        }

        if (hasMissing) {
            reasons.push(
                `Accesorios faltantes: ${missingNames.join(', ')}.`
            );
        }

        if (!accessoryResult.returned.charger) {
            reasons.push('Equipo sin cargador.');
        }

        if (maintenance && observation) {
            reasons.push(observation);
        }


        // CONSULTAR DESTINATARIOS ANTES DE ESCRIBIR

        const technicians = maintenance
            ? await getStaffRecipients(
                tx,
                period,
                campus,
                'technicians'
            )
            : [];

        const administrators =
            lateReturn || maintenance
                ? await getAdministratorRecipients(tx)
                : [];

        const supervisors =
            lateReturn || hasMissing
                ? await getStaffRecipients(
                    tx,
                    period,
                    application.academicCampus,
                    'supervisors'
                )
                : [];


        // REGISTRAR HISTORIAL DE DEVOLUCIÓN

        tx.update(applicationRef, {
            status: 'returned',
            returnedAt: serverTimestamp(),
            returnedBy: uid,
            actualReturnDate: dateCR(),
            returnCondition: condition,
            returnNotes: observation,
            lateReturn: notice ? lateReturn : null,

            returnedAccessories: accessoryResult.returned,
            missingAccessories,
            accessoryVerification: accessoryResult.verified,

            accessoryReview: {
                status: hasMissing
                    ? 'pending_review'
                    : accessoryResult.verified
                        ? 'complete'
                        : 'unverified',

                missing: missingAccessories,
                notes: observation,
                registeredBy: uid,
                registeredAt: serverTimestamp()
            }
        });


        // ACTUALIZAR INVENTARIO

        tx.update(equipmentRef, {
            status: maintenance
                ? 'maintenance'
                : 'available',

            condition,
            enabledForLoan: !maintenance,
            currentLoanId: null,
            accessories: accessoryResult.returned,
            reason: reasons.join(' '),
            updatedAt: serverTimestamp(),
            updatedBy: uid
        });


        // NOTIFICAR AL ESTUDIANTE

        let studentMessage =
            `La devolución de la computadora ${assetCode} fue registrada correctamente.`;

        if (lateReturn) {
            studentMessage +=
                ' La devolución se realizó fuera del plazo establecido.';
        }

        if (hasMissing) {
            studentMessage +=
                ` Se registraron accesorios faltantes: ${missingNames.join(', ')}. El caso queda pendiente de revisión.`;
        }

        if (maintenance) {
            studentMessage +=
                ' El equipo quedó pendiente de revisión técnica.';
        }

        createNotificationInTransaction(tx, {
            recipientId: application.userId,
            recipientRole: 'student',
            type: 'equipment_returned',
            title: lateReturn
                ? 'Devolución atrasada registrada'
                : 'Equipo devuelto',
            message: studentMessage,
            referenceId: id,
            referenceType: 'application',
            route: '/app',
            eventKey: `equipment_returned:${id}`
        });


        // NOTIFICACIONES DE MANTENIMIENTO

        if (maintenance) {

            notifyRecipientsInTransaction(
                tx,
                technicians,
                {
                    type: 'equipment_maintenance',
                    title: 'Equipo pendiente de mantenimiento',
                    message:
                        `La computadora ${assetCode} fue devuelta y requiere revisión técnica.`,
                    referenceId: equipmentId,
                    referenceType: 'equipment',
                    route: '/app',
                    eventKey:
                        `equipment_maintenance:${id}`
                }
            );

            notifyRecipientsInTransaction(
                tx,
                administrators,
                {
                    type: 'equipment_maintenance',
                    title: 'Equipo enviado a mantenimiento',
                    message:
                        `La computadora ${assetCode} requiere mantenimiento después de su devolución.`,
                    referenceId: equipmentId,
                    referenceType: 'equipment',
                    route: '/app/inventory',
                    eventKey:
                        `equipment_maintenance_admin:${id}`
                }
            );
        }


        // NOTIFICACIONES DE ACCESORIOS FALTANTES

        if (hasMissing) {

            notifyRecipientsInTransaction(
                tx,
                [...administrators, ...supervisors],
                {
                    type: 'missing_accessories',
                    title: 'Accesorios faltantes en devolución',
                    message:
                        `${application.applicantName || 'Un estudiante'} devolvió el equipo ${assetCode} con los siguientes accesorios faltantes: ${missingNames.join(', ')}.`,
                    referenceId: id,
                    referenceType: 'application',
                    route: `/app/review/${id}`,
                    eventKey:
                        `missing_accessories:${id}`
                }
            );
        }


        // NOTIFICACIONES DE DEVOLUCIÓN ATRASADA

        if (lateReturn) {

            notifyRecipientsInTransaction(
                tx,
                [...administrators, ...supervisors],
                {
                    type: 'late_return_registered',
                    title: 'Devolución fuera del plazo',
                    message:
                        `${application.applicantName || 'Un estudiante'} devolvió la computadora ${assetCode} después del plazo establecido.`,
                    referenceId: id,
                    referenceType: 'application',
                    route: `/app/review/${id}`,
                    eventKey:
                        `late_return_registered:${id}`
                }
            );
        }

        return {
            id,
            status: 'returned',
            equipmentStatus: maintenance
                ? 'maintenance'
                : 'available',

            lateReturn: notice ? lateReturn : null,
            missingAccessories,
            missingAccessoryNames: missingNames,
            accessoryVerification: accessoryResult.verified
        };
    });
}
