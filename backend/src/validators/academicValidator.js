import { isInstitutionalEmail } from './inputValidator.js';

export function matchesInstitutionalAccount(record, email) {
  return Boolean(record && isInstitutionalEmail(email) && record.email?.toLowerCase() === email.toLowerCase());
}

export function publicAcademicData(record) {
  return {
    studentNumber: record.studentNumber,
    fullName: record.fullName,
    program: record.program,
    campus: record.campus,
    term: record.term,
    scholarship: record.scholarship,
    courses: record.courses,
    enrollment: record.enrollment
  };
}
