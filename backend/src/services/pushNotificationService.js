
import {
    db,
    auth,
    messaging,
    serverTimestamp
} from '../config/firebase.js';

import { createHash } from 'node:crypto';

const tokens = db.collection('pushTokens');

const fail = (message, status = 400) =>
    Object.assign(new Error(message), { status });

function tokenReference(token) {

    if (
        typeof token !== 'string' ||
        token.length < 20 ||
        token.length > 4096 ||
        /\s/.test(token)
    ) {
        throw fail('Token de notificación inválido.');
    }

    const id = createHash('sha256')
        .update(token)
        .digest('hex');

    return tokens.doc(id);
}

export async function registerPushToken(uid, token) {

    const reference = tokenReference(token);

    await db.runTransaction(async tx => {

        const profile = await tx.get(
            db.collection('users').doc(uid)
        );

        if (
            !profile.exists ||
            profile.data().active !== true
        ) {
            throw fail('Cuenta no disponible.', 403);
        }

        tx.set(reference, {
            uid,
            token,
            updatedAt: serverTimestamp()
        });

    });

    return { success: true };
}

export async function removePushToken(uid, token) {

    const reference = tokenReference(token);

    await db.runTransaction(async tx => {

        const snapshot = await tx.get(reference);

        if (
            snapshot.exists &&
            snapshot.data().uid === uid
        ) {
            tx.delete(reference);
        }

    });

    return { success: true };
}

export async function sendPushNotification(uid) {

    const profile = await db.collection('users')
        .doc(uid)
        .get();

    if (
        !profile.exists ||
        profile.data().active !== true
    ) {
        return { sent: 0 };
    }

    const account = await auth.getUser(uid);

    if (account.disabled || !account.emailVerified) {
        return { sent: 0 };
    }

    const snapshot = await tokens
        .where('uid', '==', uid)
        .get();

    let sent = 0;

    for (const doc of snapshot.docs) {

        const current = await doc.ref.get();

        if (
            !current.exists ||
            current.data().uid !== uid
        ) {
            continue;
        }

        try {

            await messaging.send({

                token: current.data().token,

                notification: {
                    title: 'ApoyoTec',
                    body: 'Tienes una nueva notificación. Ingresa al portal para consultarla.'
                },

                webpush: {
                    headers: {
                        TTL: '300'
                    },
                    notification: {
                        tag: 'apoyotec-notification'
                    }
                }

            });

            sent++;

        } catch (error) {

            const invalid = [
                'messaging/invalid-registration-token',
                'messaging/registration-token-not-registered'
            ].includes(error.code);

            if (invalid) {

                await db.runTransaction(async tx => {

                    const latest = await tx.get(doc.ref);

                    if (
                        latest.exists &&
                        latest.data().uid === uid &&
                        latest.data().token === current.data().token
                    ) {
                        tx.delete(doc.ref);
                    }

                });

            } else {

                console.error(
                    'Error enviando FCM:',
                    error.code || error.message
                );
            }
        }
    }

    return { sent };
}
