import { saveApplication,getApplications,submitApplication,getApplication,latestDocuments,requiredDocumentTypes } from '../models/applicationModel.js';
import { rememberSafely } from '../models/documentRejectionModel.js';
import { getDocuments } from '../models/documentModel.js';
import { SCHOLARSHIP_TYPES } from '../validators/inputValidator.js';
import { academicContext, periodContext } from './academicContext.js';
import { readBuffer,validateDocument } from './pdfValidationService.js';
import { issue,validationError } from '../validators/academicDocumentRules.js';
import { getPeriodConfiguration } from '../models/periodModel.js';
import { operationalSchedule, isOngoing, canSupervise } from '../validators/periodRules.js';
const fail=(message,status)=>Object.assign(new Error(message),{status});
export async function listApplications(role,userId){
  const applications=await getApplications(role,userId);
  if(role==='supervisor'){const c=await getPeriodConfiguration();return applications.filter(a=>canSupervise(a,c,userId));}
  if(role!=='student'||!applications.some(isOngoing))return applications;
  const config=await getPeriodConfiguration();
  return applications.map(a=>isOngoing(a)?{...a,operationalSchedule:operationalSchedule(a,config)}:a);
}
export async function createApplication(user,_input,profile){
  if(!SCHOLARSHIP_TYPES.includes(profile?.scholarshipType))throw fail('Selecciona tu condición de beca en el perfil.',400);
  const {period}=await periodContext();
  return saveApplication(user.uid,{scholarshipType:profile.scholarshipType,periodId:period.id,academicTerm:period.academicTerm,periodRevision:period.revision});
}
export async function submitLoanApplication(user,applicationId){
  const snapshot=await getApplication(applicationId);
  if(!snapshot.exists||snapshot.data().userId!==user.uid)throw fail('Solicitud no encontrada.',404);
  const application=snapshot.data();
  if(application.status!=='pending_documents')throw fail('Esta solicitud ya fue enviada.',409);
  const context=await academicContext(user,application.scholarshipType,application.periodId);
  const latest=latestDocuments(await getDocuments(applicationId));
  const required=requiredDocumentTypes(application.scholarshipType);const expected={},validations={},errors=[];
  for(const type of required){const doc=latest.get(type);if(application.documentRejections?.[type]?.requiresReplacement||!doc||doc.periodId!==context.period.id||!['validated','manual_review'].includes(doc.validation?.status))errors.push(issue(type,'document_missing','Adjunta o vuelve a adjuntar todos los documentos requeridos para validar esta convocatoria.'));else expected[type]=doc.id;}
  if(errors.length)throw validationError(errors,400);
  // Revalidate against current R2 data rather than trusting the earlier result.
  for(const type of required){
    const doc=latest.get(type);let buffer;
    try{buffer=await readBuffer(doc.key);}catch{throw fail('No pudimos consultar uno de los documentos guardados. Intenta nuevamente más tarde.',503);}
    try{validations[type]=await validateDocument({buffer,originalname:doc.fileName},type,context,application.scholarshipType);}catch(e){if(e.issues){await rememberSafely(user.uid,applicationId,type,e,{expectedDocumentId:doc.id});errors.push(...e.issues.map(x=>({...x,documentType:type})));}else throw e;}
  }
  if(errors.length)throw validationError(errors);
  return submitApplication(user.uid,applicationId,expected,context.period,validations,context.record);
}
