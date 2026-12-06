import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getApplications } from '../models/applicationModel';
import { getMessages, sendMessage } from '../models/portalModel';
import { useAuth } from '../controllers/useAuth';
import '../styles/loan.css';
function timeLabel(item){const seconds=item.createdAt?.seconds??item.createdAt?._seconds;return seconds?new Date(seconds*1000).toLocaleDateString('es-CR'):'';}
export default function Messages(){
  const {profile,user}=useAuth();const [params,setParams]=useSearchParams();const [applications,setApplications]=useState([]),[applicationId,setApplicationId]=useState(params.get('application')||''),[messages,setMessages]=useState([]),[content,setContent]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[sending,setSending]=useState(false);const student=profile?.role==='student';
  useEffect(()=>{let active=true;getApplications().then(result=>{if(!active)return;const ordered=[...result].reverse();setApplications(ordered);setApplicationId(ordered.find(item=>item.id===params.get('application'))?.id||ordered[0]?.id||'');}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
  useEffect(()=>{if(!applicationId){setMessages([]);return undefined;}let active=true;getMessages(applicationId).then(result=>{if(active)setMessages(result);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[applicationId]);
  async function send(event){event.preventDefault();if(!content.trim()||!applicationId||sending)return;setSending(true);setError('');try{await sendMessage(applicationId,content);setContent('');setMessages(await getMessages(applicationId));}catch(e){setError(e.message);}finally{setSending(false);}}
  return <div className="loan-flow student-space"><p className="micro">COMUNICACIÓN</p><h1>Mensajes</h1><p className="secondary-text">{student?'Escribile al equipo supervisor sobre tu solicitud.':'Respondé las consultas de los estudiantes.'}</p>
    {loading&&<p className="note">Consultando conversaciones...</p>}{!loading&&applications.length>0&&<>
      {applications.length>1&&<label className="space-select-label">{student?'Solicitud':'Estudiante'}<select value={applicationId} onChange={event=>{setApplicationId(event.target.value);setParams({application:event.target.value});}}>{applications.map((item,index)=><option key={item.id} value={item.id}>{student?`Solicitud ${applications.length-index}`:item.applicantName||'Estudiante'}</option>)}</select></label>}
      <div className="space-messages" aria-live="polite">{messages.length===0&&<p className="note">Aún no hay mensajes en esta conversación.</p>}{messages.map(item=><div className="space-message" key={item.id}><div><strong>{item.authorId===user?.uid?'Tú':item.authorRole==='student'?item.authorName||'Estudiante':'Supervisión'}</strong><small>{timeLabel(item)}</small></div><p>{item.text}</p></div>)}</div>
      <form className="space-compose" onSubmit={send}><label htmlFor="student-message">Nuevo mensaje</label><textarea id="student-message" rows="3" value={content} onChange={e=>setContent(e.target.value)} maxLength={1000} minLength={2} required placeholder="Escribí tu consulta..."/><button className="primary-button" disabled={sending||content.trim().length<2}>{sending?'Enviando...':'Enviar mensaje'}</button></form></>}
    {!loading&&applications.length===0&&!error&&<div className="space-next"><p>{student?'Podrás escribir al supervisor cuando iniciés tu solicitud.':'Todavía no hay solicitudes registradas.'}</p>{student&&<Link className="simple-link" to="/app/presentar">Subir documentos</Link>}</div>}{error&&<p className="error mt-4" role="alert">{error}</p>}
  </div>;
}
