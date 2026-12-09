
import 'dotenv/config';

import app from './app.js';

import {
    startAutomaticNotifications,
    stopAutomaticNotifications
} from './services/automaticNotificationService.js';

import {
    startPushNotificationWorker,
    stopPushNotificationWorker
} from './services/pushNotificationWorker.js';

const port = Number(
    process.env.PORT || 3001
);

const server = app.listen(port, () => {

    console.log(
        `ApoyoTec API: http://localhost:${port}`
    );

    if (
        process.env.AUTOMATIC_NOTIFICATIONS_ENABLED === 'true'
    ) {
        startAutomaticNotifications();
    }

    if (
        process.env.PUSH_NOTIFICATIONS_ENABLED === 'true'
    ) {
        startPushNotificationWorker();
    }
});

server.on('error', error => {

    console.error(
        'Error del servidor:',
        error
    );

    process.exitCode = 1;
});

server.on('close', () => {

    console.log(
        'El servidor HTTP se cerró.'
    );

    stopAutomaticNotifications();

    stopPushNotificationWorker();
});

process.on('beforeExit', code => {

    console.log(
        'El proceso está finalizando:',
        code
    );
});
