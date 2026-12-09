
import { db } from '../config/firebase.js';

import {
    sendPushNotification
} from './pushNotificationService.js';

let unsubscribe = null;
let retryTimer = null;
let running = false;


export function startPushNotificationWorker() {

    if (running) return;

    running = true;

    console.log(
        'Servicio automático de Firebase Messaging iniciado.'
    );

    const startedAt = Date.now();

    function connect() {

        if (!running) return;

        unsubscribe = db.collectionGroup('items')
            .onSnapshot(

                snapshot => {

                    for (
                        const change of snapshot.docChanges()
                    ) {

                        if (change.type !== 'added') {
                            continue;
                        }

                        const document = change.doc;
                        const path = document.ref.path.split('/');

                        // Solo procesar documentos de:
                        // notifications/{uid}/items/{id}

                        if (
                            path.length !== 4 ||
                            path[0] !== 'notifications' ||
                            path[2] !== 'items'
                        ) {
                            continue;
                        }

                        const data = document.data();

                        if (
                            !data.recipientId ||
                            data.recipientId !== path[1] ||
                            !data.eventKey ||
                            data.read === true
                        ) {
                            continue;
                        }

                        const createdAt =
                            data.createdAt?.toMillis?.();

                        // No reenviar notificaciones antiguas.

                        if (
                            !Number.isFinite(createdAt) ||
                            createdAt < startedAt
                        ) {
                            continue;
                        }

                        sendOnce(document.ref)
                            .catch(error => {

                                console.error(
                                    'Error procesando FCM:',
                                    error.code ||
                                    error.message
                                );

                            });
                    }
                },

                error => {

                    console.error(
                        'Error del observador FCM:',
                        error.code || error.message
                    );

                    unsubscribe?.();
                    unsubscribe = null;

                    if (running) {

                        retryTimer = setTimeout(
                            connect,
                            15000
                        );

                    }
                }
            );
    }

    connect();
}


async function sendOnce(reference) {

    const uid = await db.runTransaction(
        async tx => {

            const snapshot =
                await tx.get(reference);

            if (!snapshot.exists) {
                return null;
            }

            const data = snapshot.data();

            if (
                data.pushProcessedAt ||
                data.read === true ||
                !data.recipientId
            ) {
                return null;
            }

            tx.update(reference, {

                pushProcessedAt:
                    new Date(),

                pushStatus: 'processing'

            });

            return data.recipientId;
        }
    );

    if (!uid) return;

    try {

        const result =
            await sendPushNotification(uid);

        await reference.update({

            pushStatus:
                result.sent > 0
                    ? 'sent'
                    : 'not_sent',

            pushSentCount: result.sent

        });

    } catch (error) {

        await reference.update({

            pushStatus: 'failed'

        });

        console.error(
            'Error enviando notificación push:',
            error.code || error.message
        );
    }
}


export function stopPushNotificationWorker() {

    running = false;

    clearTimeout(retryTimer);

    unsubscribe?.();

    unsubscribe = null;

    console.log(
        'Servicio de Firebase Messaging detenido.'
    );
}
