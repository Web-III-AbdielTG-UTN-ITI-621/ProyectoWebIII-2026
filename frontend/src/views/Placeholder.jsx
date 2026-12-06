import { useAuth } from '../controllers/useAuth';

export default function Placeholder({ title, description }) {
  const { profile } = useAuth();
  return <><p className="micro">APOYOTEC · {profile?.role?.toUpperCase()}</p>
    <h1>{title}</h1><p className="secondary-text">{description}</p>
    <div className="info-row"><span>Implementación</span><strong>Prevista para la siguiente etapa</strong></div>
  </>;
}
