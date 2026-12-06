import { onRequest } from 'firebase-functions/v2/https';
import app from './app.js';

export const api = onRequest({
  region: 'us-central1',
  secrets: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']
}, app);
