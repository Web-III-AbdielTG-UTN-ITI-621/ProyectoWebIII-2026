import { api } from '../services/api';
import { auth } from '../services/firebase';

export const getApplications = () => api('/applications');
export const createApplication = data => api('/applications', { method: 'POST', body: JSON.stringify(data) });
export const submitApplication = id => api(`/applications/${encodeURIComponent(id)}/submit`, { method: 'POST' });
export const getDocuments = applicationId => api(`/documents?applicationId=${encodeURIComponent(applicationId)}`);

export function uploadDocument(file, type, applicationId) {
  const body = new FormData();
  // Put identifiers before the file so the server can identify an oversized upload.
  body.append('type', type);
  body.append('applicationId', applicationId);
  body.append('file', file);
  return api('/documents', { method: 'POST', body });
}

export async function viewDocument(id) {
  const tab = window.open('', '_blank');
  try {
    const token = await auth.currentUser.getIdToken();
    const response = await fetch(`/api/documents/${encodeURIComponent(id)}/file`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) throw new Error('No se pudo abrir el documento.');
    const url = URL.createObjectURL(await response.blob());
    if (tab) { tab.location.href = url; }
    else { const link = document.createElement('a'); link.href = url; link.download = 'documento.pdf'; link.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (error) { if (tab) tab.close(); throw error; }
}
