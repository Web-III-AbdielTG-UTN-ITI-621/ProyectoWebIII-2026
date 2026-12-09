
import {
    getToken,
    deleteToken,
    onMessage
} from 'firebase/messaging';

import {
    auth,
    getFirebaseMessaging
} from './firebase';

import { api } from './api';

const TOKEN_KEY = 'apoyotec-push-token';
const USER_KEY = 'apoyotec-push-user';

export function isPushEnabled() {

    return Boolean(
        auth?.currentUser &&
        localStorage.getItem(TOKEN_KEY) &&
        localStorage.getItem(USER_KEY) ===
            auth.currentUser.uid &&
        'Notification' in window &&
        Notification.permission === 'granted'
    );
}

export async function enablePushNotifications() {

    if (!auth?.currentUser) {
        throw new Error('Debes iniciar sesión.');
    }

    if (
        !('Notification' in window) ||
        !('serviceWorker' in navigator)
    ) {
        throw new Error(
            'Este navegador no admite notificaciones push.'
        );
    }

    const uid = auth.currentUser.uid;

    const vapidKey =
        import.meta.env.VITE_FIREBASE_VAPID_KEY;

    if (!vapidKey) {
        throw new Error(
            'No se ha configurado la clave VAPID.'
        );
    }

    const permission =
        await Notification.requestPermission();

    if (permission !== 'granted') {
        throw new Error(
            'No se concedió el permiso de notificaciones.'
        );
    }

    const messaging =
        await getFirebaseMessaging();

    if (!messaging) {
        throw new Error(
            'Firebase Messaging no está disponible.'
        );
    }

    await navigator.serviceWorker.register(
        '/firebase-messaging-sw.js'
    );

    const registration =
        await navigator.serviceWorker.ready;

    const token = await getToken(messaging, {

        vapidKey,

        serviceWorkerRegistration: registration

    });

    if (!token) {
        throw new Error(
            'No se pudo registrar el navegador.'
        );
    }

    if (auth.currentUser?.uid !== uid) {
        throw new Error(
            'La sesión cambió. Intenta nuevamente.'
        );
    }

    await api('/notifications/push-token', {

        method: 'POST',

        body: JSON.stringify({ token })

    });

    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, uid);

    return token;
}


export async function disablePushNotifications() {

    const token = localStorage.getItem(TOKEN_KEY);
    const owner = localStorage.getItem(USER_KEY);

    if (!token) return;

    let removedFromServer = false;
    let deletedFromFirebase = false;

    if (auth?.currentUser?.uid === owner) {

        try {

            await api('/notifications/push-token', {

                method: 'DELETE',

                body: JSON.stringify({ token })

            });

            removedFromServer = true;

        } catch (error) {

            console.warn(
                'No se pudo desvincular el navegador.',
                error.message
            );
        }
    }

    try {

        const messaging =
            await getFirebaseMessaging();

        if (messaging) {

            deletedFromFirebase =
                await deleteToken(messaging);
        }

    } catch (error) {

        console.warn(
            'No se pudo eliminar el token FCM.',
            error.message
        );
    }

    if (
        !removedFromServer &&
        !deletedFromFirebase
    ) {
        throw new Error(
            'No se pudieron desactivar los avisos. Intenta nuevamente.'
        );
    }

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}


export async function listenToPushNotifications() {

    const messaging =
        await getFirebaseMessaging();

    if (!messaging) {
        return () => {};
    }

    return onMessage(messaging, () => {

        window.dispatchEvent(
            new Event('notifications-updated')
        );

    });
}
