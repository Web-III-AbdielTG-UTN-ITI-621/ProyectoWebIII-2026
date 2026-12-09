
import {
    Link,
    NavLink,
    Outlet,
    Navigate,
    useNavigate
} from 'react-router-dom';

import {
    disablePushNotifications
} from '../services/pushNotifications';

import {
    signOut,
    sendEmailVerification
} from 'firebase/auth';


import { auth } from '../services/firebase';
import { useAuth } from '../controllers/useAuth';
import { useState } from 'react';

import Brand from './Brand';

import {
    ReturnNoticeProvider,
    ReturnNoticeBanner
} from './ReturnNotices';

import NotificationBell from './NotificationBell';

const navigation = {

    student: [
        { path: '/app', title: 'Resumen' },
        { path: '/app/presentar', title: 'Mi solicitud' },
        { path: '/app/support', title: 'Ayuda y soporte' },
        { path: '/app/profile', title: 'Mi perfil' }
    ],

    administrator: [
    { path: '/app', title: 'Inicio' },
    { path: '/app/inventory', title: 'Inventario' },
    { path: '/app/users', title: 'Usuarios' },
    { path: '/app/applications', title: 'Solicitudes' },
    { path: '/app/obligations', title: 'Incumplimientos' },
    { path: '/app/support', title: 'Ayuda y soporte' },
    { path: '/app/profile', title: 'Mi perfil' }
],

    supervisor: [
        { path: '/app', title: 'Inicio' },
        { path: '/app/applications', title: 'Solicitudes' },
        { path: '/app/inventory', title: 'Inventario' },
        { path: '/app/support', title: 'Ayuda y soporte' },
        { path: '/app/profile', title: 'Mi perfil' }
    ],

    delivery: [
        { path: '/app', title: 'Inicio' },
        { path: '/app/deliveries', title: 'Entregas y devoluciones' },
        { path: '/app/support', title: 'Ayuda y soporte' },
        { path: '/app/profile', title: 'Mi perfil' }
    ],

    technician: [
    { path: '/app', title: 'Inicio' },
    { path: '/app/maintenance', title: 'Mantenimiento' },
    { path: '/app/support', title: 'Ayuda y soporte' },
    { path: '/app/profile', title: 'Mi perfil' }
]
};

function VerifyEmail({ user, refreshSession }) {

    const [message, setMessage] = useState('');
    const navigate = useNavigate();

    async function resend() {

        try {
            await sendEmailVerification(user);

            setMessage(
                'Te enviamos un nuevo enlace de verificación.'
            );

        } catch (error) {
            setMessage(error.message);
        }
    }

    async function check() {

        try {
            await refreshSession();

            if (!auth.currentUser?.emailVerified) {

                setMessage(
                    'El correo todavía no aparece como verificado.'
                );
            }

        } catch (error) {
            setMessage(error.message);
        }
    }

    async function logout() {
        navigate('/', { replace: true });
        await disablePushNotifications();    }

    return (

        <main className="onboarding-screen">

            <div className="container-width onboarding-content">

                <Link to="/" className="onboarding-back">
                    Volver al inicio
                </Link>

                <div className="form-screen">

                    <p className="micro">
                        PORTAL APOYOTEC
                    </p>

                    <h1>Verifica tu correo</h1>

                    <p className="secondary-text">
                        Enviamos un enlace de verificación a
                        {' '}{user.email}.
                        Abre tu correo y confirma tu dirección
                        para continuar.
                    </p>

                    <div className="d-flex flex-wrap gap-3 mt-4">

                        <button
                            type="button"
                            className="primary-button"
                            onClick={check}
                        >
                            Ya verifiqué mi correo
                        </button>

                        <button
                            type="button"
                            className="secondary-action"
                            onClick={resend}
                        >
                            Reenviar correo
                        </button>

                        <button
                            type="button"
                            className="secondary-action"
                            onClick={logout}
                        >
                            Cerrar sesión
                        </button>

                    </div>

                    {message && (
                        <p className="note" role="status">
                            {message}
                        </p>
                    )}

                </div>

            </div>

        </main>
    );
}

export default function PrivateLayout() {

    const navigate = useNavigate();

    const {
        user,
        profile,
        loading,
        profileError,
        refreshSession
    } = useAuth();

    const [logoutError, setLogoutError] = useState('');

    async function logout() {

    try {

        await disablePushNotifications();

        await signOut(auth);

        navigate('/', { replace: true });

    } catch (error) {

        setLogoutError(
            error.message ||
            'No se pudo cerrar la sesión. Inténtalo nuevamente.'
        );
    }
}

    if (loading) {
        return (
            <main className="container-width section">
                Comprobando sesión...
            </main>
        );
    }

    if (!user) {
        return <Navigate to="/" replace />;
    }

    if (!user.emailVerified) {
        return (
            <VerifyEmail
                user={user}
                refreshSession={refreshSession}
            />
        );
    }

    if (profileError) {
        return (
            <main className="container-width section">

                <h1>No se pudo cargar tu perfil</h1>

                <p role="alert">
                    {profileError}
                </p>

                <Link to="/">
                    Volver al inicio
                </Link>

            </main>
        );
    }

    if (profile && profile.active !== true) {

        return (
            <main className="onboarding-screen">

                <div className="container-width onboarding-content">

                    <h1>Acceso no disponible</h1>

                    <p className="secondary-text">
                        Tu acceso al portal está inactivo.
                        Comunícate con la administración.
                    </p>

                    <button
                        className="secondary-action"
                        onClick={logout}
                    >
                        Cerrar sesión
                    </button>

                </div>

            </main>
        );
    }

    if (
        !profile ||
        (
            profile.role === 'student' &&
            !profile.scholarshipType
        )
    ) {
        return <Navigate to="/create-profile" replace />;
    }

    const roleLabel = {
        student: 'Estudiante',
        supervisor: 'Supervisor',
        administrator: 'Administrador',
        delivery: 'Entrega y devolución',
        technician: 'Técnico'
    }[profile.role] || 'Usuario';

    return (

        <div className="private-layout">

            <aside className="sidebar">

                <Link to="/" className="no-underline">
                    <Brand />
                </Link>

                <nav
                    className="portal-navigation"
                    aria-label="Menú del portal"
                >

                    {(
                        navigation[profile.role] ||
                        navigation.student
                    ).map(item => (

                        <NavLink
                            key={item.path}
                            end={item.path === '/app'}
                            to={item.path}
                        >
                            {item.title}
                        </NavLink>

                    ))}

                </nav>

                <div className="sidebar-user">

                    <p className="mb-1">
                        {profile.name}
                    </p>

                    <small className="text-muted">
                        {roleLabel}
                    </small>

                    <button
                        type="button"
                        onClick={logout}
                    >
                        Cerrar sesión
                    </button>

                    {logoutError && (
                        <p role="alert" className="error">
                            {logoutError}
                        </p>
                    )}

                </div>

            </aside>

            <main className="private-content">

                <div className="private-notification-bar">

                    <NotificationBell key={user.uid} />

                </div>

                {profile.role === 'student' ? (

                    <ReturnNoticeProvider
                        key={user.uid}
                        uid={user.uid}
                    >

                        <ReturnNoticeBanner />

                        <Outlet />

                    </ReturnNoticeProvider>

                ) : (

                    <Outlet />

                )}

            </main>

        </div>
    );
}
