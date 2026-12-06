import { canonicalCampus, campusLabels } from './campusCatalog.js';
// Official UTN academic quarters (not the shorter teaching periods).
// 2026: existing academic calendar supplied in application-periods.json.
// 2027: UTN Calendario Institucional 2027 por procesos V.2, p. 1.
export const academicTerms = Object.freeze([
  ['I-2026','2026-01-19','2026-05-17'],['II-2026','2026-05-18','2026-09-13'],['III-2026','2026-09-14','2026-12-18'],
  ['I-2027','2027-01-18','2027-05-17'],['II-2027','2027-05-17','2027-09-13'],['III-2027','2027-09-13','2027-12-18']
].map(([id,startsOn,endsOn])=>Object.freeze({id,startsOn,endsOn,year:Number(id.slice(-4)),quarter:id.split('-')[0].length})));
export const timezone='America/Costa_Rica';
export function dateCR(now=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const get=type=>parts.find(p=>p.type===type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
// At a shared boundary, the newly starting term takes precedence.
export function currentAcademicTerm(now=new Date()){
  const today=typeof now==='string'?now.slice(0,10):dateCR(now);
  return academicTerms.filter(t=>today>=t.startsOn&&today<=t.endsOn).sort((a,b)=>b.startsOn.localeCompare(a.startsOn))[0]||null;
}
export function fail(message,status=400){return Object.assign(new Error(message),{status});}
export function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(`${v}T00:00:00Z`);return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;}
const validTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function datesInRange(start,end){
  if(!validDate(start)||!validDate(end)||start>end)return [];
  const n=(Date.parse(end)-Date.parse(start))/86400000+1;
  if(n>150)return [];
  return Array.from({length:n},(_,i)=>new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10));
}
export function validateScheduleHours(v,label){
  const dates=datesInRange(v.startDate,v.endDate);
  if(!dates.length)throw fail(`${label}: la fecha de finalización no puede ser anterior al inicio; completa ambas fechas.`);
  // Compatibility with schedules saved before daily hours were introduced.
  const rows=v.days===undefined?dates.map(date=>({date,enabled:true,openingTime:v.openingTime,closingTime:v.closingTime})):v.days;
  if(!Array.isArray(rows)||rows.length!==dates.length)throw fail(`${label}: configura el horario de cada día del rango.`);
  const seen=new Map();
  for(const row of rows){
    if(!row||!dates.includes(row.date)||seen.has(row.date)||typeof row.enabled!=='boolean')throw fail(`${label}: los días deben coincidir con el rango seleccionado, sin duplicados.`);
    if(row.enabled&&(!validTime(row.openingTime)||!validTime(row.closingTime)||row.openingTime>=row.closingTime))throw fail(`${label}, ${row.date.split('-').reverse().join('/')}: indica un horario válido; el cierre debe ser posterior a la apertura.`);
    seen.set(row.date,{date:row.date,enabled:row.enabled,openingTime:row.enabled?row.openingTime:'',closingTime:row.enabled?row.closingTime:''});
  }
  const days=dates.map(date=>seen.get(date));
  if(!days.some(d=>d.enabled))throw fail(`${label}: habilita al menos un día de atención.`);
  return {startDate:v.startDate,endDate:v.endDate,days};
}
export function initialConfiguration(){return {revision:0,currentId:'III-2026',periods:{'III-2026':{id:'III-2026',academicTerm:'III-2026',formTerm:'III cuatrimestre',opensOn:'2026-10-20',closesOn:'2026-12-13',enabled:true,delivery:null,returns:null,revision:0}}};}
// Costa Rica uses UTC-06:00 year-round. All boundaries are half-open [start,end).
export const phaseLabels={applications:'Recepción de solicitudes',review:'Revisión de solicitudes',delivery:'Entrega de equipos',returns:'Devolución de equipos'};
export const phaseKeys=Object.keys(phaseLabels);
export const localInstant=v=>Date.parse(`${v}:00-06:00`);
const validInstant=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)&&validDate(v.slice(0,10))&&validTime(v.slice(11));
const localClock=now=>typeof now==='string'?now.length===10?localInstant(now+'T12:00'):localInstant(now):now.getTime();
export function phaseWindows(p){
  if(!p)return {};
  const nextDay=d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10);
  const a=p.applications||{startAt:p.opensOn+'T00:00',endAt:nextDay(p.closesOn)+'T00:00'};
  const schedule=w=>{if(!w)return null;if(validInstant(w.startAt)&&validInstant(w.endAt))return {startAt:w.startAt,endAt:w.endAt};const days=(w.days||datesInRange(w.startDate,w.endDate).map(date=>({date,enabled:true,openingTime:w.openingTime,closingTime:w.closingTime}))).filter(d=>d.enabled&&validTime(d.openingTime)&&validTime(d.closingTime));if(!days.length)return null;return {startAt:days[0].date+'T'+days[0].openingTime,endAt:days.at(-1).date+'T'+days.at(-1).closingTime};};
  return {applications:a,review:p.review||null,delivery:schedule(p.delivery),returns:schedule(p.returns)};
}
export function phaseState(p,now=new Date()){
  const ms=localClock(now),windows=phaseWindows(p);
  if(!p?.enabled||p.closedAt)return {phase:'closed',next:null,windows,nextBoundary:null};
  const entries=phaseKeys.filter(k=>windows[k]).map(k=>[k,windows[k]]);
  const active=entries.find(([,w])=>ms>=localInstant(w.startAt)&&ms<localInstant(w.endAt));
  const future=entries.find(([,w])=>ms<localInstant(w.startAt));
  const nextBoundary=active?localInstant(active[1].endAt):future?localInstant(future[1].startAt):null;
  return {phase:active?.[0]||(future?'waiting':'closed'),next:future?.[0]||null,windows,nextBoundary};
}
export function periodStatus(p,now=new Date()){
  const state=phaseState(p,now);return state.phase==='applications'?'open':state.phase==='waiting'&&state.next==='applications'?'scheduled':'closed';
}
export const currentPeriod=config=>config.periods[config.currentId]||null;
export function publicPeriod(config,now=new Date()){
  const p=currentPeriod(config),state=phaseState(p,now),today=typeof now==='string'?now.slice(0,10):dateCR(now);
  return {period:p?{id:p.id,academicTerm:p.academicTerm,opensOn:p.opensOn,closesOn:p.closesOn,delivery:p.delivery||null,returns:p.returns||null,review:p.review||null,sites:p.sites||[],revision:p.revision,status:periodStatus(p,now),phase:state.phase,next:state.next,windows:state.windows,enabled:p.enabled}:null,today,configurationRevision:config.revision??0,nextBoundary:state.nextBoundary,serverNow:localClock(now)};
}
export const staffFields={supervisors:'supervisor',delivery:'delivery',returns:'delivery',technicians:'technician'};
export function validateStaff(input){
  if(!Array.isArray(input?.sites)||!input.sites.length||input.sites.length>5)throw fail('Selecciona al menos una sede participante.');
  const sites=input.sites.map(canonicalCampus);
  if(sites.some(s=>!s)||new Set(sites).size!==sites.length)throw fail('Las sedes deben ser válidas y no repetirse.');
  const staff={};const assignedCampus=new Map();
  for(const site of sites){const raw=input.staff?.[site];staff[site]={};for(const [field,role] of Object.entries(staffFields)){
    const ids=raw?.[field];if(!Array.isArray(ids)||ids.length>100||ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id))||new Set(ids).size!==ids.length)throw fail(`${campusLabels[site]}: revisa el personal de ${field}.`);
    if(field==='supervisors'&&!ids.length)throw fail(`${campusLabels[site]}: asigna personal de supervisión.`);
    if(field==='delivery'&&!ids.length)throw fail(`${campusLabels[site]}: asigna personal de entrega y devolución.`);
    for(const id of ids){
      const previous=assignedCampus.get(id);
      if(previous&&previous!==site)throw fail(`Una persona no puede estar asignada a ${campusLabels[previous]} y ${campusLabels[site]} en la misma convocatoria. Quita una de las asignaciones.`);
      assignedCampus.set(id,site);
    }
    staff[site][field]=ids;
  }
  // A person selected for equipment handling is responsible for both stages.
  const {delivery,returns}=staff[site];
  if(delivery.length!==returns.length||delivery.some(uid=>!returns.includes(uid)))throw fail(`${campusLabels[site]}: el personal de entrega y devolución debe ser el mismo.`);
  staff[site].returns=[...delivery];
  }return {sites,staff};
}
export function validatePeriod(input,now=new Date()){
  const term=currentAcademicTerm(now);
  if(!term)throw fail('No hay un cuatrimestre académico vigente registrado.');
  if(input?.academicTerm!==term.id)throw fail('Solo puedes configurar el cuatrimestre académico vigente.',409);
  const within=d=>validDate(d)&&d>=term.startsOn&&d<=term.endsOn;
  const interval=(v,label)=>{if(!validInstant(v?.startAt)||!validInstant(v?.endAt)||!within(v.startAt.slice(0,10))||!within(v.endAt.slice(0,10)))throw fail(`${label}: indica fechas y horas dentro del cuatrimestre.`);if(v.startAt>=v.endAt)throw fail(`${label}: el cierre debe ser posterior a la apertura.`);return {startAt:v.startAt,endAt:v.endAt};};
  const applications=interval(input.applications,'Solicitudes'),review=interval(input.review,'Revisión');
  const window=(v,label)=>{
    const event=interval(v,`${label} · evento`);
    const startDate=event.startAt.slice(0,10),last=event.endAt.slice(0,10);
    const endDate=event.endAt.endsWith('T00:00')?new Date(Date.parse(last)-86400000).toISOString().slice(0,10):last;
    if(v.startDate!==startDate||v.endDate!==endDate)throw fail(`${label}: los días de atención deben corresponder al intervalo del evento.`);
    const schedule=validateScheduleHours(v,label);
    for(const d of schedule.days.filter(d=>d.enabled))if(d.date+'T'+d.openingTime<event.startAt||d.date+'T'+d.closingTime>event.endAt)throw fail(`${label}, ${d.date.split('-').reverse().join('/')}: el horario de atención debe quedar dentro del evento.`);
    return {...schedule,...event};
  };
  const delivery=window(input.delivery,'Entrega de equipos'),returns=window(input.returns,'Devolución de equipos');
  const windows=phaseWindows({applications,review,delivery,returns});
  for(let i=1;i<phaseKeys.length;i++)if(windows[phaseKeys[i-1]].endAt>windows[phaseKeys[i]].startAt)throw fail(`${phaseLabels[phaseKeys[i]]}: debe comenzar al finalizar ${phaseLabels[phaseKeys[i-1]].toLowerCase()} o después. Las etapas no pueden traslaparse.`);
  if(typeof input.enabled!=='boolean')throw fail('Indica si deseas publicar la convocatoria.');
  if(input.enabled&&localInstant(windows.returns.endAt)<=localClock(now))throw fail('No se puede publicar una convocatoria completamente vencida.');
  return {id:term.id,academicTerm:term.id,formTerm:`${term.id.split('-')[0]} cuatrimestre`,opensOn:applications.startAt.slice(0,10),closesOn:applications.endAt.slice(0,10),applications,review,delivery,returns,enabled:input.enabled,...validateStaff(input)};
}
export function nextConfiguration(config,input,now=new Date()){
  if(input?.revision!==config.revision)throw fail('La convocatoria cambió. Actualiza la página antes de guardar.',409);
  const old=currentPeriod(config);let next;
  if(input.action==='close'){
    if(!old)throw fail('No hay una convocatoria configurada.',409);
    next={...old,enabled:false,closedAt:new Date(localClock(now)).toISOString()};
  }else if(input.action==='enable'){
    if(!old)throw fail('Configura la convocatoria antes de habilitarla.',409);
    const windows=phaseWindows(old);
    next=validatePeriod({...old,delivery:{...old.delivery,...windows.delivery},returns:{...old.returns,...windows.returns},enabled:true},now);
  }else if(input.action==='save'){
    next=validatePeriod(input,now);
    if(old&&old.id!==next.id&&phaseState(old,now).phase!=='closed')throw fail('Cierra la convocatoria actual antes de cambiar de cuatrimestre.',409);
  }else throw fail('Operación no válida.');
  const revision=config.revision+1;
  const periods={...config.periods};if(old&&old.id!==next.id)periods[old.id]={...old,enabled:false};
  const previous=periods[next.id];
  const legacySnapshot=previous?.legacySnapshot||(previous&&!previous.applications?{id:previous.id,academicTerm:previous.academicTerm,opensOn:previous.opensOn,closesOn:previous.closesOn,delivery:previous.delivery||null,returns:previous.returns||null}:null);
  periods[next.id]={...next,revision,...(legacySnapshot?{legacySnapshot}:{})};
  return {revision,currentId:next.id,periods};
}
// Staff identities stay out of student snapshots and public responses.
export function studentPeriodSnapshot(p){const {staff,legacySnapshot,...rest}=p;return rest;}
export function staffSites(p,uid,field){return (p?.sites||[]).filter(site=>p.staff?.[site]?.[field]?.includes(uid));}
// Operational authorization is based on the record's own period, site and
// current active role (checked by route middleware), never the public calendar.
export const applicationPeriodId=a=>a?.periodId||a?.academicTerm||a?.periodSnapshot?.id||a?.periodSnapshot?.academicTerm||null;
export function canWorkAt(a,config,uid,field,campus){
  if(!a||!uid||!Object.hasOwn(staffFields,field))return false;
  const p=config?.periods?.[applicationPeriodId(a)];
  const site=canonicalCampus(campus);
  return Boolean(site&&p&&staffSites(p,uid,field).includes(site));
}
export function canSupervise(a,config,uid){return Boolean(a&&!isDraft(a)&&canWorkAt(a,config,uid,'supervisors',a.academicCampus));}
export function assertCampus(p,campus){if(p.sites?.length&&!p.sites.includes(canonicalCampus(campus)))throw fail('Tu sede académica no participa en esta convocatoria.',409);}
// Only terminal, fully resolved applications release eligibility for another quarter.
export const isDraft=a=>['pending_documents','draft'].includes(a?.status);
export const isFinished=a=>['rejected','returned','completed','closed','cancelled'].includes(a?.status)&&!(a?.correctionTypes||[]).length&&!a?.pendingIncident&&!a?.incidentPending&&!a?.outstandingObligation;
export const isOngoing=a=>!isDraft(a)&&!isFinished(a);
export function assertOpenPeriod(config,periodId,revision,today=new Date()){
  const p=currentPeriod(config);
  if(!p||p.id!==periodId||p.academicTerm!==currentAcademicTerm(today)?.id||periodStatus(p,today)!=='open')throw Object.assign(fail('El período de solicitudes no está abierto. Espera la próxima convocatoria.',409),{issues:[{field:'period',code:'period_closed',message:'El período de solicitudes no está abierto. Espera la próxima convocatoria.'}]});
  if(revision!==undefined&&revision!==p.revision)throw fail('Las fechas de la convocatoria cambiaron. Actualiza la página e inténtalo nuevamente.',409);
  return p;
}

export function operationalSchedule(application,config){
  const id=application?.periodId||application?.academicTerm;
  const original=application?.periodSnapshot;
  const stored=config.periods[id];
  const live=stored;
  if(!id)return null;
  const delivery=application?.deliverySchedule||live?.delivery||original?.delivery||null;
  const returns=application?.returnSchedule||live?.returns||original?.returns||null;
  return {academicTerm:original?.academicTerm||stored?.academicTerm||application.academicTerm||id,delivery,returns,review:live?.review||null,phase:phaseState(stored).phase,revision:stored?.revision??0};
}
