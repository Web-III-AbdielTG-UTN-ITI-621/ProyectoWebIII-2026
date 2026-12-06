import { canonicalCampus, campusLabel } from './campusCatalog.js';
import { datesInRange, dateCR, validDate, localInstant } from './periodRules.js';

const activeStates = new Set(['delivered','loaned','active_loan','loan_active','overdue','return_pending','return_overdue']);
const validTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const hasActiveLoan = a => activeStates.has(a?.status) && !a.returnedAt && !a.actualReturnDate && !a.returnCompletedAt;
const termOf = a => a.periodId || a.academicTerm || a.periodSnapshot?.academicTerm;

// Only use the historical enrollment belonging to this very student and term.
export function legacyAcademicCampus(a, record) {
  if (!a.studentNumber || !record?.studentNumber || String(a.studentNumber).trim() !== String(record.studentNumber).trim()) return '';
  const term = a.academicTerm || termOf(a);
  const entry = record.term === term ? record : record.enrollmentHistory?.find(h => h.term === term);
  if (!entry || entry.enrollment?.term !== term) return '';
  // Do not inherit the current campus into a historical enrollment.
  return canonicalCampus(entry.campus);
}
export function returnLocation(a, legacyCampus = '') {
  const explicit = a.returnCampus || a.loanCampus || a.deliveryCampus;
  if (explicit) { const campus = canonicalCampus(explicit); return campus ? {campus, label:campusLabel(campus), source:'loan'} : null; }
  const campus = canonicalCampus(a.academicCampus || legacyCampus);
  return campus ? {campus, label:campusLabel(campus), source:'academic'} : null;
}
function eventStart(schedule,firstDay){
  const value=schedule.startAt;
  return typeof value==='string'&&validDate(value.slice(0,10))&&validTime(value.slice(11))&&value[10]==='T'?value:firstDay.date+'T'+firstDay.openingTime;
}
function beforeStart(value,today,now){
  return today<value.slice(0,10)||(today===value.slice(0,10)&&today===dateCR(now)&&now.getTime()<localInstant(value));
}
function day(value) {
  if (typeof value === 'string' && validDate(value.slice(0,10))) return value.slice(0,10);
  const seconds = value?.seconds ?? value?._seconds;
  if (Number.isFinite(seconds)) return dateCR(new Date(seconds * 1000));
  return null;
}
export function makeReturnNotice(a, config, {today=dateCR(), legacyCampus='', now=new Date()}={}) {
  if (!hasActiveLoan(a)) return null;
  const id=termOf(a);
  if (!id) return null;
  // A confirmed individual schedule wins; otherwise use the published schedule
  // of the loan's own term, never another term or the global current period.
  const schedule=a.returnSchedule || config.periods?.[id]?.returns || a.periodSnapshot?.returns;
  if (!schedule) return null;
  const dates=datesInRange(schedule.startDate,schedule.endDate);
  if (!dates.length) return null;
  const rows=Array.isArray(schedule.days)?schedule.days:dates.map(date=>({date,enabled:true,openingTime:schedule.openingTime,closingTime:schedule.closingTime}));
  const days=rows.filter(d=>dates.includes(d?.date)&&d.enabled===true&&validTime(d.openingTime)&&validTime(d.closingTime)&&d.openingTime<d.closingTime).sort((a,b)=>a.date.localeCompare(b.date));
  if (!days.length) return null;
  const individualDeadline=day(a.returnDueDate??a.dueDate);
  const lastDay=days.at(-1).date;
  const deadline=individualDeadline||lastDay;
  const expiredHour=!individualDeadline&&today===lastDay&&today===dateCR(now)&&now.getTime()>=localInstant(lastDay+'T'+days.at(-1).closingTime);
  const overdue=['overdue','return_overdue'].includes(a.status)||today>deadline||expiredHour;
  const startDateTime=eventStart(schedule,days[0]);
  const phase=overdue?'overdue':today>lastDay?'ended':beforeStart(startDateTime,today,now)?'scheduled':'open';
  const eligibleDays=days.filter(d=>!individualDeadline||d.date<=individualDeadline);
  const location=returnLocation(a,legacyCampus);
  return {kind:'returns',changed:!!a.periodSnapshot?.returns&&JSON.stringify(a.periodSnapshot.returns)!==JSON.stringify(schedule)&&!a.returnSchedule,applicationId:a.id,academicTerm:a.academicTerm||id,phase,location,deadline,individualDeadline:Boolean(individualDeadline),
    schedule:{startDate:schedule.startDate,endDate:schedule.endDate,days:eligibleDays},
    needsCoordination:!location||phase==='ended'||overdue||!eligibleDays.some(d=>d.date>=today)};
}

export const hasPendingPickup=a=>['assigned','reserved','pending_delivery','ready_for_pickup','ready'].includes(a?.status)||(a?.status==='approved'&&Boolean(a.assetCode||a.equipmentAssetCode||a.equipmentId||a.inventoryId||a.assignedEquipmentId));
export function makePickupNotice(a,config,{today=dateCR(),legacyCampus='',now=new Date()}={}){
 if(!hasPendingPickup(a)||a.deliveredAt||a.returnedAt)return null;
 const id=termOf(a);const schedule=a.deliverySchedule||config.periods?.[id]?.delivery||a.periodSnapshot?.delivery;if(!schedule)return null;
 const dates=datesInRange(schedule.startDate,schedule.endDate);const days=(schedule.days||dates.map(date=>({date,enabled:true,openingTime:schedule.openingTime,closingTime:schedule.closingTime}))).filter(d=>d.enabled&&dates.includes(d.date)&&validTime(d.openingTime)&&validTime(d.closingTime)&&d.openingTime<d.closingTime).sort((a,b)=>a.date.localeCompare(b.date));if(!days.length)return null;
 const end=days.at(-1),startDateTime=eventStart(schedule,days[0]);
 const phase=today>end.date||today===end.date&&today===dateCR(now)&&now.getTime()>=localInstant(end.date+'T'+end.closingTime)?'ended':beforeStart(startDateTime,today,now)?'scheduled':'open';
 const explicit=a.deliveryCampus||a.loanCampus;const campus=canonicalCampus(explicit||a.academicCampus||legacyCampus);const location=campus?{campus,label:campusLabel(campus),source:explicit?'loan':'academic'}:null;
 return {kind:'delivery',applicationId:a.id,academicTerm:a.academicTerm||id,phase,location,deadline:end.date,schedule:{startDate:schedule.startDate,endDate:schedule.endDate,days},changed:!!a.periodSnapshot?.delivery&&JSON.stringify(a.periodSnapshot.delivery)!==JSON.stringify(schedule)&&!a.deliverySchedule,needsCoordination:!location||phase==='ended'};
}
