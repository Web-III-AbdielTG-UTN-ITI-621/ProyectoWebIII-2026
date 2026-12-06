import { useEffect, useState } from 'react';
import { getIncidents, reportIncident, resolveIncident } from '../models/portalModel';
import { useAuth } from '../controllers/useAuth';
import '../styles/loan.css';
const subjects = {application:'Solicitud',documents:'Documentación',equipment:'Equipo recibido',access:'Acceso a la plataforma',other:'Otro problema'};
function dateLabel(item) {
  const seconds=item.createdAt?.seconds??item.createdAt?._seconds;
  return seconds?new Date(seconds*1000).toLocaleDateString('es-CR'):'';
}
export default function Incidents(){
  const {profile}=useAuth();const student=profile?.role==='student';
  const [records,setRecords]=useState([]),[type,setType]=useState('application'),[description,setDescription]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{getIncidents().then(setRecords).catch(e=>setError(e.message));},[]);
  async function create(event){event.preventDefault();setBusy(true);setError('');setMessage('');try{await reportIncident({type,description});setRecords(await getIncidents());setDescription('');setMessage('Tu reporte fue recibido.');}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function resolve(id){setBusy(true);setError('');try{await resolveIncident(id);setRecords(await getIncidents());}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <div className="loan-flow student-space">
    <p className="micro">AYUDA Y SOPORTE</p><h1>{student?'Reportar un problema':'Reportes recibidos'}</h1>
    <p className="secondary-text">{student?'Contanos qué ocurrió para que podamos ayudarte.':'Consultá y atendé los problemas reportados.'}</p>
    {student&&<form className="space-compose space-report" onSubmit={create}><label htmlFor="incident-type">Asunto</label><select id="incident-type" value={type} onChange={e=>setType(e.target.value)}>{Object.entries(subjects).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select><label htmlFor="incident-description">Descripción</label><textarea id="incident-description" rows="4" required minLength={10} maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Describí lo sucedido..."/><button className="primary-button" disabled={busy||description.trim().length<10}>Enviar reporte</button></form>}
    {message&&<p className="note" role="status">{message}</p>}{error&&<p className="error" role="alert">{error}</p>}
    <div className="space-history"><h2>{student?'Mis reportes':'Reportes'}</h2>{!records.length&&<p className="note">No hay reportes registrados.</p>}{records.map(item=><div className="space-incident" key={item.id}><div><strong>{subjects[item.type]||'Problema'}</strong><small>{student?dateLabel(item):`${item.studentName||'Estudiante'} · ${dateLabel(item)}`}</small></div><p>{item.description}</p><div className="space-incident-bottom"><span>{item.status==='resolved'?'Resuelto':'Pendiente de atención'}</span>{!student&&item.status!=='resolved'&&<button type="button" disabled={busy} onClick={()=>resolve(item.id)}>Marcar como resuelto</button>}</div></div>)}</div>
  </div>;
}
