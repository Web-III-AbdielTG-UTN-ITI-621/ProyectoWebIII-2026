import { API_URL } from '../services/api';
import { api } from '../services/api';
import { auth } from '../services/firebase';

export const getSupportTickets = () => api('/support');
export const getSupportTicket = id => api(`/support/${encodeURIComponent(id)}`);

export const getSupportRecipients = () => api('/support/recipients');

export function createSupportTicket(data, file) {
  const body = new FormData();
  body.append('category', data.category);
  body.append('subject', data.subject);
  body.append('description', data.description);
  body.append('recipientId', data.recipientId || '');
  if (file) body.append('file', file);
  return api('/support', { method: 'POST', body });
}

export function sendSupportMessage(id, text, file) {
  const body = new FormData();
  body.append('text', text);
  if (file) body.append('file', file);
  return api(`/support/${encodeURIComponent(id)}/messages`, { method: 'POST', body });
}

export const claimSupportTicket = id => api(`/support/${encodeURIComponent(id)}/claim`, { method: 'PATCH' });
export const resolveSupportTicket = id => api(`/support/${encodeURIComponent(id)}/resolve`, { method: 'PATCH' });

export async function loadSupportImage(ticketId, messageId) {
  const token = await auth.currentUser.getIdToken();
  const response = await fetch(`${API_URL}/api/support/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}/image`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) throw new Error('No se pudo abrir la imagen.');
  return URL.createObjectURL(await response.blob());
}
