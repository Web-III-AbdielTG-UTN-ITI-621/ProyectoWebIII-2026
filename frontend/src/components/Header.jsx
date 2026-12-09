
import { Link, useLocation } from 'react-router-dom';
import Brand from './Brand';
import { useAuth } from '../controllers/useAuth';
import NotificationBell from './NotificationBell';

export default function Header() {

    const { user, profile, loading } = useAuth();
    const location = useLocation();

    return (
        <header className="header">

            <div className="container-width d-flex align-items-center justify-content-between">

                <Link to="/" className="no-underline">
                    <Brand />
                </Link>

                <nav
                    aria-label="Navegación principal"
                    className="d-flex gap-4 align-items-center"
                >

                    <Link to="/">Inicio</Link>

                    <Link to="/how-it-works">
                        Proceso
                    </Link>

                    <Link to="/about">
                        Nosotros
                    </Link>

                    {!loading &&
                        user?.emailVerified &&
                        profile?.active === true && (
                            <NotificationBell key={user.uid} />
                        )
                    }

                    <Link
                        to={user ? '/app' : '/login'}
                        state={
                            user
                                ? undefined
                                : { backgroundLocation: location }
                        }
                        className="nav-login"
                    >
                        {user ? 'Mi espacio' : 'Acceder'}
                    </Link>

                </nav>

            </div>

        </header>
    );
}
