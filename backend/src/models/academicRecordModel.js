import { readPeriodCalendar } from './periodModel.js';
import { readJson } from '../config/r2.js';
import { isInstitutionalEmail } from '../validators/inputValidator.js';

export function academicUnavailable() {
  return Object.assign(new Error('No pudimos consultar la información académica. Intenta nuevamente más tarde.'), { status: 503 });
}
export async function academicJson(key) {
  try { return await readJson(key); } catch { throw academicUnavailable(); }
}
export async function findAcademicRecord(email = '', uid = '') {
  if (!isInstitutionalEmail(email)) return null;
  const records = await academicJson(process.env.ACADEMIC_JSON_KEY || 'simulation/academic-records.json');
  if (!Array.isArray(records)) throw academicUnavailable();
  const matches = records.filter(r => r.email?.trim().toLowerCase() === email.trim().toLowerCase());
  if (matches.length > 1) throw academicUnavailable();
  const record = matches[0];
  if (!record) return null;
  // Reserved non-real student numbers may be used only by explicitly authorized Firebase UIDs.
  if (/^00000000[3-8]$/.test(String(record.studentNumber))) {
    let bindings;
    try { bindings = JSON.parse(process.env.ACADEMIC_TEST_ACCOUNT_BINDINGS || '{}'); } catch { throw academicUnavailable(); }
    if (!uid || bindings[record.studentNumber] !== uid) return null;
  }
  return record;
}
export async function getAcademicCalendar() {
  return readPeriodCalendar();
}
export async function getAcademicConfiguration() {
  const [catalog, calendar] = await Promise.all([
    academicJson(process.env.ACADEMIC_PROGRAMS_KEY || 'simulation/academic-programs.json'),
    getAcademicCalendar()
  ]);
  if (!Array.isArray(catalog?.programs)) throw academicUnavailable();
  return { catalog, calendar };
}
