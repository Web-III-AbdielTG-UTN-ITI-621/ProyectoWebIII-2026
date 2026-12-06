import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getApplications, getDocuments, viewDocument } from '../models/applicationModel';
import { allowCorrection } from '../models/portalModel';
import { requiredDocuments, applicationStatus } from '../models/loanLabels';
import '../styles/loan.css';
import { campusLabel } from '../models/campusCatalog';
import '../styles/document-validation.css';
const stamp = v => typeof v === 'number' ? v : (v?.seconds ?? v?._seconds ?? 0) * 1000 + (v?.nanoseconds ?? v?._nanoseconds ?? 0) / 1e6;
function recent(records, type) { return records.filter(item => item.type === type).sort((a,b) => stamp(b.createdAt)-stamp(a.createdAt) || String(b.id).localeCompare(String(a.id)))[0]; }
const validationLabel = record => record?.validation?.status === 'validated' ? 'Validado automáticamente' : record?.validation?.status === 'manual_review' ? 'Revisión manual' : 'Sin validación automática';
export default function ReviewApplication() {
  const { id } = useParams();
  const [application, setApplication] = useState(null);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  async function load() {
    const [applications, documents] = await Promise.all([getApplications(), getDocuments(id)]);
    setApplication(applications.find(item => item.id === id) || null); setRecords(documents);
  }
  useEffect(() => {
    let active = true;
    Promise.all([getApplications(), getDocuments(id)]).then(([applications, documents]) => {
      if (!active) return;
      setApplication(applications.find(item => item.id === id) || null); setRecords(documents);
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  async function open(id) { try { await viewDocument(id); } catch (e) { setError(e.message); } }
  async function setCorrection(type, enabled) {
    setBusy(type); setError('');
    try { await allowCorrection(id, type, enabled); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(''); }
  }
  return <div className="loan-flow student-space">
    <Link className="simple-link" to="/app/applications">Volver a solicitudes</Link>
    <p className="micro mt-4">REVISIÓN</p><h1>Expediente</h1>
    {loading && <p className="note">Consultando...</p>}{error && <p role="alert" className="error">{error}</p>}
    {!loading && !application && !error && <p>No se encontró la solicitud.</p>}
    {application && <>
      <p className="secondary-text">{application.applicantName || 'Estudiante'} · {applicationStatus(application.status)}{application.academicTerm ? ` · ${application.academicTerm}` : ''}</p>
      {application.academicCampus&&<p className="note">Sede académica: {campusLabel(application.academicCampus)}</p>}
      <div className="space-documents">{requiredDocuments(application.scholarshipType).map(item => {
        const record = recent(records, item.type); const enabled = (application.correctionTypes || []).includes(item.type); const canOpen = application.status === 'pending_review';
        return <div className="document-validation-item" key={item.type}><div className="space-document">
          <div className="space-document-name"><span className={`space-dot${record ? ' complete' : ''}`}>{record ? '✓' : ''}</span><div>
            <strong>{item.label}</strong><small>{enabled ? 'Corrección habilitada' : record ? validationLabel(record) : 'Pendiente'}</small>
          </div></div>
          <div className="space-document-actions">{record && <button type="button" onClick={() => open(record.id)}>Abrir PDF</button>}{canOpen && <button type="button" disabled={Boolean(busy)} onClick={() => setCorrection(item.type, !enabled)}>{enabled ? 'Cerrar corrección' : 'Habilitar corrección'}</button>}</div>
        </div>{record?.validation?.notes?.length>0&&<p className="document-validation-note">{record.validation.notes.join(' ')}</p>}</div>;
      })}</div>
      <p className="note">La validación automática no sustituye la revisión de firmas, justificación ni otros requisitos del préstamo.</p>
      <div className="space-next"><p>Para solicitar aclaraciones, escríbele al estudiante en su conversación.</p><Link className="simple-link" to="/app/support">Ayuda y soporte</Link></div>
    </>}
  </div>;
}
