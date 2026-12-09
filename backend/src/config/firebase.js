
import admin from 'firebase-admin';

import {
    existsSync,
    readFileSync
} from 'node:fs';

const keyPath = new URL(
    '../../serviceAccountKey.json',
    import.meta.url
);

if (!admin.apps.length) {

    const credential = existsSync(keyPath)

        ? admin.credential.cert(
            JSON.parse(
                readFileSync(keyPath, 'utf8')
            )
        )

        : admin.credential.applicationDefault();

    admin.initializeApp({

        credential,

        projectId:
            process.env.FIREBASE_PROJECT_ID ||
            undefined

    });
}

export const auth = admin.auth();

export const db = admin.firestore();

export const messaging = admin.messaging();

export const serverTimestamp =
    admin.firestore.FieldValue.serverTimestamp;
