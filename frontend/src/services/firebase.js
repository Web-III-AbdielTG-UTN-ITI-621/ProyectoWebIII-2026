
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

import {
    getMessaging,
    isSupported
} from 'firebase/messaging';

const settings = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,

    messagingSenderId:
        import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
};

const isConfigured = [
    settings.apiKey,
    settings.authDomain,
    settings.projectId,
    settings.appId
].every(Boolean);

export const firebaseApp = isConfigured
    ? initializeApp(settings)
    : null;

export const auth = firebaseApp
    ? getAuth(firebaseApp)
    : null;

export async function getFirebaseMessaging() {

    if (
        !firebaseApp ||
        !settings.messagingSenderId
    ) {
        return null;
    }

    if (!(await isSupported())) {
        return null;
    }

    return getMessaging(firebaseApp);
}
