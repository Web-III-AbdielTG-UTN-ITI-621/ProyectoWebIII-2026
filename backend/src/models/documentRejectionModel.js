import { db } from '../config/firebase.js';
import { completenessMessage } from '../validators/templateCompleteness.js';
import { DOCUMENT_TYPES } from '../validators/inputValidator.js';

// Only server-defined messages are retained. Never persist the submitted values,
// original file name, PDF bytes, extracted text or R2 object keys for a rejection.
const completenessCodes=new Set(['required_field','required_signature','template_blank','scholarship_selection','scholarship_status_missing','scholarship_selection_conflict','family_members_missing','guarantor_id_missing','template_unreadable_fields']);
const messages = {
  invalid_pdf:'Selecciona un archivo en formato PDF válido.',
  empty_pdf:'El documento está vacío. Adjunta un PDF que contenga la información solicitada.',
  password_pdf:'Adjunta una versión del PDF sin contraseña.',
  unreadable_pdf:'No se pudo abrir el documento. Adjunta un PDF en buen estado.',
  unreadable_enrollment:'Adjunta la boleta original descargada de AVATAR.',
  too_many_pages:'El PDF supera el límite de 40 páginas.',
  file_too_large:'El archivo supera el tamaño máximo de 8 MB.',
  template_pages:'El número de páginas no corresponde a la plantilla requerida.',
  template_geometry:'Utiliza la plantilla sin modificar su tamaño u orientación.',
  template_content:'Utiliza la plantilla disponible en el portal sin modificar su estructura.',
  template_layout:'Utiliza la plantilla disponible en el portal sin modificar su estructura.',
  template_fields:'La estructura del formulario no corresponde a la plantilla requerida.',
  invalid_date:'Fecha de solicitud: ingresa una fecha válida.',
  date_outside_period:'Fecha de solicitud: está fuera del período de solicitudes.',
  future_date:'Fecha de solicitud: no puede ser posterior a la fecha actual.',
  program_mismatch:'Carrera: no coincide con el registro académico.',
  degree_mismatch:'El grado académico no coincide con el registro.',
  level_mismatch:'El nivel curricular no coincide con el registro.',
  term_mismatch:'El cuatrimestre no corresponde al período académico de la convocatoria.',
  identity_mismatch:'El número de identificación no coincide con el registro académico.',
  name_mismatch:'El nombre completo no coincide con el registro académico.',
  email_mismatch:'El correo institucional no corresponde a tu registro académico.',
  record_missing:'No se encontró un registro académico asociado a tu cuenta institucional.',
  student_inactive:'Tu registro académico no se encuentra activo.',
  enrollment_not_current:'No se encontró una matrícula activa para el cuatrimestre de esta convocatoria.',
  academic_term_closed:'El cuatrimestre de la convocatoria no se encuentra vigente.',
  period_closed:'El período de solicitudes no se encuentra abierto.',
  scholarship_mismatch:'La condición de beca no coincide con el registro vigente. Revisa tu perfil o solicita asistencia.',
  profile_scholarship_mismatch:'La condición de beca de tu perfil no coincide con esta solicitud. Solicita asistencia.',
  course_mismatch:'Una asignatura no coincide con el registro de matrícula.',
  course_detail_mismatch:'Los datos de una asignatura no coinciden con el registro de matrícula.',
  schedule_mismatch:'El horario o aula de una asignatura no coincide con el registro.',
  charge_mismatch:'Un cargo, descuento o exoneración no coincide con el registro.'
};
const enrollmentFields={reference:'El número de boleta',campus:'La sede',studentNumber:'El carné',fullName:'El nombre',program:'La carrera',plan:'El plan de estudios',term:'El período académico',courses:'Las asignaturas',totalCredits:'El total de créditos',average:'El promedio ponderado',tuition:'La colegiatura',enrollmentFee:'El costo de matrícula',otherCharges:'Los otros cargos',scholarships:'La exoneración de beca',discounts:'Los descuentos',taxes:'Los impuestos',total:'El total a pagar',formalizedAt:'La fecha y hora de formalización',charges:'Los cargos y descuentos',scholarship:'La condición o categoría de beca'};
const wrongDocument={enrollment:'El archivo adjuntado no corresponde a una boleta de matrícula de AVATAR.',application:'El archivo adjuntado no corresponde al formulario de solicitud requerido.',guarantor:'El archivo adjuntado no corresponde al compromiso de la persona garante.'};
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
export function safeRejection(type,error){
  if(!DOCUMENT_TYPES.includes(type)||![400,409,413,422].includes(error?.status))return [];
  const raw=Array.isArray(error.issues)?error.issues:[];
  const safe=[];
  for(const item of raw){
    const code=String(item.code||'');
    if(!['enrollment','application'].includes(type)&&!['invalid_pdf','empty_pdf','password_pdf','unreadable_pdf','too_many_pages','file_too_large','wrong_document','template_pages','template_geometry','template_content','template_layout','template_fields'].includes(code)&&!(type==='guarantor'&&completenessCodes.has(code)))continue;
    let message;
    if(completenessCodes.has(code))message=completenessMessage(code,item.field);
    else if(code==='wrong_document')message=wrongDocument[type]||'El documento adjuntado no corresponde al solicitado.';
    else if(code==='enrollment_mismatch')message=own(enrollmentFields,item.field)?`${enrollmentFields[item.field]} no coincide con el registro académico.`:'Los datos de matrícula no coinciden con el registro académico.';
    else if(own(messages,code))message=messages[code];
    if(message&&!safe.some(x=>x.message===message))safe.push({code,message});
  }
  return safe.slice(0,100);
}
export const pendingRejectionsRef=(uid,periodId)=>db.collection('users').doc(uid).collection('documentObservations').doc(`pending-${periodId}`);
export async function getPendingRejections(uid,periodId){
  const snapshot=await pendingRejectionsRef(uid,periodId).get();
  return snapshot.exists?snapshot.data().rejections||{}:{};
}
export function resolveRejection(previous){
  return previous?.status==='rejected'?{...previous,status:'resolved',requiresReplacement:false,resolvedAt:Date.now()}:previous;
}
export async function rememberRejection(userId,applicationId,type,error,options={}){
  const issues=safeRejection(type,error);
  if(!issues.length||(!applicationId&&!options.periodId))return;
  const ref=applicationId?db.collection('applications').doc(applicationId):pendingRejectionsRef(userId,options.periodId);
  await db.runTransaction(async tx=>{
    const snap=await tx.get(ref);
    if(applicationId){
      if(!snap.exists)return;
      const app=snap.data();
      if(app.userId!==userId||!(app.status==='pending_documents'||(app.status==='pending_review'&&(app.correctionTypes||[]).includes(type))))return;
      if(type==='socioeconomic_support'&&app.scholarshipType!=='nonScholarship')return;
      if(options.expectedDocumentId){
        const docs=await tx.get(db.collection('documents').where('applicationId','==',applicationId));
        const latest=docs.docs.filter(d=>d.data().type===type).sort((a,b)=>(b.data().createdAt?.toMillis?.()??0)-(a.data().createdAt?.toMillis?.()??0)||String(b.id).localeCompare(String(a.id)))[0];
        if(latest?.id!==options.expectedDocumentId)return;
      }
    }
    const key=applicationId?'documentRejections':'rejections';
    const previous=snap.exists?snap.data()[key]||{}:{};
    const prior=previous[type];
    const rejections={...previous,[type]:{status:'rejected',issues,requiresReplacement:Boolean(options.expectedDocumentId||prior?.status==='rejected'&&prior.requiresReplacement),attemptCount:Math.min(1000000,(Number(prior?.attemptCount)||0)+1),updatedAt:Date.now()}};
    if(applicationId)tx.update(ref,{[key]:rejections});
    else tx.set(ref,{[key]:rejections});
  });
}
// A failure writing an observation must not allow the rejected file to be stored.
export async function rememberSafely(userId,applicationId,type,error,options={}){
  try{await rememberRejection(userId,applicationId,type,error,options);}catch{console.error('ApoyoTec: no se pudo registrar una observación documental.');}
}
