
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
            title="Notificaciones"
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                <path d="M10 21a2 2 0 0 0 4 0" />
            </svg>

            {unreadCount > 0 && (
                <span className="notification-counter">
                    {unreadCount > 99 ? '99+' : unreadCount}
                </span>
            )}
        </NavLink>
    );
}
