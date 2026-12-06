export const ROLES = ['student', 'administrator', 'supervisor', 'delivery', 'technician'];
export const DOCUMENT_TYPES = ['enrollment', 'application', 'student_identification', 'guarantor', 'socioeconomic_support'];
export const SCHOLARSHIP_TYPES = ['scholarship', 'nonScholarship'];

export function isInstitutionalEmail(email = '') {
  return /^[^@\s]+@est\.utn\.ac\.cr$/i.test(email.trim());
}

export function cleanText(value, maxLength = 180) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function isPdf(buffer) {
  return Buffer.isBuffer(buffer) && buffer.subarray(0, 5).toString() === '%PDF-';
}
