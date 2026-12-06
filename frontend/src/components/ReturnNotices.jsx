import { createContext, useContext, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePeriod,signature } from '../controllers/usePeriod';
import { api } from '../services/api';
import { fmtDate, weekdayLabel, timeLabel, termLabel } from '../models/periodPresentation';
import '../styles/periods.css';
import '../styles/return-notices.css';

const NoticeContext=createContext({notices:[],error:'',loading:false});
export function ReturnNoticeProvider({uid,children}) {
  const [state,setState]=useState({notices:[],error:'',loading:true});
  const {data:live}=usePeriod();const liveKey=signature(live);
  useEffect(()=>{
    let alive=true,revision=0;
    async function load(){const request=++revision;
      try {const data=await api('/periods/return-notices');if(alive&&request===revision)setState({notices:Array.isArray(data.notices)?data.notices:[],error:'',loading:false});}
      catch {if(alive&&request===revision)setState({notices:[],error:'No pudimos consultar los avisos de tu préstamo. Vuelve a intentarlo en unos momentos.',loading:false});}
    }
    load();const timer=setInterval(load,15000);window.addEventListener('focus',load);
    return()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',load);};
  },[uid,liveKey]);
  return <NoticeContext.Provider value={state}>{children}</NoticeContext.Provider>;
}
export const useReturnNotices=()=>useContext(NoticeContext);
const titleFor=n=>n.kind==='delivery'?(n.phase==='ended'?'Entrega pendiente':n.changed?'Actualización del período de entrega':n.phase==='scheduled'?'Período de entrega programado':'Puedes retirar tu equipo'):n.phase==='overdue'?'Devolución pendiente fuera de plazo':n.phase==='ended'?'Coordina la devolución de tu equipo':n.changed?'Actualización del período de devolución':n.phase==='scheduled'?'Período de devolución programado':'Es momento de devolver tu equipo';
export function ReturnNoticeBanner(){
  const {notices}=useReturnNotices();const {pathname}=useLocation();
  if(!notices.length||['/app','/app/','/app/profile'].includes(pathname))return null;
  return <aside className="return-notice-banner" aria-live="polite"><div><strong>{titleFor(notices[0])}</strong><p>{notices[0].location?.label||'Consulta las indicaciones para coordinar la recepción.'}</p></div><Link className="simple-link" to="/app">Ver aviso</Link></aside>;
}
export function ReturnNoticeDetails({showError=false}) {
  const {notices,error}=useReturnNotices();
  if(!notices.length)return showError&&error?<p className="note" role="status">{error}</p>:null;
  return <div className="return-notices" aria-live="polite">{notices.map(n=><section className="return-notice" key={n.applicationId}>
    <h2>{titleFor(n)}</h2>
    <p className="secondary-text">{n.kind==='delivery'?(n.phase==='ended'?'Comunícate con el personal para coordinar el retiro.':'Retira tu equipo en las fechas y horarios indicados. Presenta tu identificación vigente.'):n.phase==='scheduled'?'Ya puedes consultar las fechas y horarios de recepción.':n.phase==='open'?'Presenta el equipo y los accesorios recibidos dentro de los horarios establecidos.':'Comunícate con el personal encargado para coordinar la devolución.'}</p>
    <dl className="return-notice-facts"><div><dt>Convocatoria</dt><dd>{termLabel(n.academicTerm)}</dd></div><div><dt>{n.kind==='delivery'?'Lugar de entrega':'Lugar de devolución'}</dt><dd>{n.location?.label||'Por confirmar con el personal encargado'}</dd></div><div><dt>{n.kind==='delivery'?'Último día de entrega':n.individualDeadline?'Fecha límite acordada':'Último día de recepción'}</dt><dd>{fmtDate(n.deadline)}</dd></div></dl>
    {n.schedule.days.length>0&&<section className="schedule-hours"><h3>{n.kind==='delivery'?'Horarios de entrega':['overdue','ended'].includes(n.phase)?'Horarios programados para el período':'Horarios de recepción'}</h3><dl>{n.schedule.days.map(d=><div key={d.date}><dt>{weekdayLabel(d.date)}</dt><dd>{timeLabel(d.openingTime)} – {timeLabel(d.closingTime)}</dd></div>)}</dl></section>}
    {n.needsCoordination&&<p className="return-coordination">{!n.location?'No se pudo confirmar la sede de tu trámite. Consulta con el personal antes de trasladarte.':'Si no puedes acudir en el horario indicado, coordina la atención con el personal encargado.'} <Link className="simple-link" to="/app/support">Solicitar asistencia</Link></p>}
  </section>)}</div>;
}
