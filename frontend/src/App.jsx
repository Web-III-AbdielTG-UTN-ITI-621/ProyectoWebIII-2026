import { BrowserRouter, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './controllers/useAuth';
import PrivateLayout from './components/PrivateLayout';
import Home from './views/Home';
import { HowItWorks, About } from './views/Information';
import { Login, Register } from './views/Access';
import Profile from './views/Profile';
import Dashboard from './views/Dashboard';
import Applications from './views/Applications';
import Documents from './views/Documents';
import SupportCenter from './views/SupportCenter';
import ReviewApplication from './views/ReviewApplication';
import Inventory from './views/Inventory';
import StaffWork from './views/StaffWork';
import Users from './views/Users';
import ScrollToTop from './components/ScrollToTop';
import Notifications from './views/Notifications';
import Obligations from './views/Obligations';
import Maintenance from './views/Maintenance';

function CreateProfile() {
  const { user, profile, profileError, loading } = useAuth();

  if (loading) return <main className="container-width section">Comprobando sesión...</main>;
  if (!user) return <Navigate to="/" replace />;
  if (!user.emailVerified) return <Navigate to="/app" replace />;

  if (profileError) {
    return (
      <main className="container-width section">
        <p role="alert">{profileError}</p>
      </main>
    );
  }

  if (profile && (profile.role !== 'student' || profile.scholarshipType)) {
    return <Navigate to="/app" replace />;
  }

  return (
    <main className="onboarding-screen">
      <div className="container-width onboarding-content">
        <Link to="/" className="onboarding-back">
          Volver al inicio
        </Link>
        <Profile />
      </div>
    </main>
  );
}

function RoleOnly({ roles, children }) {
  const { profile } = useAuth();

  return roles.includes(profile?.role)
    ? children
    : <Navigate to="/app" replace />;
}

function Application() {
  const location = useLocation();

  const isAccess =
    location.pathname === '/login' ||
    location.pathname === '/register';

  const [previousPage, setPreviousPage] = useState({
    pathname: '/'
  });

  useEffect(() => {
    if (!isAccess) setPreviousPage(location);
  }, [isAccess, location]);

  const publicPages = ['/', '/how-it-works', '/about'];

  const fallback = publicPages.includes(previousPage.pathname)
    ? previousPage
    : { pathname: '/' };

  const background = isAccess
    ? location.state?.backgroundLocation || fallback
    : location;

  return (
    <>
      <Routes location={background}>

        <Route path="/" element={<Home />} />

        <Route
          path="/how-it-works"
          element={<HowItWorks />}
        />

        <Route path="/about" element={<About />} />

        <Route
          path="/create-profile"
          element={<CreateProfile />}
        />

        <Route path="/app" element={<PrivateLayout />}>

          <Route index element={<Dashboard />} />

          <Route path="profile" element={<Profile />} />

          <Route
    path="obligations"
    element={
        <RoleOnly roles={['administrator']}>
            <Obligations />
        </RoleOnly>
    }
/>

<Route
    path="obligations"
    element={
        <RoleOnly roles={['administrator']}>
            <Obligations />
        </RoleOnly>
    }
/>

<Route
    path="maintenance"
    element={
        <RoleOnly roles={['technician']}>
            <Maintenance />
        </RoleOnly>
    }
/>

          <Route
              path="notifications"
              element={
                  <RoleOnly roles={[
                      'student',
                      'administrator',
                      'supervisor',
                      'technician',
                      'delivery'
                  ]}>
                      <Notifications />
                  </RoleOnly>
              }
          />

          <Route
            path="applications"
            element={
              <RoleOnly roles={['supervisor', 'administrator']}>
                <Applications />
              </RoleOnly>
            }
          />

          <Route
            path="presentar"
            element={
              <RoleOnly roles={['student']}>
                <Documents />
              </RoleOnly>
            }
          />

          <Route
            path="new"
            element={<Navigate to="/app/presentar" replace />}
          />

          <Route
            path="documents"
            element={<Navigate to="/app/presentar" replace />}
          />

          <Route
            path="review/:id"
            element={
              <RoleOnly roles={['supervisor', 'administrator']}>
                <ReviewApplication />
              </RoleOnly>
            }
          />

          <Route
            path="support"
            element={
              <RoleOnly roles={[
                'student',
                'supervisor',
                'administrator',
                'technician',
                'delivery'
              ]}>
                <SupportCenter />
              </RoleOnly>
            }
          />

          <Route
            path="tracking"
            element={<Navigate to="/app" replace />}
          />

          <Route
            path="incidents"
            element={<Navigate to="/app/support" replace />}
          />

          <Route
            path="messages"
            element={<Navigate to="/app/support" replace />}
          />

          <Route
            path="inventory"
            element={
              <RoleOnly roles={['administrator', 'supervisor']}>
                <Inventory />
              </RoleOnly>
            }
          />

          <Route
            path="users"
            element={
              <RoleOnly roles={['administrator']}>
                <Users />
              </RoleOnly>
            }
          />

          <Route
            path="deliveries"
            element={
              <RoleOnly roles={['delivery']}>
                <StaffWork standalone />
              </RoleOnly>
            }
          />

        </Route>

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>

      {location.pathname === '/login' && (
        <Login backgroundLocation={background} />
      )}

      {location.pathname === '/register' && (
        <Register backgroundLocation={background} />
      )}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <Application />
      </AuthProvider>
    </BrowserRouter>
  );
}