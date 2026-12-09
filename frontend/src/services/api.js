import { auth } from './firebase';

export const API_URL = (
    import.meta.env.VITE_API_URL || ''
).replace(/\/+$/, '');

export async function api(path, options = {}) {

    const token = auth?.currentUser
        ? await auth.currentUser.getIdToken()
        : null;

    const headers = {
        ...(options.headers || {})
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    if (
        options.body &&
        !(options.body instanceof FormData)
    ) {
        headers['Content-Type'] = 'application/json';
    }

    let response;

    try {
        response = await fetch(
            `${API_URL}/api${path}`,
            {
                ...options,
                headers
            }
        );

    } catch {
        throw new Error(
            'No se pudo conectar con el servidor de ApoyoTec.'
        );
    }

    const body = await response.text();

    let data;

    try {
        data = body ? JSON.parse(body) : {};
    } catch {
        data = null;
    }

    if (!response.ok) {

        const message = data?.message || (
            response.status >= 500
                ? 'El servicio de ApoyoTec no está disponible. Intenta nuevamente.'
                : `No se pudo completar la operación (HTTP ${response.status}).`
        );

        const error = new Error(message);

        error.status = response.status;

        error.issues = Array.isArray(data?.issues)
            ? data.issues
            : [];

        throw error;
    }

    if (data === null && body.trim() !== 'null') {
        throw new Error(
            'El servidor devolvió una respuesta inesperada.'
        );
    }

    return data;
}
