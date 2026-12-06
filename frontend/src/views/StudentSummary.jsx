import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getApplications } from '../models/applicationModel';
import { api } from '../services/api';
import {usePeriod,signature,isDraft,isFinished} from '../controllers/usePeriod';
import { summarize } from '../models/studentSummary';
import { scenarios, toneFor } from '../models/studentSummaryScenarios';
import '../styles/student-summary.css';
import ScheduleHours from '../components/ScheduleHours';
import { ReturnNoticeDetails, useReturnNotices } from '../components/ReturnNotices';

export default function StudentSummary({profile}) {
  const [params]=useSearchParams();
  const {notices}=useReturnNotices();
  const {data:periodData,error:periodError}=usePeriod();
  const liveKey=signature(periodData);
  const preview=import.meta.env.DEV && params.get('preview')==='1';
  const [index,setIndex]=useState(0);
  const [records,setRecords]=useState(null);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(preview) return;
    let alive=true;
    setError('');
    let version=0;async function load(){const n=++version;
      try {
        const applications=await getApplications();
        const documents=applications.length ? await api('/documents') : [];
        if(alive&&n===version){setRecords({applications,documents});setError('');}
      } catch(e) { if(alive&&n===version) setError(e.message); }
    }
    load();const timer=setInterval(load,30000);window.addEventListener('focus',load);
    return ()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',load);};
  },[preview,attempt,profile?.uid,liveKey]);
  const name=profile?.name?.trim().split(/\s+/)[0] || 'estudiante';
  const [,title,description,action,note,dateLabel,date]=scenarios[index];
  const sample={title,description,action,note,dateLabel,date,tone:toneFor(index)};
  const current=preview?sample:records&&(periodData||records.applications.some(a=>!isDraft(a)&&!isFinished(a)))?summarize(records.applications,records.documents,periodData?.period,periodData?.today):null;
  const showReturnNotice=!preview&&notices.length>0;
  const shownError=error||(!preview?periodError:'');
  return <section className="dashboard-content at-student-summary" aria-label="Resumen del estudiante">
    <h1>Hola, {name}</h1>
    {preview && <div className="at-preview"><label htmlFor="at-scenario">Vista de desarrollo · datos ilustrativos</label><select id="at-scenario" value={index} onChange={e=>setIndex(Number(e.target.value))}>{scenarios.map((s,i)=><option key={i} value={i}>{s[0]}</option>)}</select><Link to="/app" className="simple-link">Salir de la vista de desarrollo</Link></div>}
    {!showReturnNotice && !current && !shownError && <p role="status" className="secondary-text">Consultando tu solicitud…</p>}
    {!showReturnNotice && !current && shownError && <div role="alert"><h2>No pudimos consultar tu trámite</h2><p className="secondary-text">{shownError}</p><button className="secondary-action" onClick={()=>setAttempt(n=>n+1)}>Volver a intentar</button></div>}
    {showReturnNotice&&<ReturnNoticeDetails/>}
    {!showReturnNotice && current && <>
      <div className={`at-feedback at-${current.tone}`} aria-live="polite"><h2>{current.title?.replace(/\.$/, '')}</h2><p>{current.description}</p></div>
      {current.progress && <div className="at-documents"><progress max={current.progress.total} value={current.progress.count} aria-label="Documentos adjuntos"/><p className="at-muted">{current.progress.count} de {current.progress.total} documentos adjuntos</p><ul>{current.progress.rows.map(row=><li key={row.type}><span>{row.label}</span><span className={`at-doc-${row.state}`}>{row.state==='received'?'Adjunto':row.state==='incorrect'?'Por corregir':'Pendiente'}</span></li>)}</ul></div>}
      {preview && index===1 && <div className="at-documents"><progress max="5" value="3" aria-label="Documentos adjuntos"/><p className="at-muted">3 de 5 documentos adjuntos</p></div>}
      {current.date && <div className="at-detail"><small>{current.dateLabel}</small><strong>{current.date}</strong></div>}
      {!preview&&current.schedule&&<ScheduleHours title={current.schedule.mode==='returns'?'Horarios de recepción':'Horarios de entrega'} schedule={current.schedule.schedule} academicTerm={current.schedule.academicTerm}/>}
      {current.note && <p className="at-message">{current.note}</p>}
      {!preview&&current.schedule?.mode==='returns'&&<ReturnNoticeDetails showError/>}
      {!preview && current.path && <Link className="at-summary-action simple-link" to={current.path}>{current.action} <span aria-hidden="true">→</span></Link>}
      {preview && <p className="at-summary-action at-muted">{current.action} <span aria-hidden="true">→</span> (vista previa)</p>}
    </>}
  </section>;
}
