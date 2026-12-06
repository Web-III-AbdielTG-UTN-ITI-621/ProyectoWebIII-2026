import {chooseApplication,isDraft,isFinished,periodMessage,termLabel,loanSchedule,isLoanActive,isPickupPending,fmtDate,windowLabel,hasExpiredDraft} from './periodPresentation.js';
export const requiredDocuments = [
  ['enrollment', 'Boleta de matrícula'],
  ['application', 'Formulario de solicitud de préstamo'],
  ['student_identification', 'Identificación del estudiante'],
  ['guarantor', 'Compromiso de la persona garante']
];
const fileCodes=new Set(['invalid_pdf','empty_pdf','password_pdf','unreadable_pdf','too_many_pages','file_too_large','wrong_document','template_pages','template_geometry','template_content','template_layout','template_fields','required_field','required_signature','template_blank','scholarship_selection','scholarship_status_missing','scholarship_selection_conflict','family_members_missing','guarantor_id_missing','template_unreadable_fields']);
const relevant=(type,item)=>item?.status==='rejected'&&(item.issues||[]).some(i=>['enrollment','application'].includes(type)||fileCodes.has(i.code));
const bad = new Set(['invalid', 'validation_failed', 'rejected', 'correction_required', 'requires_correction']);
const received = new Set(['pending_review', 'received', 'accepted', 'approved', 'valid']);
export function timestamp(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Date.parse(value) || 0;
  return (value?._seconds ?? value?.seconds ?? 0) * 1000 + (value?._nanoseconds ?? value?.nanoseconds ?? 0) / 1e6;
}
export function latestApplication(applications) {
  return [...applications].sort((a,b) => timestamp(b.createdAt)-timestamp(a.createdAt) || String(b.id).localeCompare(String(a.id)))[0];
}
export function documentProgress(application, documents) {
  const newest = new Map();
  for (const doc of documents.filter(d=>d.applicationId===application.id).sort((a,b)=>timestamp(a.createdAt)-timestamp(b.createdAt)||String(a.id).localeCompare(String(b.id)))) newest.set(doc.type,doc);
  const required=application.scholarshipType==='nonScholarship'?[...requiredDocuments,['socioeconomic_support','Respaldos socioeconómicos']]:requiredDocuments;
  const rows = required.map(([type,label])=> {
    const doc=newest.get(type);const status=doc?.status;
    const accepted=['validated','manual_review'].includes(doc?.validation?.status)&&(!['application','guarantor'].includes(type)||(doc.validation.version||0)>=2);
    const rejected=relevant(type,application.documentRejections?.[type]);
    return {type,label,state:rejected&&application.documentRejections[type].requiresReplacement?'incorrect':received.has(status)&&accepted?'received':bad.has(status)||(doc&&!accepted)||rejected?'incorrect':'missing'};
  });
  return {rows, total:rows.length, count:rows.filter(r=>r.state==='received').length};
}
const view = (title,description,action='Consultar solicitud',path='/app/presentar',tone='neutral')=>({title,description,action,path,tone});
export function summarize(applications, documents, period, today) {
  const ordered=[...applications].sort((a,b)=>timestamp(b.createdAt)-timestamp(a.createdAt)||String(b.id).localeCompare(String(a.id)));
  const app=chooseApplication(ordered,period);
  if(!app||isDraft(app)||isFinished(app)){
    if(period?.status!=='open')return view(period?.status==='scheduled'?'Próxima convocatoria':'Período de solicitudes cerrado',periodMessage(period),null,null);
    if(!app)return view(ordered.length?'Nueva convocatoria disponible':'Aún no tienes una solicitud',hasExpiredDraft(ordered,period)?'Tu solicitud anterior quedó sin enviar. Presenta los documentos del cuatrimestre vigente.':`Adjunta la documentación correspondiente al ${termLabel(period.academicTerm)}.`, 'Presentar solicitud','/app/presentar');
    if(isFinished(app))return view('Trámite finalizado','Podrás presentar otra solicitud en la próxima convocatoria.','Consultar solicitud','/app/presentar');
  }
  if(!app) return view('Aún no tienes una solicitud','Inicia tu trámite y adjunta la documentación requerida.','Presentar solicitud','/app/presentar');
  if(app.status==='pending_documents' || app.status==='draft') {
    const progress=documentProgress(app,documents);
    const incorrect=progress.rows.filter(d=>d.state==='incorrect');
    const missing=progress.rows.filter(d=>d.state==='missing');
    const info=incorrect.length ? view('Tienes documentos por corregir','Revisa los archivos señalados y adjunta una versión correcta.','Corregir documentos','/app/presentar','attention') : missing.length ? view('Completa tu solicitud',`Te ${missing.length===1?'falta':'faltan'} ${missing.length} de los ${progress.total} documentos requeridos. No se ha enviado a revisión.`, 'Continuar solicitud','/app/presentar','attention') : view('Documentación adjunta','Los documentos fueron recibidos. Aún no consta el envío formal de tu solicitud ni su aprobación.','Consultar documentación','/app/presentar');
    return {...info,progress};
  }
  if(app.correctionTypes?.length)return view('Necesitamos que corrijas tu documentación','Consulta los documentos habilitados para corrección.','Revisar documentos','/app/presentar','attention');
  const timing=today?loanSchedule(app,period,today):null;
  if(isLoanActive(app)){
    const late=app.status==='overdue'||app.status==='return_overdue'||(timing?.phase==='ended');
    const activeReturn=timing?.phase==='open';
    const info=late?view('Devolución pendiente fuera de plazo','Comunícate con el personal encargado para coordinar la devolución.','Solicitar asistencia','/app/support','danger'):activeReturn?view('Es momento de devolver tu equipo',timing.todayHours?'Presenta el equipo y los accesorios recibidos dentro del horario establecido.':'Consulta los días habilitados para recibir tu equipo.',null,null,'attention'):view('Tu préstamo está activo','Conserva el equipo y sus accesorios en buen estado.',null,null,'positive');
    return {...info,...(timing?{schedule:timing,dateLabel:timing.explicitDeadline?'Fecha límite de devolución':'Último día de recepción programado',date:fmtDate(timing.deadline)}:{})};
  }
  if(isPickupPending(app)&&app.status!=='approved')return {...view('Retiro del equipo','Consulta los horarios de entrega y las indicaciones de tu solicitud.',null,null,'positive'),...(timing?{schedule:timing}:{})};
  const states={
    pending_review:view('Recibimos tu solicitud',app.operationalSchedule?.phase==='review'?'Tu documentación está pendiente de revisión.':'Tu documentación fue recibida y está pendiente de revisión.'),
    in_review:view('Estamos revisando tu solicitud','No necesitas realizar ninguna acción por ahora.'),
    correction_required:view('Necesitamos que corrijas tu documentación','Consulta las observaciones y presenta los documentos solicitados.','Revisar documentos','/app/presentar','attention'),
    rejected:view('Tu solicitud no fue aprobada','Consulta los detalles de tu trámite.','Consultar solicitud','/app/presentar','danger'),
    approved:view('Tu solicitud fue aprobada','Estamos gestionando la asignación de un dispositivo.','Consultar solicitud','/app/presentar','positive')
  };
  const info=states[app.status] || view('Consulta tu solicitud','Puedes consultar los detalles de tu trámite.');
  return timing?{...info,schedule:timing}:info;
}
