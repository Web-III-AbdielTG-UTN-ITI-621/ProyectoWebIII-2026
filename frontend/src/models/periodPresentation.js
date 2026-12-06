export const fmtDate=v=>v?new Intl.DateTimeFormat('es-CR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${v}T00:00:00Z`)):'—';
export const dateRange=(a,b)=>`${fmtDate(a)} – ${fmtDate(b)}`;
export const termLabel=id=>id?`${id.split('-')[0]} cuatrimestre de ${id.split('-')[1]}`:'—';
export const isDraft=a=>['pending_documents','draft'].includes(a?.status);
export const isFinished=a=>['rejected','returned','completed','closed','cancelled'].includes(a?.status)&&!(a?.correctionTypes||[]).length&&!a?.pendingIncident&&!a?.incidentPending&&!a?.outstandingObligation;
export const isOngoing=a=>Boolean(a)&&!isDraft(a)&&!isFinished(a);
export const inCurrent=(a,p)=>!!p&&a?.periodId===p.id;
// A draft is actionable only during its own open intake. Submitted files remain accessible.
export const visibleApplication=(a,p)=>Boolean(a)&&(!isDraft(a)||(p?.status==='open'&&inCurrent(a,p)));
export const visibleApplications=(ordered,p)=>ordered.filter(a=>visibleApplication(a,p));
export const hasExpiredDraft=(ordered,p)=>Boolean(p)&&ordered.some(a=>isDraft(a)&&!inCurrent(a,p));
export function chooseApplication(ordered,p){return ordered.find(isOngoing)||ordered.find(a=>inCurrent(a,p)&&visibleApplication(a,p))||(p?.status!=='open'?ordered.find(a=>!isDraft(a)):null)||null;}
export function periodMessage(p){if(p?.status==='scheduled')return `Las solicitudes abrirán el ${p.windows?.applications?instantLabel(p.windows.applications.startAt):fmtDate(p.opensOn)}.`;return 'Podrás presentar una nueva solicitud cuando se habilite la próxima convocatoria.';}

export function daysInRange(start,end){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||'')||start>end)return [];
  const a=Date.parse(start),b=Date.parse(end),n=(b-a)/86400000+1;
  if(!Number.isInteger(n)||n<1||n>150)return [];
  return Array.from({length:n},(_,i)=>new Date(a+i*86400000).toISOString().slice(0,10));
}
export const validTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function scheduleDays(schedule){
  if(!schedule)return [];
  const existing=new Map((Array.isArray(schedule.days)?schedule.days:[]).map(d=>[d.date,d]));
  return daysInRange(schedule.startDate,schedule.endDate).map(date=>existing.get(date)||{date,enabled:true,openingTime:schedule.openingTime||'',closingTime:schedule.closingTime||''});
}
export function changeScheduleRange(schedule,key,value){
  const before=scheduleDays(schedule),next={...schedule,[key]:value};
  const existing=new Map(before.map(d=>[d.date,d]));
  // Retain existing days when adjusting the range; new days require explicit hours.
  return {startDate:next.startDate,endDate:next.endDate,days:daysInRange(next.startDate,next.endDate).map(date=>existing.get(date)||{date,enabled:true,openingTime:'',closingTime:''})};
}
export function scheduleError(schedule,label){
  const days=scheduleDays(schedule);
  if(!days.length)return `${label}: selecciona el rango de fechas.`;
  if(!days.some(d=>d.enabled))return `${label}: habilita al menos un día de atención.`;
  const bad=days.find(d=>d.enabled&&(!validTime(d.openingTime)||!validTime(d.closingTime)||d.openingTime>=d.closingTime));
  return bad?`${label}, ${fmtDate(bad.date)}: indica un horario válido.`:'';
}
export function weekdayLabel(date){return new Intl.DateTimeFormat('es-CR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
export function timeLabel(time){if(!validTime(time))return '—';const [h,m]=time.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'a. m.':'p. m.'}`;}
export const isLoanActive=a=>['delivered','loaned','active_loan','loan_active','overdue','return_pending','return_overdue'].includes(a?.status)&&!a.returnedAt&&!a.actualReturnDate&&!a.returnCompletedAt;
export const isPickupPending=a=>['approved','assigned','reserved','pending_delivery','ready_for_pickup','ready'].includes(a?.status);
export function loanSchedule(application,period,today){
  if(!application||isFinished(application))return null;
  const operational=application.operationalSchedule||application.periodSnapshot;
  const same=period&&(application.periodId||application.academicTerm)===period.id;
  const mode=isLoanActive(application)?'returns':isPickupPending(application)?'delivery':null;
  if(!mode)return null;
  const schedule=application[mode==='returns'?'returnSchedule':'deliverySchedule']||operational?.[mode]||(same&&period[mode]);
  if(!schedule)return null;
  const days=scheduleDays(schedule).filter(d=>d.enabled&&validTime(d.openingTime)&&validTime(d.closingTime));
  if(!days.length)return null;
  const raw=application.returnDueDate??application.dueDate;
  let explicit=typeof raw==='string'&&/^\d{4}-\d{2}-\d{2}/.test(raw)?raw.slice(0,10):null;
  const seconds=raw?.seconds??raw?._seconds;
  if(!explicit&&Number.isFinite(seconds)){
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(seconds*1000));
    const part=key=>parts.find(p=>p.type===key).value;explicit=`${part('year')}-${part('month')}-${part('day')}`;
  }
  const deadline=explicit||days[days.length-1].date;
  const end=mode==='returns'?deadline:days[days.length-1].date;
  const phase=today>end?'ended':today<days[0].date?'scheduled':'open';
  const todayHours=days.find(d=>d.date===today)||null;
  return {mode,schedule,days,phase,deadline,explicitDeadline:!!explicit,todayHours,academicTerm:application.academicTerm||operational?.academicTerm||period?.academicTerm};
}

export const phaseLabels={applications:'Recepción de solicitudes',review:'Revisión de solicitudes',delivery:'Entrega de equipos',returns:'Devolución de equipos'};
export const instantLabel=v=>v?`${fmtDate(v.slice(0,10))}, ${timeLabel(v.slice(11))}`:'—';
export const windowLabel=w=>w?`${instantLabel(w.startAt)} – ${instantLabel(w.endAt)}`:'Sin configurar';
// A gap is not an active event. Only the last configured, completed stage is announced.
export function lastCompletedPhase(p){
 if(!p?.enabled||p.phase!=='waiting')return null;
 const order=Object.keys(phaseLabels),next=order.indexOf(p.next);
 if(next<=0)return null;
 return order.slice(0,next).reverse().find(key=>p.windows?.[key])||null;
}
export function convocationStateLabel(p){
 if(!p)return '';
 if(p.phase==='closed'||!p.enabled)return 'Convocatoria finalizada';
 if(p.phase==='waiting')return lastCompletedPhase(p)?`${phaseLabels[lastCompletedPhase(p)]} finalizada`:'Programada';
 return 'En curso';
}
export const canCloseConvocation=p=>Boolean(p?.enabled&&p.phase!=='closed');
export function publicAnnouncement(p){
 if(!p)return {label:'Convocatoria',description:'Las próximas solicitudes se anunciarán en este sitio.'};
 if(p.enabled&&phaseLabels[p.phase])return {label:phaseLabels[p.phase],description:windowLabel(p.windows?.[p.phase]),phase:p.phase};
 if(p.enabled&&p.phase==='waiting'){
  const previous=lastCompletedPhase(p);
  if(previous)return {label:`${phaseLabels[previous]} finalizada`,description:''};
  return {label:'Próxima convocatoria',description:'La apertura de solicitudes se anunciará en este sitio.'};
 }
 return {label:'Convocatoria finalizada',description:'La próxima apertura de solicitudes se anunciará en este sitio.'};
}
export function staffEvent(assignments,periodId,role){
 const fields=role==='supervisor'?['supervisors']:role==='delivery'?['delivery','returns']:[];
 const relevant=assignments.filter(a=>a.periodId===periodId&&fields.includes(a.field));
 const active=relevant.find(a=>a.enabled&&a.phase===(a.field==='supervisors'?'review':a.field));
 if(active)return {assignment:active,active:true,title:phaseLabels[active.phase]};
 // A completed stage is informational: it never changes work permissions.
 const order=['applications','review','delivery','returns'];
 const finished=relevant.filter(a=>{
   if(!a.window||(!a.enabled&&!a.closedAt))return false;
   const index=order.indexOf(a.field==='supervisors'?'review':a.field);
   if(a.phase==='closed')return a.enabled||Date.parse(a.closedAt)>=Date.parse(a.window.startAt+'-06:00');
   if(a.phase==='waiting')return order.indexOf(a.next)>index;
   return order.indexOf(a.phase)>index;
 });
 const last=finished.sort((a,b)=>order.indexOf(b.field==='supervisors'?'review':b.field)-order.indexOf(a.field==='supervisors'?'review':a.field))[0];
 if(last){
  const final=last.phase==='closed'&&last.field==='returns';
  return {assignment:last,active:false,title:final?'Convocatoria finalizada':phaseLabels[last.field==='supervisors'?'review':last.field],final};
 }
 return null;
}
