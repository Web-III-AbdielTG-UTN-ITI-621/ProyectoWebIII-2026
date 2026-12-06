import { issue } from './academicDocumentRules.js';

// Labels are fixed by the published templates; never include entered values in errors.
export const fieldLabels = {
  request_date:'fecha de solicitud', academic_term:'cuatrimestre', degree_program:'carrera', academic_level:'nivel que cursa', student_id:'identificación del estudiante', student_full_name:'nombre completo del estudiante',
  family_province:'provincia de residencia familiar', family_canton:'cantón de residencia familiar', family_district:'distrito de residencia familiar', family_address:'dirección de residencia familiar',
  study_province:'provincia de residencia durante el período lectivo', study_canton:'cantón de residencia durante el período lectivo', study_district:'distrito de residencia durante el período lectivo', study_address:'dirección de residencia durante el período lectivo', contact_phone:'teléfono', contact_email:'correo para notificaciones', institutional_email:'correo institucional',
  scholarship_category:'categoría de beca', loan_justification:'justificación del préstamo', declarant_full_name:'nombre de la persona declarante', declarant_id:'identificación de la persona declarante', consent_signature_identification:'identificación junto a la firma', consent_place:'lugar de firma del consentimiento', consent_date:'fecha del consentimiento',
  student_institutional_email:'correo institucional del estudiante', guarantor_full_name:'nombre completo del garante', guarantor_id:'identificación del garante', guarantor_relationship:'parentesco o vínculo', guarantor_phone:'teléfono del garante', guarantor_email:'correo electrónico del garante', guarantor_address:'domicilio del garante', signed_place:'lugar de firma', signed_date:'fecha de firma',
  total_family_income:'total de ingresos familiares', expense_food:'gasto de alimentación', expense_health:'gasto de salud', expense_rent:'gasto de alquiler', expense_utilities:'gasto de servicios públicos', expense_ccss:'deducciones de la CCSS', expense_transport:'gasto de transporte', expense_internet:'gasto de internet', expense_debts:'pago de deudas', expense_other:'otros gastos', total_family_expenses:'total de gastos familiares',
  income_beneficiary:'estudiante beneficiario de la declaración de ingresos', income_declarant:'nombre del declarante de ingresos', income_id:'identificación del declarante de ingresos', income_activity:'actividad laboral', income_years:'años de actividad laboral', income_months:'meses de actividad laboral', income_gross:'ingresos brutos', income_admin_expenses:'gastos administrativos', income_operations_expenses:'gastos de operación', income_other_description:'detalle de otros gastos', income_other_expenses:'monto de otros gastos', income_total_expenses:'total de gastos de la actividad', income_net:'ingresos netos', income_place:'lugar de firma de la declaración de ingresos', income_date:'fecha de la declaración de ingresos'
};
const memberLabels={full_name:'nombre',identification:'identificación',relationship:'parentesco',age:'edad',occupation:'ocupación',income_type:'tipo de ingreso',gross_amount:'monto bruto'};
export function labelForField(name){
  const m=String(name).match(/^family_member_([1-5])_(\w+)$/);
  return fieldLabels[name]||(m&&memberLabels[m[2]]?`${memberLabels[m[2]]} de la persona ${m[1]} del grupo familiar`:null);
}
const common=['request_date','academic_term','degree_program','academic_level','student_id','student_full_name','family_province','family_canton','family_district','family_address','study_province','study_canton','study_district','study_address','contact_phone','contact_email','institutional_email','loan_justification','declarant_full_name','declarant_id','consent_signature_identification','consent_place','consent_date'];
const guarantor=['student_full_name','student_id','student_institutional_email','guarantor_full_name','guarantor_id','guarantor_relationship','guarantor_phone','guarantor_email','guarantor_address','signed_place','signed_date'];
const expenses=['total_family_income','expense_food','expense_health','expense_rent','expense_utilities','expense_ccss','expense_transport','expense_internet','expense_debts','expense_other','total_family_expenses'];
const income=['income_beneficiary','income_declarant','income_id','income_activity','income_years','income_months','income_gross','income_admin_expenses','income_operations_expenses','income_other_expenses','income_total_expenses','income_net','income_place','income_date'];
const boxNames=['scholarship_yes','scholarship_active','scholarship_inactive','scholarship_expired','scholarship_none'];
const memberRows=Array.from({length:5},(_,i)=>Object.keys(memberLabels).map(k=>`family_member_${i+1}_${k}`));
export function templateFieldNames(type,scholarshipType){return type==='guarantor'?guarantor:[...common,...boxNames,'scholarship_category',...(scholarshipType==='nonScholarship'?[...memberRows.flat(),...expenses,...income,'income_other_description']:[])];}
export const signatureLabels={applicant_signature:'la firma de la persona solicitante',consent_signature:'la firma del consentimiento',guarantor_signature:'la firma del garante',income_signature:'la firma de la declaración de ingresos'};
export function completenessMessage(code,field){
  if(code==='required_field'){const label=labelForField(field);return label?`Completa el campo «${label}».`:null;}
  if(code==='required_signature'&&Object.hasOwn(signatureLabels,field))return `Agrega ${signatureLabels[field]}.`;
  return ({template_blank:'El formulario está sin completar. Rellena los campos requeridos.',scholarship_selection:'Indica tu condición de beca.',scholarship_status_missing:'Indica el estado de la beca.',scholarship_selection_conflict:'Selecciona una sola condición de beca y su estado, cuando corresponda.',family_members_missing:'Incluye al menos una persona en el grupo familiar, incluyéndote.',guarantor_id_missing:'Incluye ambos lados de la identificación del garante al final del mismo PDF.',template_unreadable_fields:'Completa y guarda la plantilla en PDF con sus campos editables para que podamos comprobarla.'})[code]||null;
}
export const hasAnswer=v=>String(v??'').replace(/[\s\u200B-\u200D\uFEFF]/gu,'').length>0;
export function validateCompleteness({type,scholarshipType,values={},checks={},signatures={},attachments=false}){
  const issues=[];const add=(code,field='template')=>issues.push(issue(field,code,completenessMessage(code,field)));
  const need=names=>{for(const name of names)if(!hasAnswer(values[name]))add('required_field',name);};
  const sign=name=>{if(!signatures[name])add('required_signature',name);};
  const names=templateFieldNames(type,scholarshipType);
  if(!names.some(n=>hasAnswer(values[n])||checks[n]===true)&&!Object.values(signatures).some(Boolean))return [issue('template','template_blank',completenessMessage('template_blank'))];
  if(type==='guarantor'){need(guarantor);sign('guarantor_signature');if(!attachments)add('guarantor_id_missing');return issues;}
  need(common);sign('applicant_signature');sign('consent_signature');
  const statuses=['scholarship_active','scholarship_inactive','scholarship_expired'].filter(n=>checks[n]);
  if(!checks.scholarship_yes&&!checks.scholarship_none&&!statuses.length)add('scholarship_selection');
  else if((checks.scholarship_none&&(checks.scholarship_yes||statuses.length))||statuses.length>1)add('scholarship_selection_conflict');
  else if(checks.scholarship_yes||statuses.length){if(!statuses.length)add('scholarship_status_missing');need(['scholarship_category']);}
  if(scholarshipType==='nonScholarship'){
    const populated=memberRows.filter(row=>row.some(n=>hasAnswer(values[n])));
    if(!populated.length)add('family_members_missing');
    populated.forEach(need);need(expenses);
    // The published page explicitly allows this declaration to be blank in some cases.
    // If begun, require completion. Applicability and financial truth are reviewed by staff.
    if([...income,'income_other_description'].some(n=>hasAnswer(values[n]))||signatures.income_signature){
      need(income);sign('income_signature');
      const amount=String(values.income_other_expenses??'').replace(/[₡\s.,]/g,'');
      if(hasAnswer(values.income_other_expenses)&&!/^0+$/.test(amount))need(['income_other_description']);
    }
  }
  return issues;
}
