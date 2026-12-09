
import { db } from '../config/firebase.js';

import {
    createNotification
} from '../models/notificationModel.js';

import {
    getPeriodConfiguration
} from '../models/periodModel.js';

import {
    phaseState,
    dateCR,
    applicationPeriodId,
    canSupervise
} from '../validators/periodRules.js';

import {
    hasActiveLoan,
    hasPendingPickup,
    makeReturnNotice,
    makePickupNotice
} from '../validators/returnNoticeRules.js';

const INTERVAL = 60000;

let running = false;
let timer = null;


// OBTENER USUARIOS ACTIVOS

async function getActiveUsers() {

    const snapshot = await db.collection('users')
        .where('active', '==', true)
        .get();

    return snapshot.docs.map(doc => ({
        ...doc.data(),
        uid: doc.id
    }));
}


// OBTENER PERSONAL ASIGNADO

function getAssignedStaff(
    period,
    users,
    field,
    role,
    campus = null
) {

    if (!period) return [];

    const ids = new Set();

    const sites = campus
        ? [campus]
        : period.sites || [];

    for (const site of sites) {

        const assigned =
            period.staff?.[site]?.[field] || [];

        for (const uid of assigned) {
            ids.add(uid);
        }
    }

    return users.filter(user =>
        ids.has(user.uid) &&
        user.role === role &&
        user.active === true
    );
}


// ENVIAR NOTIFICACIONES SIN DUPLICADOS

async function notifyUsers(users, data) {

    const unique = [
        ...new Map(
            users.map(user => [user.uid, user])
        ).values()
    ];

    for (const user of unique) {

        await createNotification({
            ...data,
            recipientId: user.uid,
            recipientRole: user.role,
            eventKey: `${data.eventKey}:${user.uid}`
        });
    }
}


// NOTIFICACIONES DE CONVOCATORIAS

async function checkPeriodNotifications(
    config,
    users,
    now
) {

    const period =
        config.periods?.[config.currentId];

    if (
        !period ||
        !period.enabled ||
        period.closedAt
    ) {
        return;
    }

    const state = phaseState(period, now);

    const phase = state.phase;

    const window = state.windows?.[phase];

    if (!window) return;

    const base = {
        referenceId: period.id,
        referenceType: 'period',
        route: '/app',
        eventKey:
            `period:${period.id}:${phase}:${window.startAt}`
    };


    // APERTURA DE SOLICITUDES

    if (phase === 'applications') {

        const students = users.filter(
            user => user.role === 'student'
        );

        await notifyUsers(students, {
            ...base,
            type: 'period_applications_open',
            title: 'Convocatoria abierta',
            message:
                `La convocatoria ${period.id} está abierta. Consulta las sedes participantes y los requisitos para solicitar un préstamo de equipo.`
        });
    }


    // INICIO DE REVISIÓN

    if (phase === 'review') {

        const supervisors = getAssignedStaff(
            period,
            users,
            'supervisors',
            'supervisor'
        );

        await notifyUsers(supervisors, {
            ...base,
            type: 'period_review_open',
            title: 'Período de revisión iniciado',
            message:
                `Ya inició la etapa de revisión de solicitudes de la convocatoria ${period.id}.`
        });
    }


    // INICIO DE ENTREGAS

    if (phase === 'delivery') {

        const staff = getAssignedStaff(
            period,
            users,
            'delivery',
            'delivery'
        );

        await notifyUsers(staff, {
            ...base,
            type: 'period_delivery_open',
            title: 'Período de entregas iniciado',
            message:
                `Ya puedes consultar los equipos pendientes de entrega de la convocatoria ${period.id}.`
        });
    }


    // INICIO DE DEVOLUCIONES

    if (phase === 'returns') {

        const staff = getAssignedStaff(
            period,
            users,
            'returns',
            'delivery'
        );

        await notifyUsers(staff, {
            ...base,
            type: 'period_returns_open',
            title: 'Período de devoluciones iniciado',
            message:
                `Ya inició la recepción de equipos prestados de la convocatoria ${period.id}.`
        });
    }
}


// CALCULAR DÍAS RESTANTES

function daysRemaining(today, deadline) {

    if (!today || !deadline) return null;

    const start = Date.parse(
        `${today}T00:00:00Z`
    );

    const end = Date.parse(
        `${deadline}T00:00:00Z`
    );

    if (
        !Number.isFinite(start) ||
        !Number.isFinite(end)
    ) {
        return null;
    }

    return Math.round(
        (end - start) / 86400000
    );
}


// FORMATEAR FECHAS

function formatDate(value) {

    if (!value) return 'fecha pendiente';

    return value.split('-')
        .reverse()
        .join('/');
}


// NOTIFICACIONES DE PRÉSTAMOS

async function checkLoanNotifications(
    config,
    users,
    now
) {

    const snapshot = await db.collection('applications')
        .where('status', 'in', [
            'approved',
            'assigned',
            'reserved',
            'pending_delivery',
            'ready_for_pickup',
            'ready',
            'delivered',
            'loaned',
            'active_loan',
            'loan_active',
            'overdue',
            'return_pending',
            'return_overdue'
        ])
        .get();

    const usersById = new Map(
        users.map(user => [user.uid, user])
    );

    const administrators = users.filter(
        user => user.role === 'administrator'
    );

    const today = dateCR(now);

    for (const doc of snapshot.docs) {

        const application = {
            ...doc.data(),
            id: doc.id
        };

        const student =
            usersById.get(application.userId);

        const studentRecipients =
            student?.role === 'student'
                ? [student]
                : [];

        const periodId =
            applicationPeriodId(application);

        const equipment =
            application.assetCode ||
            'equipo asignado';

        const base = {
            referenceId: application.id,
            referenceType: 'application',
            route: '/app'
        };


        // EQUIPO PENDIENTE DE RETIRO

        if (hasPendingPickup(application)) {

            const notice = makePickupNotice(
                application,
                config,
                {
                    today,
                    now
                }
            );

            if (notice?.phase === 'open') {

                await notifyUsers(
                    studentRecipients,
                    {
                        ...base,
                        type: 'pickup_period_open',
                        title: 'Puedes retirar tu equipo',
                        message:
                            `El período de entrega está abierto para ${equipment}. Consulta el horario y la sede correspondiente.`,
                        eventKey:
                            `pickup_open:${application.id}:${notice.schedule.startDate}`
                    }
                );
            }
        }


        // IGNORAR PRÉSTAMOS YA DEVUELTOS

        if (!hasActiveLoan(application)) {
            continue;
        }

        const notice = makeReturnNotice(
            application,
            config,
            {
                today,
                now
            }
        );

        if (!notice) continue;

        const deadline = notice.deadline;

        const remaining = daysRemaining(
            today,
            deadline
        );

        const pendingIncident =
            application.pendingIncident ||
            application.incidentPending;


        // PRÉSTAMO VENCIDO

        if (notice.phase === 'overdue') {

            const studentMessage = pendingIncident
                ? `La fecha de devolución de ${equipment} ha vencido y existe una incidencia pendiente. Coordina con el personal responsable para finalizar el préstamo.`
                : `La fecha de devolución de ${equipment} ha vencido. Comunícate con el personal responsable para coordinar la entrega.`;

            await notifyUsers(
                studentRecipients,
                {
                    ...base,
                    type: 'loan_overdue',
                    title: 'Devolución pendiente',
                    message: studentMessage,
                    eventKey:
                        `loan_overdue:${application.id}:${deadline}`
                }
            );

            const supervisors = users.filter(user =>
                user.role === 'supervisor' &&
                canSupervise(
                    application,
                    config,
                    user.uid
                )
            );

            await notifyUsers(
                [
                    ...administrators,
                    ...supervisors
                ],
                {
                    ...base,
                    type: 'loan_overdue_staff',
                    title: 'Préstamo vencido',
                    message:
                        `El préstamo del equipo ${equipment}, correspondiente a ${application.applicantName || 'un estudiante'}, requiere seguimiento. Fecha límite: ${formatDate(deadline)}.${pendingIncident ? ' Tiene una incidencia técnica pendiente.' : ''}`,
                    route:
                        `/app/review/${application.id}`,
                    eventKey:
                        `loan_overdue_staff:${application.id}:${deadline}`
                }
            );

            continue;
        }


        // PERÍODO DE DEVOLUCIÓN ABIERTO

        if (notice.phase === 'open') {

            await notifyUsers(
                studentRecipients,
                {
                    ...base,
                    type: 'return_period_open',
                    title: 'Período de devolución abierto',
                    message:
                        `Ya inició el período de devolución de ${equipment}. Tu fecha límite es ${formatDate(deadline)}. Consulta el horario de atención.`,
                    eventKey:
                        `return_open:${application.id}:${notice.schedule.startDate}:${deadline}`
                }
            );
        }


        // RECORDATORIO DE DEVOLUCIÓN

        if (
            remaining !== null &&
            remaining >= 0 &&
            remaining <= 2
        ) {

            const message = remaining === 0
                ? `Hoy vence el plazo para devolver ${equipment}. Consulta el horario de atención.`
                : `Recuerda devolver ${equipment} antes de finalizar el plazo del ${formatDate(deadline)}.`;

            await notifyUsers(
                studentRecipients,
                {
                    ...base,
                    type: 'return_reminder',
                    title: remaining === 0
                        ? 'Devolución prevista para hoy'
                        : 'Recordatorio de devolución',
                    message,
                    eventKey:
                        `return_reminder:${application.id}:${deadline}:${remaining === 0 ? 'today' : 'soon'}`
                }
            );
        }
    }
}


// EJECUTAR REVISIÓN AUTOMÁTICA

export async function runAutomaticNotifications() {

    // Evita ejecutar dos revisiones al mismo tiempo.

    if (running) return;

    running = true;

    try {

        const now = new Date();

        const config =
            await getPeriodConfiguration();

        const users =
            await getActiveUsers();

        await checkPeriodNotifications(
            config,
            users,
            now
        );

        await checkLoanNotifications(
            config,
            users,
            now
        );

    } catch (error) {

        console.error(
            '[Notificaciones automáticas]',
            error.message
        );

    } finally {

        running = false;
    }
}


// INICIAR SERVICIO

export function startAutomaticNotifications() {

    if (timer) return;

    console.log(
        'Servicio de notificaciones automáticas iniciado.'
    );

    runAutomaticNotifications();

    timer = setInterval(
        runAutomaticNotifications,
        INTERVAL
    );

    timer.unref?.();
}


// DETENER SERVICIO

export function stopAutomaticNotifications() {

    if (timer) {
        clearInterval(timer);
        timer = null;
    }
}
