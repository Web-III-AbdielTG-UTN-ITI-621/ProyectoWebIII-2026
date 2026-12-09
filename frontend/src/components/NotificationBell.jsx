
import { NavLink } from 'react-router-dom';
import { useNotifications } from '../controllers/useNotifications';
import './notifications.css';

export default function NotificationBell() {

    const { unreadCount } = useNotifications();

    return (
        <NavLink
            to="/app/notifications"
            className="notification-bell"
            aria-label={`Notificaciones: ${unreadCount} sin leer`}
        >
            <span>Notificaciones</span>

            {unreadCount > 0 && (
                <span className="notification-counter">
                    {unreadCount > 99 ? '99+' : unreadCount}
                </span>
            )}
        </NavLink>
    );
}
