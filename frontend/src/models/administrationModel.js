import { api, API_URL } from '../services/api';
import { auth } from '../services/firebase';

const base = '/administration';

export const getInventory = () =>
    api(`${base}/inventory`);

export const addEquipment = data =>
    api(`${base}/inventory`, {
        method: 'POST',
        body: JSON.stringify(data)
    });

export const editEquipment = (id, data) =>
    api(`${base}/inventory/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(data)
    });

export const getUsers = () =>
    api(`${base}/users`);

export const verifyUserEmail = (uid, data) =>
    api(`${base}/users/${encodeURIComponent(uid)}/verify-email`, {
        method: 'POST',
        body: JSON.stringify(data)
    });

export const changeUser = (uid, data) =>
    api(`${base}/users/${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        body: JSON.stringify(data)
    });

export const stateLabels = {
    available: 'Disponible',
    reserved: 'Reservado',
    loaned: 'En préstamo',
    maintenance: 'En mantenimiento',
    out_of_service: 'Fuera de servicio'
};

export const roleLabels = {
    student: 'Estudiante',
    administrator: 'Administrador',
    supervisor: 'Supervisor',
    technician: 'Técnico',
    delivery: 'Entrega y devolución'
};

export const conditionLabels = {
    excellent: 'Óptima',
    good: 'Buena',
    fair: 'Regular',
    damaged: 'Con daños'
};

export const groupedState = status =>
    status === 'available'
        ? 'Disponible'
        : status === 'loaned'
            ? 'En préstamo'
            : 'No disponible';

export const matchesState = (status, filter) =>
    filter === 'all' ||
    (
        filter === 'unavailable'
            ? !['available', 'loaned'].includes(status)
            : status === filter
    );

async function downloadReport(path, query, filename) {

    const token = await auth.currentUser?.getIdToken();

    if (!token) {
        throw new Error('Inicia sesión nuevamente.');
    }

    const res = await fetch(
        `${API_URL}/api${base}/${path}?${query}`,
        {
            headers: {
                Authorization: `Bearer ${token}`
            }
        }
    );

    if (!res.ok) {

        const error = await res.json().catch(() => null);

        throw new Error(
            error?.message ||
            'No se pudo generar el reporte.'
        );
    }

    if (!res.headers.get('content-type')?.includes('application/pdf')) {
        throw new Error('No se recibió un reporte válido.');
    }

    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function downloadInventoryReport(
    status,
    search,
    campus = 'all'
) {

    const query = new URLSearchParams({
        status,
        search: search.trim(),
        campus
    });

    return downloadReport(
        'inventory/report',
        query,
        'inventario-apoyotec.pdf'
    );
}

export async function downloadUserReport(
    role,
    status,
    search
) {

    const query = new URLSearchParams({
        role,
        status,
        search: search.trim()
    });

    return downloadReport(
        'users/report',
        query,
        'usuarios-apoyotec.pdf'
    );
}
