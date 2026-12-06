import { useEffect,useRef,useState } from 'react';
import { useNavigate,useSearchParams } from 'react-router-dom';
import { createApplication,getApplications,getDocuments,uploadDocument,submitApplication,viewDocument } from '../models/applicationModel';
import { requiredDocuments,applicationStatus } from '../models/loanLabels';
import { useAuth } from '../controllers/useAuth';
import { api } from '../services/api';
import {usePeriod,chooseApplication,isDraft,isOngoing,isFinished,inCurrent,periodMessage,termLabel,visibleApplication,visibleApplications,hasExpiredDraft} from '../controllers/usePeriod';
import '../styles/loan.css';
import '../styles/document-validation.css';
const stamp=v=>typeof v==='number'?v:(v?.seconds??v?._seconds??0)*1000+(v?.nanoseconds??v?._nanoseconds??0)/1e6;
const chronological=item=>stamp(item.createdAt);
const newest=(records,type)=>records.filter(item=>item.type===type).sort((a,b)=>chronological(b)-chronological(a)||String(b.id).localeCompare(String(a.id)))[0];
const stored=record=>['validated','manual_review'].includes(record?.validation?.status);
const needsNewTemplateCheck=record=>stored(record)&&['application','guarantor'].includes(record.type)&&(record.validation.version||0)<2;
const accepted=record=>stored(record)&&!needsNewTemplateCheck(record);
const label=record=>!record?'Sin adjuntar':needsNewTemplateCheck(record)?'Requiere actualización':record.validation?.status==='validated'?'Recibido':record.validation?.status==='manual_review'?'Pendiente de revisión':'Adjunto · vuelve a subirlo';
const fileCodes=new Set(['invalid_pdf','empty_pdf','password_pdf','unreadable_pdf','too_many_pages','file_too_large','wrong_document','template_pages','template_geometry','template_content','template_layout','template_fields','required_field','required_signature','template_blank','scholarship_selection','scholarship_status_missing','scholarship_selection_conflict','family_members_missing','guarantor_id_missing','template_unreadable_fields']);
const relevant=(type,item)=>item?.status==='rejected'&&(item.issues||[]).some(i=>['enrollment','application'].includes(type)||fileCodes.has(i.code));
const observations=records=>Object.fromEntries(Object.entries(records||{}).filter(([type,item])=>relevant(type,item)).map(([type,item])=>[type,[...new Set((item.issues||[]).filter(i=>['enrollment','application'].includes(type)||fileCodes.has(i.code)).map(i=>i.message))]]));
const messages=e=>e.issues?.length?[...new Set(e.issues.map(i=>i.message))]:[e.message];
export default function Documents(){
  const navigate=useNavigate();const [params,setParams]=useSearchParams();const {profile,refreshProfile}=useAuth();
  const {data:periodData,error:periodError}=usePeriod();const period=periodData?.period;
  const [applications,setApplications]=useState([]);const [applicationId,setApplicationId]=useState(params.get('application')||'');const [loadedRecords,setRecords]=useState([]);
  const [busy,setBusy]=useState('');const [error,setError]=useState('');const [message,setMessage]=useState('');const [loading,setLoading]=useState(true);const [documentsLoading,setDocumentsLoading]=useState(false);const [issues,setIssues]=useState({});
  const requestVersion=useRef(0);
  const [pendingObservations,setPendingObservations]=useState({});
  const [startedTerm,setStartedTerm]=useState(null);
  const visible=visibleApplications(applications,period);
  const application=visible.find(item=>item.id===applicationId);
  const records=application?loadedRecords.filter(r=>r.applicationId===application.id):[];
  const currentDraft=visible.some(a=>isDraft(a)&&inCurrent(a,period));
  const expiredDraft=hasExpiredDraft(applications,period);
  const showRestart=!loading&&!application&&!currentDraft&&expiredDraft&&period?.status==='open'&&startedTerm!==period.id;
  const scholarshipType=application?.scholarshipType||profile?.scholarshipType;
  const items=requiredDocuments(scholarshipType);const draft=!application||isDraft(application);const corrections=application?.status==='pending_review'?application.correctionTypes||[]:[];
  const blocked=applications.some(isOngoing);const canStart=period?.status==='open'&&!blocked&&!applications.some(a=>inCurrent(a,period)&&!isDraft(a));
  const editableDraft=draft&&canStart&&(!application||inCurrent(application,period));
  const showDocuments=Boolean(application)||editableDraft;
  const [submissionIssues,setSubmissionIssues]=useState({});
  const needsReplacement=type=>Boolean(submissionIssues[type]||relevant(type,application?.documentRejections?.[type])&&application.documentRejections[type].requiresReplacement);
  const received=items.filter(item=>!needsReplacement(item.type)&&(accepted(newest(records,item.type))||(!draft&&newest(records,item.type)))).length;
  const persisted=observations(application?application.documentRejections:pendingObservations);
  const visibleIssues={...persisted,...issues};
  const complete=received===items.length&&!documentsLoading;
  useEffect(()=>{let active=true;if(!applicationId&&!loading&&period?.status==='open')api('/documents/rejections').then(result=>{if(active)setPendingObservations(result);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[applicationId,loading,period?.id,period?.status]);
  useEffect(()=>{if(!periodData)return;let active=true;setLoading(true);getApplications().then(result=>{if(!active)return;const ordered=[...result].sort((a,b)=>chronological(b)-chronological(a));setApplications(ordered);const requested=params.get('application');const preferred=ordered.find(a=>a.id===requested);const selected=chooseApplication(ordered,period);const next=preferred&&visibleApplication(preferred,period)?preferred:selected;setApplicationId(next?.id||'');if(requested&&!visibleApplication(preferred,period))setParams({}, {replace:true});setIssues({});setSubmissionIssues({});setPendingObservations({});}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[Boolean(periodData),period?.id,period?.status]);
  useEffect(()=>{setRecords([]);if(!applicationId||!application){++requestVersion.current;setDocumentsLoading(false);return;}let active=true;const version=++requestVersion.current;setDocumentsLoading(true);getDocuments(applicationId).then(result=>{if(active&&version===requestVersion.current)setRecords(result.map(r=>({...r,applicationId})));}).catch(e=>{if(active&&version===requestVersion.current)setError(e.message);}).finally(()=>{if(active&&version===requestVersion.current)setDocumentsLoading(false);});return()=>{active=false;};},[applicationId,Boolean(application),period?.id,period?.status]);
  async function attach(type,file){
    if(!file||busy||!(editableDraft||corrections.includes(type)))return;setError('');setMessage('');setIssues(old=>({...old,[type]:[]}));
    if(editableDraft)setStartedTerm(period?.id);
    setBusy(type);
    try{
      let id=application?.id||'';
      if(!id){const preflight=new FormData();preflight.append('type',type);preflight.append('file',file);await api('/documents/preflight',{method:'POST',body:preflight});const created=await createApplication({});id=created.id;setApplications(current=>[{...created,scholarshipType},...current.filter(a=>a.id!==id)]);setApplicationId(id);setParams({application:id},{replace:true});}
      await uploadDocument(file,type,id);++requestVersion.current;setRecords((await getDocuments(id)).map(r=>({...r,applicationId:id})));setDocumentsLoading(false);
      setMessage('Documento recibido correctamente.');
      setSubmissionIssues(old=>({...old,[type]:false}));
      const updated=await getApplications();setApplications(updated.sort((a,b)=>chronological(b)-chronological(a)));setPendingObservations({});
    }catch(e){if(e.status>=500||e.issues?.some(i=>i.code==='period_closed'))setError(messages(e).join(' '));else setIssues(old=>({...old,[type]:messages(e)}));}finally{setBusy('');setDocumentsLoading(false);}
  }
  async function newApplication(){
    if(busy||!canStart)return;setBusy('new');setError('');setMessage('');
    try{const created=await createApplication({});const updated=await getApplications();setApplications(updated.sort((a,b)=>chronological(b)-chronological(a)));setRecords([]);setIssues({});setSubmissionIssues({});setPendingObservations({});setApplicationId(created.id);setParams({application:created.id},{replace:true});}
    catch(e){setError(messages(e).join(' '));}finally{setBusy('');}
  }
  async function open(id){setError('');try{await viewDocument(id);}catch(e){setError(e.message);}}
  async function send(){if(!application?.id||!complete||busy||!editableDraft)return;if(!window.confirm('¿Enviar los documentos a revisión?'))return;setBusy('submit');setError('');try{await submitApplication(applicationId);await refreshProfile();navigate('/app');}catch(e){const grouped={};for(const i of e.issues||[]){const t=i.documentType||(i.code==='document_missing'&&items.some(x=>x.type===i.field)?i.field:null);if(t)(grouped[t]||=[]).push(i.message);}if(Object.keys(grouped).length){setIssues(old=>({...old,...grouped}));setSubmissionIssues(old=>({...old,...Object.fromEntries(Object.keys(grouped).map(t=>[t,true]))}));}setError(e.issues?.length?(messages(e).filter(m=>!Object.values(grouped).flat().includes(m)).join(' ')||''):e.message);}finally{setBusy('');}}
  return <div className="loan-flow student-space">
    <h1>Mi solicitud</h1>{editableDraft&&!showRestart&&<p className="secondary-text">Adjunta los documentos requeridos en formato PDF para continuar con tu solicitud de préstamo.</p>}
    {periodError&&<p role="alert" className="error">{periodError}</p>}
    {!loading&&!editableDraft&&draft&&<p className="secondary-text">{periodMessage(period)}</p>}
    {editableDraft&&showRestart&&<p className="space-notice" role="status">Tu solicitud anterior quedó sin enviar. Adjunta los documentos del cuatrimestre vigente para comenzar una nueva.</p>}
    {!loading&&isFinished(application)&&!canStart&&<p className="secondary-text">{period?.status==='open'?'Podrás presentar otra solicitud en la próxima convocatoria.':periodMessage(period)}</p>}
    {loading&&!periodError&&<p className="note" role="status">Cargando...</p>}
    {!loading&&<>
      {(visible.length>1||(!application&&visible.length>0)||(canStart&&visible.some(a=>!isDraft(a))))&&<label className="space-select-label">Solicitud<select value={application?.id||''} disabled={Boolean(busy)} onChange={event=>{setRecords([]);setApplicationId(event.target.value);setParams(event.target.value?{application:event.target.value}:{});setMessage('');setError('');setIssues({});setSubmissionIssues({});}}>{canStart&&!visible.some(a=>inCurrent(a,period))&&<option value="">Nueva solicitud · {termLabel(period.academicTerm)}</option>}{!applicationId&&!canStart&&<option value="">Selecciona una solicitud</option>}{visible.map((item,i)=><option key={item.id} value={item.id}>Solicitud {visible.length-i} · {item.academicTerm||applicationStatus(item.status)}</option>)}</select></label>}
      {application&&!inCurrent(application,period)&&canStart&&<button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={newApplication}>{busy==='new'?'Consultando…':'Iniciar otra solicitud'}</button>}
      {showDocuments&&<>
      <div className="space-progress"><span>Documentos</span><strong>{received} de {items.length} archivos</strong></div><div className="space-progress-line"><span style={{width:`${items.length?received/items.length*100:0}%`}}/></div>
      {corrections.length>0&&!draft&&<p className="space-notice">La supervisión habilitó la corrección de {corrections.length===1?'un documento':`${corrections.length} documentos`}. Puedes reemplazarlos aquí.</p>}
      <div className="space-documents">{items.map(item=>{
        const record=newest(records,item.type);const allowed=editableDraft||corrections.includes(item.type);const inputId=`student-file-${item.type}`;const errors=visibleIssues[item.type]||[];const replacementRequired=needsReplacement(item.type);const usable=accepted(record)&&!replacementRequired;const canOpen=Boolean(record)&&(!draft||stored(record));
        return <div key={item.type} className="document-validation-item"><div className="space-document"><div className="space-document-name"><span className={`space-dot${usable?' complete':''}`} aria-hidden="true">{usable?'✓':''}</span><div><strong>{item.label}</strong><small>{busy===item.type?'Validando documento…':errors.length||replacementRequired?(usable?'Documento anterior conservado':'Requiere corrección'):label(record)}</small></div></div><div className="space-document-actions">
          {canOpen&&<button type="button" onClick={()=>open(record.id)} disabled={Boolean(busy)}>Ver</button>}
          {allowed&&<><input className="space-file-input" id={inputId} type="file" accept=".pdf,application/pdf" disabled={Boolean(busy)||documentsLoading} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)attach(item.type,file);}}/><label className={busy||documentsLoading?'disabled':''} htmlFor={inputId}>{busy===item.type?'Validando…':canOpen?'Reemplazar':'Subir PDF'}</label></>}
        </div></div>
        {errors.length>0&&<div className="document-validation-error" role="alert">{usable&&<strong>El nuevo archivo no fue aceptado</strong>}{errors.length===1?<p>{errors[0]}</p>:<ul>{errors.map((m,i)=><li key={i}>{m}</li>)}</ul>}{usable&&<p>Se conserva el documento anterior.</p>}</div>}
        
        {!errors.length&&record&&(!record.validation||needsNewTemplateCheck(record))&&draft&&<p className="document-validation-note">{needsNewTemplateCheck(record)?'Vuelve a adjuntar el formulario completo.':'Vuelve a adjuntar el documento para continuar con tu solicitud.'}</p>}
        </div>;
      })}</div>
      {error&&<p role="alert" className="error mt-4">{error}</p>}{message&&<p role="status" className="note mt-4">{message}</p>}
      <div className="space-footer-action">{editableDraft?<><button className="primary-button" type="button" disabled={!complete||Boolean(busy)} onClick={send}>{busy==='submit'?'Verificando y enviando…':'Enviar solicitud'}</button>{!complete&&<span>Disponible cuando todos los documentos requeridos estén recibidos y sin correcciones pendientes.</span>}</>:<p>Los archivos quedan protegidos. Si se solicita una corrección, se habilitará el documento correspondiente.</p>}</div>
      </>}
      {!showDocuments&&error&&<p role="alert" className="error">{error}</p>}
    </>}
  </div>;
}
