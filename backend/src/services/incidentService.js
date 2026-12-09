import {
  getIncidents,
  saveIncident,
  resolveIncident
} from '../models/incidentModel.js';

const TYPES = [
  'application',
  'documents',
  'equipment',
  'access',
  'other'
];

export function listIncidents(role, userId) {
  return getIncidents(role, userId);
}

export function createIncident(userId, profile, input = {}) {
  const type = input.type;

  const description = typeof input.description === 'string'
    ? input.description.trim()
    : '';

  if (!TYPES.includes(type) ||
      description.length < 10 ||
      description.length > 1000) {
    throw Object.assign(
      new Error('Selecciona un asunto y describe el problema entre 10 y 1000 caracteres.'),
      { status: 400 }
    );
  }

  return saveIncident({
    userId,
    studentName: profile.name || '',
    type,
    description
  });
}

export function closeIncident(id, uid, role) {
  return resolveIncident(id, uid, role);
}