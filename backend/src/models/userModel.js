import { db, serverTimestamp } from '../config/firebase.js';
import { isOngoing,isDraft } from '../validators/periodRules.js';

export function getUser(uid) { return db.collection('users').doc(uid).get(); }
export async function saveUser(uid,data){
  const reference=db.collection('users').doc(uid);
  await db.runTransaction(async transaction=>{
    const document=await transaction.get(reference),current=document.exists?document.data():null;
    const staff=current&&current.role!=='student';
    let locked=false;
    if(!staff&&document.exists){
      const applications=await transaction.get(db.collection('applications').where('userId','==',uid));
      locked=applications.docs.some(d=>isOngoing(d.data()));
      if(locked&&data.scholarshipType&&data.scholarshipType!==current.scholarshipType)throw Object.assign(new Error('No puedes cambiar tu condición de beca mientras tienes una solicitud o préstamo en curso.'),{status:409});
      // A new quarter must allow students whose previous loan is resolved to update their scholarship.
      // If they change a draft's scholarship, invalidate its academic documents and preserve prior PDFs as history.
      if(!locked&&data.scholarshipType&&data.scholarshipType!==current.scholarshipType){
        const config=await transaction.get(db.collection('applicationPeriods').doc('configuration'));
        const currentId=config.exists?config.data().currentId:'III-2026';
        const draft=applications.docs.find(d=>isDraft(d.data())&&d.data().periodId===currentId);
        if(draft){
          const old=draft.data().documentRejections||{};
          const rejection={status:'rejected',issues:[{code:'profile_scholarship_mismatch',message:'Tu condición de beca cambió. Adjunta nuevamente este documento.'}],requiresReplacement:true,attemptCount:1,updatedAt:Date.now()};
          transaction.update(draft.ref,{scholarshipType:data.scholarshipType,documentRejections:{...old,enrollment:rejection,application:rejection},updatedAt:serverTimestamp()});
        }
      }
    }
    const allowed={name:data.name,studentNumber:data.studentNumber};
    if(!staff&&data.scholarshipType)allowed.scholarshipType=data.scholarshipType;
    if(!staff)allowed.scholarshipLocked=locked;
    if(!document.exists)Object.assign(allowed,{role:'student',active:true,createdAt:serverTimestamp()});
    transaction.set(reference,allowed,{merge:true});
  });
  return (await reference.get()).data();
}
