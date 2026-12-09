
import { useState } from 'react';

import {
    enablePushNotifications,
    disablePushNotifications,
    isPushEnabled
} from '../services/pushNotifications';

import { api } from '../services/api';

export default function PushNotificationSettings() {

    const [enabled, setEnabled] =
        useState(isPushEnabled);

    const [busy, setBusy] = useState(false);

    const [message, setMessage] = useState('');
    const [error, setError] = useState('');


    async function toggle() {

        setBusy(true);
        setMessage('');
        setError('');

        try {

            if (enabled) {

                await disablePushNotifications();

                setEnabled(false);

                setMessage(
                    'Notificaciones del navegador desactivadas.'
                );

            } else {

                await enablePushNotifications();

                setEnabled(true);

                setMessage(
                    'Notificaciones del navegador activadas.'
                );
            }

        } catch (e) {

            setError(e.message);

        } finally {

            setBusy(false);
        }
    }


    async function testNotification() {

        setBusy(true);
        setMessage('');
        setError('');

        try {

            const result = await api(
                '/notifications/push-test',
                {
                    method: 'POST'
                }
            );

            setMessage(

                result.sent > 0

                    ? 'Aviso de prueba enviado. Cambia de pestaña para comprobar los avisos en segundo plano.'

                    : 'No se pudo enviar el aviso a ningún navegador.'
            );

        } catch (e) {

            setError(e.message);

        } finally {

            setBusy(false);
        }
    }


    return (

        <section className="push-settings">

            <div>

                <h3>
                    Notificaciones del navegador
                </h3>

                <p className="secondary-text">
                    Recibe avisos incluso cuando
                    ApoyoTec esté en segundo plano.
                </p>

            </div>

            <div className="push-settings-actions">

                <button
                    type="button"
                    className="secondary-action"
                    disabled={busy}
                    onClick={toggle}
                >

                    {busy

                        ? 'Procesando...'

                        : enabled

                            ? 'Desactivar avisos'

                            : 'Activar avisos'

                    }

                </button>

                {enabled && (

                    <button
                        type="button"
                        className="secondary-action"
                        disabled={busy}
                        onClick={testNotification}
                    >
                        Enviar prueba
                    </button>

                )}

            </div>

            {message && (
                <p className="note" role="status">
                    {message}
                </p>
            )}

            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}

        </section>
    );
}
