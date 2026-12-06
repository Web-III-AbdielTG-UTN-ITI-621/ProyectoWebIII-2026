import { supervisorCanAccess } from '../models/periodModel.js';
import { assertOpenInTransaction } from '../models/periodModel.js';
import { randomUUID } from 'node:crypto';
import admin from 'firebase-admin';
import { db, serverTimestamp } from '../config/firebase.js';
import { uploadFile, readFileStream, deleteFile } from '../config/r2.js';
import { getDocuments, getDocument } from '../models/documentModel.js';
import { getApplication } from '../models/applicationModel.js';
import { DOCUMENT_TYPES, SCHOLARSHIP_TYPES } from '../validators/inputValidator.js';
import { academicContext, periodContext } from './academicContext.js';
import { rememberSafely, resolveRejection } from '../models/documentRejectionModel.js';
import { issue, validationError } from '../validators/academicDocumentRules.js';
import { inspectDocument, validateInspectedDocument, requiresAcademicValidation } from './pdfValidationService.js';

const fail=(message,status)=>Object.assign(new Error(message),{status});
const canView=async(application,userId,role)=>application.userId===userId||role==='administrator'||(role==='supervisor'&&await supervisorCanAccess(application,userId));
export async function storeDocument(user,file,body={},profile={}){
  const userId=user.uid;
  if(!DOCUMENT_TYPES.includes(body.type))throw fail('Tipo de documento no válido.',400);
  const applicationId=typeof body.applicationId==='string'?body.applicationId.trim():'';
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(applicationId))throw fail('Selecciona una solicitud antes de adjuntar documentos.',400);
  const snapshot=await getApplication(applicationId);
  if(!snapshot.exists||snapshot.data().userId!==userId)throw fail('Solicitud no encontrada.',404);
  const application=snapshot.data();
  const isDraft=application.status==='pending_documents';
  const canCorrect=application.status==='pending_review'&&(application.correctionTypes||[]).includes(body.type);
  if(!isDraft&&!canCorrect)throw fail('La modificación requiere autorización del supervisor.',409);
  let context,validation;
  try{
    const inspected=await inspectDocument(file,body.type,application.scholarshipType);
    if(body.type==='socioeconomic_support'&&application.scholarshipType!=='nonScholarship')throw fail('Este documento corresponde a estudiantes sin beca.',400);
    if(requiresAcademicValidation(body.type)){
      if(!SCHOLARSHIP_TYPES.includes(profile.scholarshipType))throw fail('Selecciona tu condición de beca en el perfil.',400);
      if(application.scholarshipType!==profile.scholarshipType)throw validationError([issue('scholarship','profile_scholarship_mismatch','La condición de beca de tu perfil no coincide con la de esta solicitud. Revisa tu perfil.')],409);
      context=await academicContext(user,application.scholarshipType,application.periodId,canCorrect,application.periodSnapshot);
    }else{
      // Complementary documents only require an eligible period, not an academic record.
      context=await periodContext(application.periodId,canCorrect,undefined,application.periodSnapshot);
    }
    validation=validateInspectedDocument(inspected,context);
  }catch(error){
    if(!error.issues?.some(i=>i.code==='period_closed'))await rememberSafely(userId,applicationId,body.type,error);
    throw error;
  }
  const key=`private/students/${userId}/${applicationId}/${body.type}/${randomUUID()}.pdf`;
  await uploadFile(key,file.buffer,'application/pdf');
  const info={userId,type:body.type,key,applicationId,fileName:String(file.originalname||'documento.pdf').replace(/\.pdf$/i,'').slice(0,146)+'.pdf',status:'pending_review',validation,periodId:context.period.id};
  const applicationRef=db.collection('applications').doc(applicationId);
  const documentRef=db.collection('documents').doc();
  try { await db.runTransaction(async tx=>{
    const current=await tx.get(applicationRef);
    if(!current.exists||current.data().userId!==userId||current.data().scholarshipType!==application.scholarshipType||current.data().periodId&&current.data().periodId!==context.period.id)throw fail('La solicitud cambió. Actualiza la página.',409);
    const a=current.data();
    if(isDraft)await assertOpenInTransaction(tx,context.period.id,context.period.revision);
    if(isDraft?a.status!=='pending_documents':a.status!=='pending_review'||!(a.correctionTypes||[]).includes(body.type))throw fail('La autorización para modificar este documento ya no está disponible.',409);
    tx.create(documentRef,{...info,createdAt:serverTimestamp()});
    const update={periodId:context.period.id,academicTerm:context.period.academicTerm,updatedAt:serverTimestamp()};
    const rejections={...(a.documentRejections||{})};
    if(rejections[body.type])rejections[body.type]=resolveRejection(rejections[body.type]);
    update.documentRejections=rejections;
    if(canCorrect)update.correctionTypes=admin.firestore.FieldValue.arrayRemove(body.type);
    tx.update(applicationRef,update);
  }); } catch(error) {
    // A concurrent closure must not leave a rejected upload attached. If a commit
    // was actually acknowledged by Firestore, never delete its R2 object.
    try { if(!(await documentRef.get()).exists) await deleteFile(key); } catch { console.error('ApoyoTec: no se pudo limpiar un archivo de una transacción fallida.'); }
    throw error;
  }
  return {id:documentRef.id,status:info.status,validation};
}
export async function listDocuments(applicationId,userId,role){
  if(typeof applicationId!=='string'||!applicationId.trim())throw fail('Selecciona una solicitud.',400);
  const application=await getApplication(applicationId);
  if(!application.exists||!(await canView(application.data(),userId,role)))throw fail('Solicitud no encontrada.',404);
  const documents=await getDocuments(applicationId);
  return documents.map(({id,type,fileName,status,createdAt,validation,periodId})=>({id,type,fileName,status,createdAt:createdAt?.toMillis?.()??null,validation:validation||null,periodId:periodId||null}));
}
export async function openDocument(documentId,userId,role){
  const document=await getDocument(documentId);
  if(!document.exists)throw fail('Documento no encontrado.',404);
  const record=document.data();const application=await getApplication(record.applicationId);
  if(!application.exists||!(await canView(application.data(),userId,role)))throw fail('Documento no encontrado.',404);
  return {stream:await readFileStream(record.key),fileName:record.fileName||'documento.pdf'};
}
