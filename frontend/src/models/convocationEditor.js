import {scheduleDays,daysInRange,validTime,fmtDate,phaseLabels} from './periodPresentation.js';
import {campusLabels} from './campusCatalog.js';
import {assignmentConflict,normalizeStaff,combinedDelivery} from './staffAssignment.js';
export const blankStaff=()=>({supervisors:[],delivery:[],returns:[],technicians:[]});
export function eventDates(w){
  const startDate=w.startAt?.slice(0,10)||'',last=w.endAt?.slice(0,10)||'';
  const endDate=last&&w.endAt.endsWith('T00:00')&&Number.isFinite(Date.parse(last))?new Date(Date.parse(last)-86400000).toISOString().slice(0,10):last;
  return {startDate,endDate};
}
export function changeEvent(value,key,nextValue){
  const next={...value,[key]:nextValue}, dates=eventDates(next);
  const old=new Map((value.days||[]).map(d=>[d.date,d]));
  // Keep rows during an incomplete edit, but never submit rows outside the final event.
  const range=next.startAt<next.endAt?daysInRange(dates.startDate,dates.endDate):[];
  return {...next,...dates,days:range.length?range.map(date=>old.get(date)||{date,enabled:true,openingTime:'',closingTime:''}):value.days||[]};
}
export function editableSchedule(w){
  if(!w)return {startAt:'',endAt:'',startDate:'',endDate:'',days:[]};
  const all=scheduleDays(w),active=all.filter(d=>d.enabled&&validTime(d.openingTime)&&validTime(d.closingTime)&&d.openingTime<d.closingTime);
  const startAt=w.startAt||(active.length?active[0].date+'T'+active[0].openingTime:w.startDate?w.startDate+'T00:00':'');
  const endAt=w.endAt||(active.length?active.at(-1).date+'T'+active.at(-1).closingTime:w.endDate?w.endDate+'T23:59':'');
  return changeEvent({...w,startAt,endAt,days:all},'startAt',startAt);
}
export function formFor(p,term){return {academicTerm:term,applications:p?.applications||{startAt:p?.opensOn?p.opensOn+'T00:00':'',endAt:p?.closesOn?p.closesOn+'T23:59':''},review:p?.review||{startAt:'',endAt:''},delivery:editableSchedule(p?.delivery),returns:editableSchedule(p?.returns),sites:p?.sites||[],staff:normalizeStaff(p?.staff||{}),enabled:p?.enabled??false};}
export function staffErrors(f,users){
  const errors=[];
  if(!f.sites.length)errors.push('Selecciona al menos una sede participante.');
  const conflict=assignmentConflict(f);if(conflict)errors.push(`Una persona está asignada a ${campusLabels[conflict.site]} y ${campusLabels[conflict.other]}. Quita una asignación.`);
  const fields={supervisors:['supervisor','supervisión'],delivery:['delivery','entrega y devolución'],technicians:['technician','atención técnica']};
  for(const site of f.sites)for(const [key,[role,label]] of Object.entries(fields)){
    const staff=f.staff[site];
    const ids=key==='delivery'?combinedDelivery(staff):staff?.[key]||[];
    if(key!=='technicians'&&!ids.length)errors.push(`${campusLabels[site]}: asigna personal de ${label}.`);
    if(key==='delivery'&&((staff?.delivery||[]).length!==ids.length||(staff?.returns||[]).length!==ids.length))errors.push(`${campusLabels[site]}: selecciona el mismo personal para entrega y devolución.`);
    if(ids.some(id=>!users.some(u=>u.uid===id&&u.role===role)))errors.push(`${campusLabels[site]}: retira las cuentas no disponibles de ${label}.`);
  }return errors;
}
const instantValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)&&validTime(v.slice(11))&&Number.isFinite(Date.parse(v+'-06:00'));
export function calendarErrors(f,t,serverNow){
  const errors={applications:[],review:[],delivery:[],returns:[]};const keys=Object.keys(errors);
  for(const [i,key] of keys.entries()){
    const w=f[key],label=phaseLabels[key],e=errors[key];
    if(!instantValid(w.startAt)||!instantValid(w.endAt)){e.push(`${label}: completa la fecha y hora de inicio y finalización.`);continue;}
    if(!t||[w.startAt,w.endAt].some(v=>v.slice(0,10)<t.startsOn||v.slice(0,10)>t.endsOn))e.push(`${label}: las fechas deben estar dentro del cuatrimestre vigente.`);
    if(w.startAt>=w.endAt){e.push(`${label}: la finalización debe ser posterior al inicio.`);continue;}
    if(i>0&&instantValid(f[keys[i-1]].endAt)&&w.startAt<f[keys[i-1]].endAt)e.push(`${label}: debe comenzar cuando termine ${phaseLabels[keys[i-1]].toLowerCase()} o después.`);
    if(['delivery','returns'].includes(key)){
      const days=scheduleDays(w);if(!days.length||!days.some(d=>d.enabled))e.push(`${label}: habilita al menos un día de atención.`);
      for(const d of days.filter(d=>d.enabled)){
        if(!validTime(d.openingTime)||!validTime(d.closingTime))e.push(`${fmtDate(d.date)}: completa ambas horas de atención.`);
        else if(d.openingTime>=d.closingTime)e.push(`${fmtDate(d.date)}: la hora de cierre debe ser posterior a la apertura.`);
        else if(d.date+'T'+d.openingTime<w.startAt||d.date+'T'+d.closingTime>w.endAt)e.push(`${fmtDate(d.date)}: el horario de atención debe quedar dentro del evento.`);
      }
    }
  }
  if(f.enabled&&Number.isFinite(serverNow)&&instantValid(f.returns.endAt)&&Date.parse(f.returns.endAt+'-06:00')<=serverNow)errors.returns.push('No puedes publicar una convocatoria completamente vencida.');
  return errors;
}

// Only a forward navigation attempt can reveal validation errors.
export function blockedStep(requested,form,staffIssues,dateIssues){
  if(requested>0&&!form.sites.length)return 0;
  if(requested>1&&staffIssues.length)return 1;
  if(requested>2&&dateIssues.length)return 2;
  return null;
}
