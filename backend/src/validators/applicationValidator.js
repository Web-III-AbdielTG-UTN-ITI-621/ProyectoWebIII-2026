import { cleanText } from './inputValidator.js';

export function validateApplication(input = {}) {
  const deviceType = cleanText(input.deviceType, 70);
  const justification = cleanText(input.justification, 1500);
  const guarantorName = cleanText(input.guarantor?.name, 120);
  const guarantorId = cleanText(input.guarantor?.identification, 30);
  if (!deviceType || justification.length < 30 || !guarantorName || !guarantorId) {
    throw Object.assign(new Error('Complete the device need, justification and at least one guarantor.'), { status: 400 });
  }
  const needs = Array.isArray(input.needs)
    ? input.needs.filter(item => typeof item === 'string').slice(0, 5).map(item => cleanText(item, 80))
    : [];
  return { deviceType, justification, needs, guarantor: { name: guarantorName, identification: guarantorId } };
}
