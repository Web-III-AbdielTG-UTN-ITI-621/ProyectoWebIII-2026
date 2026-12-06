import { useEffect,useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveProfile } from '../models/userModel';
import { useAuth } from '../controllers/useAuth';
import '../styles/profile.css';
import {getApplications} from '../models/applicationModel';
import {usePeriod,signature,loanSchedule,isLoanActive,isPickupPending} from '../controllers/usePeriod';
import ScheduleHours from '../components/ScheduleHours';
import { ReturnNoticeDetails, useReturnNotices } from '../components/ReturnNotices';

export default function Profile() {
  const { profile, user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const {notices}=useReturnNotices();
  const [name, setName] = useState(profile?.name || user?.displayName || '');
  const [studentNumber, setStudentNumber] = useState(profile?.studentNumber || '');
  const [scholarshipType, setScholarshipType] = useState(profile?.scholarshipType || '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const isStudent = !profile || profile.role === 'student';
  const isNew = isStudent && !profile?.scholarshipType;
  const locked = Boolean(profile?.scholarshipLocked);
  const [loans,setLoans]=useState([]);const {data:periodData}=usePeriod();const liveKey=signature(periodData);
  useEffect(()=>{if(!isStudent||isNew||!profile)return;let alive=true,version=0;async function load(){const n=++version;try{const rows=await getApplications();if(alive&&n===version)setLoans(rows);}catch{if(alive&&n===version)setLoans([]);}}load();const timer=setInterval(load,30000);window.addEventListener('focus',load);return()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',load);};},[isStudent,isNew,user?.uid,liveKey]);
  const loan=loans.find(isLoanActive)||loans.find(isPickupPending);
  const timing=periodData&&loanSchedule(loan,periodData.period,periodData.today);

  async function save(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await saveProfile({ name, studentNumber, scholarshipType: locked ? profile.scholarshipType : scholarshipType });
      await refreshProfile();
      navigate(isNew ? '/app/new' : '/app');
    } catch (result) { setError(result.message); }
    finally { setLoading(false); }
  }

  const scholarshipLabel = profile?.scholarshipType === 'scholarship'
    ? 'Con beca socioeconómica vigente' : 'Sin beca socioeconómica';

  return <div className="form-screen profile-form">
    <h1>{isNew ? 'Completa tu perfil' : 'Mi perfil'}</h1>
    <p className="secondary-text">{isNew
      ? 'Indica tu condición de beca para continuar con la solicitud de préstamo.'
      : 'Consulta y actualiza tus datos personales.'}</p>
    <form className="simple-form" onSubmit={save}>
      <label>Nombre completo<input value={name} onChange={event => setName(event.target.value)} required /></label>
      <div className="profile-email-block">
        <span className="profile-email-label">Correo electrónico de acceso</span>
        <p className="profile-email-value">{user?.email || ''}</p>
      </div>
      <label>Carné universitario (opcional)<input value={studentNumber} onChange={event => setStudentNumber(event.target.value)} /></label>
      {isStudent && (locked
        ? <div className="profile-scholarship-locked">
            <p className="profile-email-label">Condición de beca</p>
            <p>{scholarshipLabel}</p>
            <p className="note">No puedes modificar esta condición mientras tengas una solicitud o préstamo en curso.</p>
          </div>
        : <fieldset className="scholarship-fieldset">
            <legend>¿Cuentas con beca socioeconómica?</legend>
            <div className="scholarship-options">
              <label className={scholarshipType === 'scholarship' ? 'chosen' : ''}>
                <input type="radio" name="scholarshipType" value="scholarship" checked={scholarshipType === 'scholarship'} onChange={() => setScholarshipType('scholarship')} required />
                <span>Con beca vigente</span>
              </label>
              <label className={scholarshipType === 'nonScholarship' ? 'chosen' : ''}>
                <input type="radio" name="scholarshipType" value="nonScholarship" checked={scholarshipType === 'nonScholarship'} onChange={() => setScholarshipType('nonScholarship')} required />
                <span>Sin beca socioeconómica</span>
              </label>
            </div>
            <p className="note">Una vez enviada la solicitud, esta condición quedará registrada hasta que finalice el trámite.</p>
          </fieldset>)}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary-button" disabled={loading}>{loading ? 'Guardando...' : isNew ? 'Continuar' : 'Guardar cambios'}</button>
    </form>
    {isStudent&&!isNew&&notices.length>0&&<ReturnNoticeDetails/>}
    {isStudent&&timing&&!notices.length&&<ScheduleHours title={timing.mode==='returns'?'Horarios de devolución':'Horarios de entrega'} schedule={timing.schedule} academicTerm={timing.academicTerm}/>}
    {isStudent&&!isNew&&timing?.mode==='returns'&&!notices.length&&<ReturnNoticeDetails showError/>}
  </div>;
}
