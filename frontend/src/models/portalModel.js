import { api } from '../services/api';

export const getMessages = id => api(`/messages/${encodeURIComponent(id)}`);
export const sendMessage = (id, text) => api(`/messages/${encodeURIComponent(id)}`, {
  method: 'POST', body: JSON.stringify({ text })
});
export const getIncidents = () => api('/incidents');
export const reportIncident = data => api('/incidents', { method: 'POST', body: JSON.stringify(data) });
export const resolveIncident = id => api(`/incidents/${encodeURIComponent(id)}/resolve`, { method: 'PATCH' });
export const allowCorrection = (id, type, enabled) => api(`/applications/${encodeURIComponent(id)}/correction`, {
  method: 'PATCH', body: JSON.stringify({ type, enabled })
});
export function updateTechnicalIncident(id, data) {
  return api(`/incidents/${encodeURIComponent(id)}/technical`, {
    method: 'PATCH',
    body: JSON.stringify(data)
  });
}
export function getReplacementEquipment(id) {
  return api(
    `/incidents/${encodeURIComponent(id)}/replacements`
  );
}