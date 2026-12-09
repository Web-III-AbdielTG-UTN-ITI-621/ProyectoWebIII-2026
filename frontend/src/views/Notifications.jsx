
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../controllers/useNotifications';
import '../components/notifications.css';
import PushNotificationSettings from '../components/PushNotificationSettings';

export default function Notifications() {

    const navigate = useNavigate();
    const [filter, setFilter] = useState('all');

    const {
        notifications,
        unreadCount,
        loading,
        error,
        refresh,
        markAsRead,
        markAllAsRead
    } = useNotifications();

    const filteredNotifications = notifications.filter(item => {

        if (filter === 'unread') return !item.read;
        if (filter === 'read') return item.read;

        return true;
    });

    async function openNotification(item) {

        if (!item.read) {
            const success = await markAsRead(item.id);

            if (!success) return;
        }

        if (
            item.route &&
            /^\/app(?:\/|$)/.test(item.route) &&
            !item.route.includes('\\')
        ) {
            navigate(item.route);
        }
    }

    function formatDate(value) {

        if (!value) return '';

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return '';

        return date.toLocaleString('es-CR', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'America/Costa_Rica'
        });
    }

    return (
        <section className="notifications-page">

            <header className="notifications-header">

                <div>
                    <p className="micro">PORTAL APOYOTEC</p>

                    <h1>Notificaciones</h1>

                    <p className="secondary-text">
                        Consulta las novedades y avisos
                        relacionados con tu cuenta.
                    </p>
                </div>

                <button
                    type="button"
                    className="secondary-action"
                    onClick={markAllAsRead}
                    disabled={unreadCount === 0}
                >
                    Marcar todas como leídas
                </button>

            </header>

            <PushNotificationSettings />

            <div className="notifications-filters">

                <button
                    type="button"
                    className={filter === 'all' ? 'selected' : ''}
                    onClick={() => setFilter('all')}
                >
                    Todas
                </button>

                <button
                    type="button"
                    className={filter === 'unread' ? 'selected' : ''}
                    onClick={() => setFilter('unread')}
                >
                    Sin leer ({unreadCount})
                </button>

                <button
                    type="button"
                    className={filter === 'read' ? 'selected' : ''}
                    onClick={() => setFilter('read')}
                >
                    Leídas
                </button>

            </div>

            {error && (
                <div className="notifications-error" role="alert">

                    <p>{error}</p>

                    <button
                        type="button"
                        className="secondary-action"
                        onClick={refresh}
                    >
                        Reintentar
                    </button>

                </div>
            )}

            {loading ? (

                <p>Cargando notificaciones...</p>

            ) : filteredNotifications.length === 0 ? (

                <div className="notifications-empty">

                    <span aria-hidden="true">🔔</span>

                    <h3>No tienes notificaciones</h3>

                    <p>
                        Los avisos correspondientes a tu cuenta
                        aparecerán aquí.
                    </p>

                </div>

            ) : (

                <div className="notifications-list">

                    {filteredNotifications.map(item => (

                        <article
                            key={item.id}
                            className={
                                `notification-item ${
                                    !item.read ? 'unread' : ''
                                }`
                            }
                        >

                            <div className="notification-content">

                                <div className="notification-title">

                                    <h3>{item.title}</h3>

                                    {!item.read && (
                                        <span className="notification-dot" />
                                    )}

                                </div>

                                <p>{item.message}</p>

                                <small>
                                    {formatDate(item.createdAt)}
                                </small>

                                <div className="notification-actions">

                                    <button
                                        type="button"
                                        onClick={() => openNotification(item)}
                                    >
                                        Ver detalle
                                    </button>

                                    {!item.read && (
                                        <button
                                            type="button"
                                            onClick={() => markAsRead(item.id)}
                                        >
                                            Marcar como leída
                                        </button>
                                    )}

                                </div>

                            </div>

                        </article>

                    ))}

                </div>

            )}

        </section>
    );
}
