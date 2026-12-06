import { useAuth } from '../controllers/useAuth';
import StudentSummary from './StudentSummary';
import Periods from './Periods';
import StaffWork from './StaffWork';
import '../styles/administration.css';
export default function Dashboard(){const {profile}=useAuth();if(profile?.role==='student')return <StudentSummary profile={profile}/>;return <section className="dashboard-content"><h1>Hola, {profile?.name?.trim().split(/\s+/)[0]||'usuario'}</h1><p className="secondary-text">{profile?.role==='administrator'?'Organiza las convocatorias de préstamo y coordina el personal de las sedes participantes.':'Consulta tus asignaciones y las actividades correspondientes a tu sede de trabajo.'}</p>{profile?.role==='administrator'?<Periods/>:<StaffWork/>}</section>;}
