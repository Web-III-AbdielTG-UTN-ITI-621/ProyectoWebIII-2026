import { auth, db } from '../config/firebase.js';

const sessionErrors = new Set([
  'auth/invalid-id-token',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/argument-error',
  'auth/user-not-found',
  'auth/user-disabled'
]);

export async function requireSession(request, response, next) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return response.status(401).json({ message: 'Sign in first.' });

  try {
    request.user = await auth.verifyIdToken(token, true);
    next();
  } catch (error) {
    console.error('[Firebase Auth] Session verification failed:', error.code || 'unknown', error.message);
    const invalidSession = sessionErrors.has(error.code);
    response.status(invalidSession ? 401 : 503).json({
      message: invalidSession
        ? 'La sesión no es válida o ha vencido. Cierra sesión y vuelve a ingresar.'
        : 'Firebase no pudo comprobar la sesión. Revisa la terminal del backend.'
    });
  }
}

export async function requireProfile(request, response, next) {
  try {
    if (!request.user.email_verified) {
      return response.status(403).json({ message: 'Verify your email first.' });
    }
    const document = await db.collection('users').doc(request.user.uid).get();
    if (!document.exists) return response.status(403).json({ message: 'Complete your profile.' });
    request.profile = document.data();
    if (!request.profile.active) return response.status(403).json({ message: 'Account disabled.' });
    next();
  } catch (error) { next(error); }
}

export function allowRoles(...roles) {
  return (request, response, next) => roles.includes(request.profile?.role)
    ? next()
    : response.status(403).json({ message: 'Insufficient permissions.' });
}
