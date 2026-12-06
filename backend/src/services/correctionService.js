import admin from 'firebase-admin';
import { db, serverTimestamp } from '../config/firebase.js';
import { DOCUMENT_TYPES } from '../validators/inputValidator.js';
import { canSupervise,initialConfiguration,fail } from '../validators/periodRules.js';
export async function changeCorrection(applicationId,type,enabled,uid,role){
  if(!DOCUMENT_TYPES.includes(type)||typeof enabled!=='boolean')throw fail('Corrección no válida.');
  const ref=db.collection('applications').doc(applicationId);
  return db.runTransaction(async tx=>{
    const a=await tx.get(ref),c=await tx.get(db.collection('applicationPeriods').doc('configuration')),actor=await tx.get(db.collection('users').doc(uid));
    if(!actor.exists||!actor.data().active||actor.data().role!==role||!['supervisor','administrator'].includes(role))throw fail('Acceso no autorizado.',403);
    if(!a.exists||role==='supervisor'&&!canSupervise(a.data(),c.exists?c.data():initialConfiguration(),uid))throw fail('Solicitud no encontrada.',404);
    if(a.data().status!=='pending_review')throw fail('La solicitud no se encuentra pendiente de revisión.',409);
    if(type==='socioeconomic_support'&&a.data().scholarshipType!=='nonScholarship')throw fail('Documento no aplicable.');
    tx.update(ref,{correctionTypes:enabled?admin.firestore.FieldValue.arrayUnion(type):admin.firestore.FieldValue.arrayRemove(type),updatedAt:serverTimestamp()});return {type,enabled};
  });
}
