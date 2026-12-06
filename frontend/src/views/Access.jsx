import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword,
  signInWithPopup, GoogleAuthProvider, updateProfile
} from 'firebase/auth';
import { auth } from '../services/firebase';
import '../styles/access-modal.css';
import '../styles/access-stability.css';

function GoogleIcon() {
  return <svg className="access-google-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path fill="#4285F4" d="M21.35 12.24c0-.72-.06-1.45-.19-2.15H12v4.08h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.14c1.83-1.69 2.91-4.18 2.91-7.32Z" />
    <path fill="#34A853" d="M12 21.5c2.63 0 4.83-.87 6.44-2.35l-3.14-2.44c-.87.59-1.98.94-3.3.94-2.54 0-4.69-1.72-5.46-4.03H3.31v2.53A9.73 9.73 0 0 0 12 21.5Z" />
    <path fill="#FBBC05" d="M6.54 13.62A5.86 5.86 0 0 1 6.23 12c0-.56.11-1.1.31-1.62V7.85H3.31A9.73 9.73 0 0 0 2.3 12c0 1.5.36 2.9 1.01 4.15l3.23-2.53Z" />
    <path fill="#EA4335" d="M12 6.35c1.43 0 2.7.49 3.7 1.45l2.78-2.77A9.25 9.25 0 0 0 12 2.5a9.73 9.73 0 0 0-8.69 5.35l3.23 2.53c.77-2.31 2.92-4.03 5.46-4.03Z" />
  </svg>;
}

function accessError(error) {
  const messages = {
    'auth/email-already-in-use': 'Este correo ya está registrado. Puedes iniciar sesión.',
    'auth/invalid-email': 'Ingresa una dirección de correo válida.',
    'auth/weak-password': 'Usa una contraseña de al menos seis caracteres.',
    'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
    'auth/too-many-requests': 'Demasiados intentos. Inténtalo más tarde.',
    'auth/popup-closed-by-user': 'Se cerró el inicio de sesión con Google.',
    'auth/unauthorized-domain': 'Autoriza este dominio en Firebase Authentication.',
    'auth/operation-not-allowed': 'Este método de acceso no está habilitado en Firebase.',
    'auth/network-request-failed': 'No hay conexión con Firebase. Comprueba tu conexión.'
  };
  return messages[error.code] || error.message || 'No se pudo iniciar sesión.';
}

function AccessForm({ registration = false, backgroundLocation }) {
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const emailRef = useRef(null);
  const closingRef = useRef(false);
  const closeTimer = useRef(null);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const destination = backgroundLocation
      ? `${backgroundLocation.pathname}${backgroundLocation.search || ''}${backgroundLocation.hash || ''}`
      : '/';
    const finish = () => navigate(destination, { replace: true, state: { preserveScroll: true } });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    setClosing(true);
    closeTimer.current = window.setTimeout(finish, 160);
  }, [backgroundLocation?.pathname, backgroundLocation?.search, backgroundLocation?.hash, navigate]);

  useLayoutEffect(() => {
    // Reserve the scrollbar gutter before the dialog is opened (global CSS).
    // Lock only the root scrolling element, without changing the body's width or position.
    const root = document.documentElement;
    const originalOverflow = root.style.overflow;
    const previouslyFocused = document.activeElement;
    root.style.overflow = 'hidden';
    emailRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = originalOverflow;
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) previouslyFocused.focus({ preventScroll: true });
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  useLayoutEffect(() => {
    function handleKeys(event) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])')];
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus({ preventScroll: true }); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus({ preventScroll: true }); }
    }
    document.addEventListener('keydown', handleKeys);
    return () => document.removeEventListener('keydown', handleKeys);
  }, [close]);

  function change(field, value) { setForm(current => ({ ...current, [field]: value })); }

  async function submit(event) {
    event.preventDefault();
    if (closingRef.current) return;
    setError(''); setLoading(true);
    try {
      if (!auth) throw new Error('Configura Firebase en frontend/.env.');
      if (registration) {
        const credentials = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password);
        await updateProfile(credentials.user, { displayName: form.name.trim() });
        await sendEmailVerification(credentials.user);
      } else { await signInWithEmailAndPassword(auth, form.email.trim(), form.password); }
      navigate('/app');
    } catch (result) { setError(accessError(result)); }
    finally { setLoading(false); }
  }

  async function loginWithGoogle() {
    if (closingRef.current) return;
    setError(''); setLoading(true);
    try {
      if (!auth) throw new Error('Configura Firebase.');
      await signInWithPopup(auth, new GoogleAuthProvider()); navigate('/app');
    } catch (result) { setError(accessError(result)); }
    finally { setLoading(false); }
  }

  return <div className={`access-overlay${closing ? ' access-closing' : ''}`} onMouseDown={event => {
    if (event.target === event.currentTarget) close();
  }}>
    <section className="access-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="access-dialog-title" aria-describedby="access-dialog-description">
      <button type="button" className="access-close" aria-label="Cerrar ventana" onClick={close}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" /></svg>
      </button>
      <p className="micro access-eyebrow">PORTAL APOYOTEC</p>
      <h1 id="access-dialog-title">{registration ? 'Crear cuenta' : 'Bienvenido de nuevo'}</h1>
      <p id="access-dialog-description" className="access-description">
        {registration ? 'Crea tu cuenta con cualquier correo electrónico válido.' : 'Ingresa para consultar tus solicitudes y documentos.'}
      </p>
      <form onSubmit={submit} className="access-form">
        {registration && <label>Nombre completo
          <input className="access-input" autoComplete="name" required value={form.name} onChange={event => change('name', event.target.value)} />
        </label>}
        <label>Correo electrónico
          <input ref={emailRef} className="access-input" type="email" autoComplete="username" required value={form.email} onChange={event => change('email', event.target.value)} placeholder="correo@ejemplo.com" />
        </label>
        <label>Contraseña
          <input className="access-input" type="password" autoComplete={registration ? 'new-password' : 'current-password'} minLength={6} required value={form.password} onChange={event => change('password', event.target.value)} />
        </label>
        {error && <p role="alert" className="error access-error">{error}</p>}
        <button type="submit" className="primary-button access-submit" disabled={loading || closing}>
          {loading ? 'Procesando...' : registration ? 'Crear cuenta' : 'Iniciar sesión'}
        </button>
      </form>
      <button type="button" className="access-google-button" onClick={loginWithGoogle} disabled={loading || closing}>
        <GoogleIcon /><span>{registration ? 'Registrarse con Google' : 'Continuar con Google'}</span>
      </button>
      <p className="access-switch">
        {registration ? '¿Ya tienes cuenta?' : '¿Aún no tienes cuenta?'}{' '}
        <Link to={registration ? '/login' : '/register'} state={{ backgroundLocation }} replace>
          {registration ? 'Inicia sesión' : 'Regístrate'}
        </Link>
      </p>
    </section>
  </div>;
}

export function Login({ backgroundLocation }) { return <AccessForm backgroundLocation={backgroundLocation} />; }
export function Register({ backgroundLocation }) { return <AccessForm key="registration" registration backgroundLocation={backgroundLocation} />; }
