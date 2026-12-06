import { findAcademicRecord } from '../models/academicRecordModel.js';
import { matchesInstitutionalAccount, publicAcademicData } from '../validators/academicValidator.js';
export async function getMyAcademicRecord(email, uid) {
  const record = await findAcademicRecord(email, uid);
  return matchesInstitutionalAccount(record, email) ? { found: true, record: publicAcademicData(record) } : { found: false };
}
