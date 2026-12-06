import { getMyAcademicRecord } from '../services/academicService.js';
export async function getRecord(request, response, next) {
  try { response.json(await getMyAcademicRecord(request.user.email || '', request.user.uid)); }
  catch (error) { next(error); }
}
