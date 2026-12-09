
import {
    createNotificationInTransaction,
    notifyRecipientsInTransaction
} from '../models/notificationModel.js';

import {
    getStaffRecipients,
    getAdministratorRecipients
} from './notificationRecipients.js';

import {
    applicationPeriodId
} from '../validators/periodRules.js';

export async function getIncidentRecipients(
    tx,
    application,
    config,
    action
) {
    const period = application
        ? config.periods[applicationPeriodId(application)]
        : null;

    const campus =
        application?.loanCampus ||
        application?.academicCampus;

    const recipients = {
        technicians: [],
        delivery: [],
        administrators: []
    };

    if (['created', 'receive', 'pickup'].includes(action)) {
        recipients.technicians = await getStaffRecipients(
            tx,
            period,
            campus,
            'technicians'
        );
    }

    if (['request_reception', 'repair', 'replace'].includes(action)) {
        recipients.delivery = await getStaffRecipients(
            tx,
            period,
            campus,
            action === 'request_reception'
                ? 'returns'
                : 'delivery'
        );
    }

    if (['general_created', 'replace'].includes(action)) {
        recipients.administrators =
            await getAdministratorRecipients(tx);
    }

    return recipients;
}

export function notifyIncidentEvent(
    tx,
    id,
    record,
    action,
    recipients = {}
) {
    const equipment = record.assetCode || 'tu computadora';

    const events = {
        created: [
            'Incidencia registrada',
            'Tu reporte técnico fue recibido correctamente.'
        ],

        general_created: [
            'Incidencia registrada',
            'Tu reporte fue recibido por la administración.'
        ],

        diagnose: [
            'Diagnóstico registrado',
            `El técnico registró el diagnóstico de ${equipment}.`
        ],

        remote_resolution: [
            'Incidencia resuelta',
            'Tu problema técnico fue solucionado remotamente.'
        ],

        request_reception: [
            'Recepción del equipo solicitada',
            `Debes llevar ${equipment} a la sede para su revisión técnica.`
        ],

        receive: [
            'Equipo recibido',
            'Tu computadora fue recibida y se encuentra en revisión técnica.'
        ],

        repair: [
            'Equipo reparado',
            'Tu computadora fue reparada y está lista para retirar.'
        ],

        replace: [
            'Equipo de reemplazo disponible',
            'Se preparó una computadora de sustitución para continuar tu préstamo.'
        ],

        pickup: [
            'Equipo entregado',
            'La entrega del equipo fue registrada y tu incidencia ha finalizado.'
        ],

        resolved: [
            'Incidencia resuelta',
            'Tu reporte fue atendido y cerrado correctamente.'
        ]
    };

    const event = events[action];

    if (!event) return;

    const data = {
        type: `incident_${action}`,
        referenceId: id,
        referenceType: 'incident',
        route: '/app/support',
        eventKey: `incident:${id}:${action}`
    };

    // No duplicar avisos al actualizar un diagnóstico.
    if (!(action === 'diagnose' && record.status === 'diagnosed')) {
        createNotificationInTransaction(tx, {
            ...data,
            recipientId: record.userId,
            recipientRole: 'student',
            title: event[0],
            message: event[1]
        });
    }

    const staffMessages = {
        created: [
            'Nueva incidencia técnica',
            `Se reportó una falla en el equipo ${equipment}.`
        ],

        general_created: [
            'Nueva incidencia general',
            'Un estudiante ha enviado un reporte que requiere atención.'
        ],

        request_reception: [
            'Recepción técnica pendiente',
            `Debes recibir el equipo ${equipment} para revisión.`
        ],

        receive: [
            'Equipo disponible para revisión',
            `El equipo ${equipment} fue recibido por el personal de entrega.`
        ],

        repair: [
            'Equipo reparado pendiente de entrega',
            `El equipo ${equipment} está listo para ser entregado.`
        ],

        replace: [
            'Sustitución de equipo registrada',
            `Se preparó un reemplazo para el equipo ${equipment}.`
        ],

        pickup: [
            'Entrega técnica completada',
            'El estudiante recibió su equipo y la incidencia fue cerrada.'
        ]
    };

    const staffEvent = staffMessages[action];

    if (!staffEvent) return;

    notifyRecipientsInTransaction(
        tx,
        [
            ...(recipients.technicians || []),
            ...(recipients.delivery || []),
            ...(recipients.administrators || [])
        ],
        {
            ...data,
            title: staffEvent[0],
            message: staffEvent[1]
        }
    );
}
