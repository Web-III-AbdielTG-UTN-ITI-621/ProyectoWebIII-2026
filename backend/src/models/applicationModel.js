import { canonicalCampus } from '../validators/campusCatalog.js';
import {
  assertOpenInTransaction,
  getPeriodConfigurationInTransaction
} from './periodModel.js';
import {
  isOngoing,
  studentPeriodSnapshot,
  assertCampus,
  canSupervise
} from '../validators/periodRules.js';
import { db, serverTimestamp } from '../config/firebase.js';
import { pendingRejectionsRef, resolveRejection } from './documentRejectionModel.js';
import {
    createNotificationInTransaction,
    notifyRecipientsInTransaction
} from './notificationModel.js';

import {
    getStaffRecipients
} from '../services/notificationRecipients.js';const collection=db.collection('applications');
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
    const supervisors = await getStaffRecipients(
    tx,
    currentPeriod,
    record?.campus || a.academicCampus,
    'supervisors'
);
    for(const type of required){if(validations[type])tx.update(db.collection('documents').doc(expected[type]),{validation:validations[type]});}
    tx.update(reference,{status:'pending_review',periodId:period.id,academicTerm:period.academicTerm,submittedAt:serverTimestamp(),periodSnapshot:studentPeriodSnapshot(currentPeriod),...(record?{applicantName:record.fullName,studentNumber:record.studentNumber,academicCampus:canonicalCampus(record.campus)||null}:{}),documentRejections:Object.fromEntries(Object.entries(a.documentRejections||{}).map(([type,observation])=>[type,resolveRejection(observation)]))});
    tx.update(profileRef,{scholarshipLocked:true});
    createNotificationInTransaction(tx, {
        recipientId: userId,
        recipientRole: 'student',
        type: 'application_submitted',
        title: 'Solicitud presentada',
        message: 'Tu solicitud de préstamo fue enviada correctamente. Ahora se encuentra pendiente de revisión.',
        referenceId: applicationId,
        referenceType: 'application',
        route: '/app',
        eventKey: `application_submitted:${applicationId}`
    });


notifyRecipientsInTransaction(tx, supervisors, {
    type: 'application_pending_review',
    title: 'Nueva solicitud de préstamo',
    message: `${record?.fullName || user.data().name || 'Un estudiante'} presentó una solicitud pendiente de revisión.`,
    referenceId: applicationId,
    referenceType: 'application',
    route: `/app/review/${applicationId}`,
    eventKey: `application_pending_review:${applicationId}`
});

    return {id:applicationId,status:'pending_review'};
  });
}
export async function getApplications(role,userId){const query=role==='student'?collection.where('userId','==',userId):collection;const result=await query.get();return result.docs.map(document=>({id:document.id,...document.data()}));}
export function getApplication(id){return collection.doc(id).get();}
export async function reviewApplication(id, input, uid, role) {
  const { decision, reason, assetCode } = input;

  if (!['approved', 'rejected'].includes(decision)) {
    throw fail('La decisión no es válida.', 400);
  }

  if (decision === 'rejected' &&
      (typeof reason !== 'string' ||
       reason.trim().length < 10 ||
       reason.trim().length > 500)) {
    throw fail('Indica un motivo de rechazo de 10 a 500 caracteres.', 400);
  }

  if (decision === 'approved' &&
      (typeof assetCode !== 'string' ||
       !/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(assetCode))) {
    throw fail('Selecciona una computadora válida.', 400);
  }

  const reference = collection.doc(id);

  return db.runTransaction(async tx => {
    const snapshot = await tx.get(reference);
    const actor = await tx.get(db.collection('users').doc(uid));
    const config = await getPeriodConfigurationInTransaction(tx);

    if (!actor.exists || actor.data().active !== true ||
        actor.data().role !== role ||
        !['administrator', 'supervisor'].includes(role)) {
      throw fail('No tienes permiso.', 403);
    }

    if (!snapshot.exists) {
      throw fail('Solicitud no encontrada.', 404);
    }

    const application = snapshot.data();

    if (role === 'supervisor' &&
        !canSupervise(application, config, uid)) {
      throw fail('No tienes permiso para revisar esta solicitud.', 403);
    }

    if (application.status !== 'pending_review') {
      throw fail('La solicitud no está pendiente de revisión.', 409);
    }

    if (decision === 'rejected') {
      tx.update(reference, {
        status: 'rejected',
        rejectionReason: reason.trim(),
        reviewedBy: uid,
        reviewedAt: serverTimestamp(),
        correctionTypes: []
      });

      createNotificationInTransaction(tx, {
          recipientId: application.userId,
          recipientRole: 'student',
          type: 'application_rejected',
          title: 'Solicitud rechazada',
          message: `Tu solicitud de préstamo fue rechazada. Motivo: ${reason.trim()}`,
          referenceId: id,
          referenceType: 'application',
          route: '/app',
          eventKey: `application_rejected:${id}`
      });


      return { id, status: 'rejected' };
    }

    if (application.correctionTypes?.length) {
      throw fail('La solicitud tiene correcciones pendientes.', 409);
    }

    const documents = await tx.get(
      db.collection('documents').where('applicationId', '==', id)
    );

    const latest = latestDocuments(
      documents.docs.map(d => ({ ...d.data(), id: d.id }))
    );

    for (const type of requiredDocumentTypes(application.scholarshipType)) {
      const document = latest.get(type);

      if (!document ||
          document.periodId !== application.periodId ||
          application.documentRejections?.[type]?.requiresReplacement ||
          !['validated', 'manual_review'].includes(document.validation?.status)) {
        throw fail('Hay documentos pendientes o inválidos.', 409);
      }
    }

    const equipmentRef = db.collection('inventory').doc(assetCode);
    const equipmentSnapshot = await tx.get(equipmentRef);

    if (!equipmentSnapshot.exists) {
      throw fail('La computadora no existe.', 404);
    }

    const equipment = equipmentSnapshot.data();

    if (equipment.status !== 'available' ||
        equipment.enabledForLoan === false ||
        equipment.currentLoanId) {
      throw fail('La computadora ya no está disponible.', 409);
    }

    const campus = canonicalCampus(application.academicCampus);

    if (!campus || canonicalCampus(equipment.campus) !== campus) {
      throw fail('La computadora no pertenece a la sede del estudiante.', 409);
    }

    if (!['good', 'excellent', 'fair'].includes(equipment.condition) ||
        !equipment.accessories?.charger) {
      throw fail('La computadora no cumple las condiciones del préstamo.', 409);
    }
    const deliveryStaff = await getStaffRecipients(
    tx,
    config.periods[application.periodId],
    campus,
    'delivery'
);

    tx.update(reference, {
      status: 'approved',
      assetCode: equipment.assetCode,
      equipmentId: equipmentSnapshot.id,
      loanCampus: campus,
      deliveryCampus: campus,
      returnCampus: campus,
      reviewedBy: uid,
      reviewedAt: serverTimestamp(),
      assignedAt: serverTimestamp(),
      correctionTypes: [],
      rejectionReason: ''
    });

    tx.update(equipmentRef, {
      status: 'reserved',
      enabledForLoan: false,
      currentLoanId: id,
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });

    createNotificationInTransaction(tx, {
        recipientId: application.userId,
        recipientRole: 'student',
        type: 'application_approved',
        title: 'Solicitud aprobada',
        message: `Tu solicitud fue aprobada. Se te ha asignado la computadora ${equipment.assetCode}. Consulta las fechas y horarios de entrega.`,
        referenceId: id,
        referenceType: 'application',
        route: '/app',
        eventKey: `application_approved:${id}`
    });


    notifyRecipientsInTransaction(tx, deliveryStaff, {
        type: 'equipment_pending_delivery',
        title: 'Equipo pendiente de entrega',
        message: `La computadora ${equipment.assetCode} fue reservada para ${application.applicantName || 'un estudiante'}.`,
        referenceId: id,
        referenceType: 'application',
        route: '/app/deliveries',
        eventKey: `equipment_pending_delivery:${id}`
    });


    return {
      id,
      status: 'approved',
      assetCode: equipment.assetCode
    };
  });
}
