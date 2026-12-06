import { canonicalCampus } from '../validators/campusCatalog.js';
import { assertOpenInTransaction } from './periodModel.js';
import { isOngoing, studentPeriodSnapshot, assertCampus } from '../validators/periodRules.js';
import { db, serverTimestamp } from '../config/firebase.js';
import { pendingRejectionsRef, resolveRejection } from './documentRejectionModel.js';
const collection=db.collection('applications');
const fail=(message,status)=>Object.assign(new Error(message),{status});
const millis=d=>d.createdAt?.toMillis?.()??0;
export function latestDocuments(documents){
  const latest=new Map();
  for(const d of [...documents].sort((a,b)=>millis(a)-millis(b)||String(a.id).localeCompare(String(b.id))))latest.set(d.type,d);
  return latest;
}
export function requiredDocumentTypes(scholarshipType){
  const required=['enrollment','application','student_identification','guarantor'];
  if(scholarshipType==='nonScholarship')required.push('socioeconomic_support');
  return required;
}
export async function saveApplication(userId,input){
  const reference=collection.doc();const profile=db.collection('users').doc(userId);
  const existing=collection.where('userId','==',userId);
  return db.runTransaction(async tx=>{
    const user=await tx.get(profile);
    const applications=await tx.get(existing);
    const pendingRef=pendingRejectionsRef(userId,input.periodId);
    const pending=await tx.get(pendingRef);
    await assertOpenInTransaction(tx,input.periodId,input.periodRevision);
    const pendingRejections=pending.exists?pending.data().rejections||{}:{};
    if(!user.exists||!user.data().active||user.data().role!=='student')throw fail('Tu perfil de estudiante no está disponible.',403);
    if(user.data().scholarshipType!==input.scholarshipType)throw fail('Tu condición de beca cambió. Actualiza el perfil.',409);
    if(applications.docs.some(d=>isOngoing(d.data())))throw fail('Ya tienes una solicitud o préstamo en curso. Finaliza ese trámite antes de iniciar otro.',409);
    const duplicate=applications.docs.find(d=>d.data().periodId===input.periodId);
    if(duplicate){if(duplicate.data().status==='pending_documents'){
      if(pending.exists){tx.update(duplicate.ref,{documentRejections:{...pendingRejections,...(duplicate.data().documentRejections||{})}});tx.delete(pendingRef);}
      return {id:duplicate.id,status:'pending_documents',periodId:input.periodId,academicTerm:input.academicTerm};}throw fail('Ya existe una solicitud para esta convocatoria.',409);}
    tx.create(reference,{userId,applicantName:user.data().name||'',studentNumber:user.data().studentNumber||'',...input,status:'pending_documents',documentRejections:pendingRejections,createdAt:serverTimestamp()});
    if(pending.exists)tx.delete(pendingRef);
    return {id:reference.id,status:'pending_documents',periodId:input.periodId,academicTerm:input.academicTerm};
  });
}
export async function submitApplication(userId,applicationId,expected,period,validations,record){
  const reference=collection.doc(applicationId);const profileRef=db.collection('users').doc(userId);
  const documents=db.collection('documents').where('applicationId','==',applicationId);
  return db.runTransaction(async tx=>{
    const application=await tx.get(reference);const user=await tx.get(profileRef);const uploaded=await tx.get(documents);
    const ownApplications=await tx.get(collection.where('userId','==',userId));
    if(!application.exists||application.data().userId!==userId)throw fail('Solicitud no encontrada.',404);
    const a=application.data();
    const currentPeriod=await assertOpenInTransaction(tx,period.id,period.revision);
    if(record)assertCampus(currentPeriod,record.campus);
    if(ownApplications.docs.some(d=>d.id!==applicationId&&isOngoing(d.data())))throw fail('Ya tienes una solicitud o préstamo en curso.',409);
    if(a.status!=='pending_documents')throw fail('Esta solicitud ya fue enviada.',409);
    if(!user.exists||!user.data().active||user.data().scholarshipType!==a.scholarshipType)throw fail('La condición de beca de tu perfil debe coincidir con la solicitud.',409);
    if(a.periodId&&a.periodId!==period.id)throw fail('El período de la solicitud cambió.',409);
    const latest=latestDocuments(uploaded.docs.map(d=>({...d.data(),id:d.id})));
    const required=requiredDocumentTypes(a.scholarshipType);
    for(const type of required){const doc=latest.get(type);if(a.documentRejections?.[type]?.requiresReplacement||!doc||doc.id!==expected[type]||doc.periodId!==period.id||!['validated','manual_review'].includes(doc.validation?.status))throw fail('Los documentos cambiaron o no están validados para esta convocatoria. Actualiza la página y vuelve a intentarlo.',409);}
    for(const type of required){if(validations[type])tx.update(db.collection('documents').doc(expected[type]),{validation:validations[type]});}
    tx.update(reference,{status:'pending_review',periodId:period.id,academicTerm:period.academicTerm,submittedAt:serverTimestamp(),periodSnapshot:studentPeriodSnapshot(currentPeriod),...(record?{applicantName:record.fullName,studentNumber:record.studentNumber,academicCampus:canonicalCampus(record.campus)||null}:{}),documentRejections:Object.fromEntries(Object.entries(a.documentRejections||{}).map(([type,observation])=>[type,resolveRejection(observation)]))});
    tx.update(profileRef,{scholarshipLocked:true});
    return {id:applicationId,status:'pending_review'};
  });
}
export async function getApplications(role,userId){const query=role==='student'?collection.where('userId','==',userId):collection;const result=await query.get();return result.docs.map(document=>({id:document.id,...document.data()}));}
export function getApplication(id){return collection.doc(id).get();}
