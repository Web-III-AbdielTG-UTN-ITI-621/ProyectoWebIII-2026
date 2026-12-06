import { useEffect, useState } from 'react';
import { loadSupportImage } from '../models/supportModel';

export default function SupportImage({ ticketId, messageId }) {
  const [source, setSource] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let url = '';
    setSource('');
    setError(false);
    loadSupportImage(ticketId, messageId)
      .then(result => {
        if (!active) { URL.revokeObjectURL(result); return; }
        url = result;
        setSource(result);
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [ticketId, messageId]);

  if (error) return <p className="support-attachment-note">No se pudo mostrar la imagen.</p>;
  if (!source) return <p className="support-attachment-note">Cargando imagen...</p>;
  return <a href={source} target="_blank" rel="noreferrer" className="support-image-link" aria-label="Abrir imagen adjunta">
    <img className="support-message-image" src={source} alt="Imagen adjunta al mensaje" />
  </a>;
}
