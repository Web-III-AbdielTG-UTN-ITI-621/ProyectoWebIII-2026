import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../controllers/useAuth';
import {useApplications} from '../controllers/useApplications';
import {applicationStatus} from '../models/loanLabels';
import {termLabel} from '../models/periodPresentation';
import {campusLabel} from '../models/campusCatalog';
import {availableTerms,filterHistory,recordTerm,recordState} from '../models/workHistory';
import '../styles/loan.css';
import '../styles/periods.css';
import {downloadApplicationReport} from '../models/applicationModel';
import '../styles/administration.css';
function timestamp(item){const v=item.submittedAt||item.createdAt;const seconds=v?.seconds??v?._seconds;return seconds?new Date(seconds*1000).toLocaleDateString('es-CR',{timeZone:'America/Costa_Rica'}):'';}
export default function Applications(){
 const {profile}=useAuth();const {applications,error,loading}=useApplications();
 const [term,setTerm]=useState('all'),[scope,setScope]=useState('pending');
 const admin=profile?.role==='administrator';const source=applications||[];
 const rows = filterHistory([...source].reverse(), term, scope);

if (scope === 'pending') {
  rows.sort((a, b) => {
    const priorityA = a.scholarshipType && a.scholarshipType !== 'nonScholarship' ? 1 : 0;
    const priorityB = b.scholarshipType && b.scholarshipType !== 'nonScholarship' ? 1 : 0;

    return priorityB - priorityA;
  });
}
 const [reportBusy,setReportBusy]=useState(false);
const [reportError,setReportError]=useState('');

async function report(){
  setReportBusy(true);
  setReportError('');

  try{
    await downloadApplicationReport(term,scope);
  }catch(e){
    setReportError(e.message);
  }finally{
    setReportBusy(false);
  }
}
 return <section className="dashboard-content staff-history"><h1>Solicitudes recibidas</h1><p className="secondary-text">Gestiona los expedientes pendientes y consulta el historial de convocatorias.</p>
 
 <div className="admin-actions">
  <button
    type="button"
    className="secondary-action"
    disabled={reportBusy || loading}
    onClick={report}
  >
    {reportBusy ? 'Generando…' : 'Generar reporte'}
  </button>
</div>

{reportError && (
  <p className="error" role="alert">
    {reportError}
  </p>
)}
 <div className="staff-history-filters"><label>Cuatrimestre<select value={term} onChange={e=>setTerm(e.target.value)}><option value="all">Todos los cuatrimestres</option>{availableTerms(source).map(t=><option value={t} key={t}>{termLabel(t)}</option>)}{source.some(a=>!recordTerm(a))&&<option value="unknown">Sin cuatrimestre registrado</option>}</select></label><label>Estado<select value={scope} onChange={e=>setScope(e.target.value)}><option value="pending">Pendientes</option><option value="completed">Finalizadas</option>{admin&&<option value="draft">Sin enviar</option>}<option value="all">Todos</option></select></label></div>
 {loading&&<p className="note">Consultando solicitudes…</p>}{error&&<p role="alert" className="error">{error}</p>}
 {!loading&&!error&&(!rows.length?<p className="secondary-text">No hay solicitudes para esta selección.</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Estudiante</th><th>Condición de beca</th><th>Cuatrimestre</th><th>Sede</th><th>Estado</th><th></th></tr></thead><tbody>{rows.map(a=><tr key={a.id}><td>{a.applicantName||'Estudiante'}<small>{timestamp(a)}</small></td>
<td>
  {!a.scholarshipType ? (
    <span className="application-badge badge-neutral">
      Sin registrar
    </span>
  ) : a.scholarshipType === 'nonScholarship' ? (
    <span className="application-badge badge-neutral">
      Sin beca
    </span>
  ) : (
    <span className="application-badge badge-priority">
      Becado · Prioridad
    </span>
  )}
</td><td>{recordTerm(a)?termLabel(recordTerm(a)):'Sin registrar'}</td><td>{campusLabel(a.academicCampus)}</td><td>
  <span className={`application-badge status-${a.status}`}>
    {applicationStatus(a.status)}
  </span>
</td><td><Link className="application-review-button" to={`/app/review/${encodeURIComponent(a.id)}`}>{recordState(a)==='pending'?'Revisar':'Ver'}</Link></td></tr>)}</tbody></table></div>)}
 </section>;
}
