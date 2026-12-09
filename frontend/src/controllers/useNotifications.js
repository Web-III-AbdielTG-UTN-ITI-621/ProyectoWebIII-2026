
import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { useAuth } from './useAuth';

export function useNotifications() {

    const { user } = useAuth();

    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const refresh = useCallback(async () => {

        if (!user) return;

        try {
            const data = await api('/notifications');

            setNotifications(data.notifications || []);
            setUnreadCount(data.unreadCount || 0);
            setError('');

        } catch (error) {

            setError(error.message);

        } finally {

            setLoading(false);
        }

    }, [user]);

    useEffect(() => {

        refresh();

        const interval = setInterval(refresh, 30000);

        window.addEventListener('notifications-updated', refresh);

        return () => {
            clearInterval(interval);
            window.removeEventListener(
                'notifications-updated',
                refresh
            );
        };

    }, [refresh]);

    async function markAsRead(id) {

        try {
            await api(`/notifications/${id}/read`, {
                method: 'PATCH'
            });

            await refresh();

            window.dispatchEvent(
                new Event('notifications-updated')
            );

            return true;

        } catch (error) {

            setError(error.message);
            return false;
        }
    }

    async function markAllAsRead() {

        try {
            await api('/notifications/read-all', {
                method: 'PATCH'
            });

            await refresh();

            window.dispatchEvent(
                new Event('notifications-updated')
            );

        } catch (error) {

            setError(error.message);
        }
    }

    return {
        notifications,
        unreadCount,
        loading,
        error,
        refresh,
        markAsRead,
        markAllAsRead
    };
}
