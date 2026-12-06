export const norm = v => String(v ?? '').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/\s+/g,' ').trim();
export const identity = v => String(v ?? '').trim().replace(/[\s-]/g,'');
export const emailKey = v => String(v ?? '').trim().toLowerCase();
const compact = v => norm(v).replace(/[^A-Z0-9]/g,'');
const words = v => norm(v).split(' ').filter(Boolean).sort().join(' ');
export const sameName = (a,b) => Boolean(norm(a)) && words(a) === words(b);
const romans = ['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII'];
const ordinals = ['','PRIMER','SEGUNDO','TERCER','CUARTO','QUINTO','SEXTO','SEPTIMO','OCTAVO','NOVENO','DECIMO','UNDECIMO','DUODECIMO','DECIMOTERCERO'];
export function levelNumber(value) {
  const s=norm(value).replace(/\b(NIVEL|CUATRIMESTRE|CURRICULAR)\b/g,'').trim();
  if (/^\d{1,2}$/.test(s)) return Number(s);
  const i=romans.indexOf(s); if(i>0)return i;
  return ordinals.indexOf(s)>0?ordinals.indexOf(s):null;
}
export function isoDate(value) {
  const m=String(value??'').trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const s=m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:String(value??'').trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
  const t=new Date(`${s}T00:00:00Z`);return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===s?s:null;
}
export function todayCR(date = new Date()) { return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).format(date); }
export function issue(field,code,message){return {field,code,message};}
export function validationError(issues,status=422){return Object.assign(new Error(issues.map(x=>x.message).join('\n')),{status,issues});}
export function validateApplicationFields(values,record,period,today) {
  const issues=[];
  const add=(field,code,message)=>issues.push(issue(field,code,message));
  const date=isoDate(values.request_date);
  if(!date) add('request_date','invalid_date','Fecha de solicitud: ingresa una fecha válida.');
  else if(date<period.opensOn||date>period.closesOn) add('request_date','date_outside_period','Fecha de solicitud: está fuera del período de solicitudes.');
  else if(date>today) add('request_date','future_date','Fecha de solicitud: no puede ser posterior a la fecha actual.');
  if(compact(values.degree_program)!==compact(record.programCode))add('degree_program','program_mismatch','Carrera: no coincide con el registro académico.');
  const level=norm(values.academic_level);
  const degree=level.match(/\b(DIPLOMADO|BACHILLERATO|LICENCIATURA)\b/)?.[1];
  const remaining=level.replace(/\b(DIPLOMADO|BACHILLERATO|LICENCIATURA)\b/g,'').replace(/[(),;:/-]/g,' ').trim();
  if(degree&&degree!==norm(record.academicDegree))add('academic_level','degree_mismatch','Nivel que cursa: el grado académico no coincide con el registrado.');
  if((remaining||!degree)&&levelNumber(remaining)!==record.academicLevel)add('academic_level','level_mismatch','Nivel que cursa: no coincide con el nivel curricular registrado.');
  const term=norm(values.academic_term);
  const termMatch=term.match(/^(I{1,3}|[123]|PRIMER|SEGUNDO|TERCER)(?:\s+CUATRIMESTRE)?(?:\s*[-/]?\s*(\d{4}))?$/);
  const expected=period.academicTerm.split('-');
  if(!termMatch||levelNumber(termMatch[1])!==levelNumber(expected[0])||(termMatch[2]&&termMatch[2]!==expected[1]))add('academic_term','term_mismatch','Cuatrimestre: no corresponde al período académico de la convocatoria.');
  if(!identity(values.student_id)||identity(values.student_id)!==identity(record.identification))add('student_id','identity_mismatch','Número de identificación: no coincide con el registro académico.');
  if(!sameName(values.student_full_name,record.fullName))add('student_full_name','name_mismatch','Nombre completo: no coincide con el registro académico.');
  if(emailKey(values.institutional_email)!==emailKey(record.email))add('institutional_email','email_mismatch','Correo institucional: no corresponde a tu cuenta y registro académico.');
  return issues;
}
const money = v => /^-?\d{1,3}(?:\.\d{3})*,\d{2}$|^-?\d+,\d{2}$/.test(String(v).trim()) ? Number(String(v).trim().replace(/\./g,'').replace(',','.')) : NaN;
const number = v => Number(String(v).replace(',','.'));
const fmtDate = v => v?.slice(0,10).split('-').reverse().join('/');
const same = (a,b) => norm(a)===norm(b);
// Recognition uses document labels, not any student's identity or scholarship.
export function isEnrollmentDocument(pages) {
  const rows = pages.flatMap(page => page.rows.map(row => norm(row.map(part => part.text).join(' '))));
  const text = rows.join(' ');
  return /\bBOLETA OFICIAL DE MATRICULA\b/.test(text)
    && /\bCARNET\b.*\bNOMBRE Y APELLIDOS\b.*\bCARRERA\b.*\bPLAN\b.*\bPERIODO\b/.test(text)
    && /\bCODIGO\b.*\bMATERIA\b.*\bUSUARIO\b.*\bFECHA\b.*\bCOSTO\b/.test(text)
    && /\bCOLEGIATURA\b/.test(text) && /\bTOTAL A PAGAR\b/.test(text);
}
// AVATAR uses columns at stable positions in the provided Letter-size receipt.
// Each row is a list of text fragments with normalized x coordinates in PDF points.
export function validateEnrollmentRows(rows,record,period) {
  const issues=[], manual=[];
  const add=(field,code,message)=>issues.push(issue(field,code,message));
  const uncertain=message=>manual.push(message);
  const text=r=>r.map(x=>x.text).join(' ').replace(/\s+/g,' ').trim();
  const col=(r,a,b)=>r.filter(x=>x.x>=a&&x.x<b).map(x=>x.text).join(' ').trim();
  const all=rows.map(text);
  const header=all.findIndex(s=>/CARNET.*NOMBRE Y APELLIDOS.*CARRERA.*PLAN.*PERIODO/.test(norm(s)));
  const ref=all.find(s=>/BOLETA OFICIAL DE MATR[IÍ]CULA/i.test(s));
  if(header<0||!ref){return {issues:[issue('enrollment','wrong_document','Adjunta la boleta oficial de matrícula de AVATAR.')],manual};}
  const r=rows[header+1]||[];const e=record.enrollment;
  const check=(ok,field,label)=>{if(!ok)add(field,'enrollment_mismatch',`Boleta de matrícula: ${label} no coincide con el registro académico.`);};
  check(ref.match(/No\.?\s*(\d+)/i)?.[1]===String(e.reference),'reference','el número de boleta');
  check(all.some(s=>same(s,record.campus)),'campus','la sede');
  check(identity(col(r,0,75))===identity(record.studentNumber),'studentNumber','el carné');
  check(sameName(col(r,75,280),record.fullName),'fullName','el nombre');
  check(same(col(r,280,480),record.program),'program','la carrera');
  check(same(col(r,480,515),record.plan),'plan','el plan de estudios');
  check(same(col(r,515,620),period.academicTerm),'term','el período académico vigente');
  const tableHeader=all.findIndex(s=>/CODIGO.*GR\..*MATERIA.*TIPO GRUPO.*USUARIO.*FECHA/.test(norm(s)));
  const totalsIndex=all.findIndex(s=>/NOME[N]?CLATURA/i.test(s));
  if(tableHeader<0||totalsIndex<=tableHeader){return {issues,manual:['No se pudo identificar la tabla completa de matrícula. Requiere revisión del supervisor.']};}
  const bodyRows=rows.slice(tableHeader+1,totalsIndex);
  const courseRows=bodyRows.filter(x=>Boolean(col(x,0,75)));
  const expected=e.courseDetails||[];
  check(courseRows.length===expected.length,'courses','la cantidad de asignaturas');
  const seen=new Set();
  for(const row of courseRows){
    const code=col(row,0,75);const c=expected.find(x=>same(x.code,code));
    if(!c||seen.has(norm(code))){add('courses','course_mismatch',`Boleta de matrícula: asignatura ${code} no registrada o duplicada.`);continue;}
    seen.add(norm(code));
    const checks=[[number(col(row,75,98))===Number(c.group),'grupo'],[same(col(row,98,332),c.name),'nombre'],[same(col(row,332,385),c.modality),'modalidad'],[identity(col(row,385,430))===identity(c.user),'usuario'],[col(row,430,475)===fmtDate(c.date),'fecha'],[same(col(row,475,493),c.status),'estado'],[number(col(row,493,530))===c.credits,'créditos'],[money(col(row,530,620))===c.costCRC,'costo']];
    for(const [ok,label] of checks)if(!ok)add('courses','course_detail_mismatch',`Boleta de matrícula: ${label} de ${code} no coincide.`);
    const next=rows[rows.indexOf(row)+1]||[];const sched=text(next);
    const m=sched.match(/^([LKMJVSD])\s+(\d\d:\d\d)\s+(\d\d:\d\d)\s*-\s*(.+?)\.?$/i);
    if(c.schedule){if(!m||!same(m[1],c.schedule.day)||m[2]!==c.schedule.start||m[3]!==c.schedule.end||compact(m[4])!==compact(c.schedule.room))add('courses','schedule_mismatch',`Boleta de matrícula: horario o aula de ${code} no coincide.`);}
  }
  const totalsRow=rows.find(x=>/NOME[N]?CLATURA/i.test(text(x)));
  check(totalsRow&&number(col(totalsRow,493,530))===e.totalCredits,'totalCredits','el total de créditos');
  const average=all.find(s=>norm(s).includes('PROMEDIO PONDERADO DEL CUATRIMESTRE ANTERIOR'));
  check(average&&number(average.match(/(\d+[,.]\d+)\s*$/)?.[1])===record.previousWeightedAverage,'average','el promedio ponderado');
  const labels={tuition:'COLEGIATURA',enrollmentFee:'MATRICULA',otherCharges:'OTROS CARGOS',scholarships:'BECAS',discounts:'DESCUENTOS',taxes:'IMPUESTOS',total:'TOTAL A PAGAR'};
  const amounts={};
  for(const [key,label] of Object.entries(labels)){
    const row=rows.find(x=>norm(col(x,445,530)).replace(/:$/,'')===label);
    amounts[key]=row?money(col(row,530,620)):NaN;
    check(amounts[key]===e.financial[key],key,label.toLowerCase());
  }
  if(Object.values(amounts).every(Number.isFinite))check(amounts.tuition+amounts.enrollmentFee+amounts.otherCharges+amounts.scholarships+amounts.discounts+amounts.taxes===amounts.total,'total','la suma de los importes');
  const statement=all.join(' ').match(/boleta el d[ií]a\s+(\d{2}\/\d{2}\/\d{4})\s+(\d\d:\d\d)/i);
  check(statement&&statement[1]===fmtDate(e.formalizedAt)&&statement[2]===e.formalizedAt.slice(11,16),'formalizedAt','la fecha y hora de formalización');
  // Compare all non-course charge rows, tolerating the known AVATAR encoding defect on the credit discount label.
  const chargeRows=bodyRows.filter(x=>!col(x,0,98)&&Boolean(col(x,98,385))&&!/^[LKMJVSD]\s+\d{2}:\d{2}/i.test(col(x,98,385)));
  const chargeKey=s=>norm(s).includes('DESCUENTO POR SUPERAR')?'DESCUENTO POR SUPERAR '+(s.match(/\(\d+\)/)?.[0]||''):compact(s);
  check(chargeRows.length===(e.charges||[]).length,'charges','la cantidad de cargos y descuentos');
  const used=new Set();
  for(const row of chargeRows){const label=col(row,98,385);const idx=(e.charges||[]).findIndex((c,i)=>!used.has(i)&&chargeKey(c.label)===chargeKey(label));const c=e.charges?.[idx];if(!c){add('charges','charge_mismatch','Boleta de matrícula: existe un cargo, descuento o beca no registrado.');continue;}used.add(idx);check(money(col(row,530,620))===c.amountCRC&&identity(col(row,385,430))===identity(c.user)&&col(row,430,475)===fmtDate(c.date)&&number(col(row,493,530))===c.credits,'charges',`el importe o detalle de ${c.label}`);}
  const scholarshipRows=chargeRows.filter(x=>norm(col(x,98,385)).includes('SOCIOECONOMICA'));
  const active=record.scholarship?.recipient && record.scholarship?.status==='active' && record.scholarship?.term===period.academicTerm;
  if(active)check(scholarshipRows.length===1&&same(col(scholarshipRows[0],98,385),record.scholarship.category)&&money(col(scholarshipRows[0],530,620))===-record.scholarship.amount,'scholarship','la categoría y exoneración de beca');
  else check(scholarshipRows.length===0&&amounts.scholarships===0,'scholarship','la condición de beca');
  return {issues,manual};
}
