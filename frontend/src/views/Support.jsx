import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../controllers/useAuth';
import { getSupportTickets, getSupportTicket, createSupportTicket, sendSupportMessage, claimSupportTicket, resolveSupportTicket } from '../models/supportModel';
import SupportImage from '../components/SupportImage';
import '../styles/support.css';
const categories = { application: 'Solicitud', documents: 'Documentación', equipment: 'Equipo', access: 'Acceso', other: 'Consulta general' };
const states = { open: 'Pendiente de atención', active: 'En atención', resolved: 'Resuelto' };
function formatTime(value) {
  const seconds = value?.seconds ?? value?._seconds;
  return seconds ? new Date(seconds * 1000).toLocaleString('es-CR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Reciente';
}
function attachmentError(file) {
  if (!file) return '';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return 'Seleccioná una imagen JPG, PNG o WebP.';
  if (file.size > 5 * 1024 * 1024) return 'La imagen no puede superar 5 MB.';
  return '';
}
function ImagePicker({ file, onChange, disabled }) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <div className="support-image-picker">
    <label className="support-attach-button"><input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={event => { onChange(event.target.files?.[0] || null); event.target.value = ''; }} /><span aria-hidden="true">＋</span> Adjuntar imagen</label>
    {file && <div className="support-file-selected">{preview && <img src={preview} alt="Vista previa de imagen" />}<span>{file.name}</span><button type="button" onClick={() => onChange(null)} disabled={disabled} aria-label="Quitar imagen">×</button></div>}
  </div>;
}
export default function Support() {
  const { profile, user } = useAuth(); const student = profile?.role === 'student';
  const [tickets, setTickets] = useState([]); const [selectedId, setSelectedId] = useState(''); const [conversation, setConversation] = useState(null);
  const [showCreate, setShowCreate] = useState(false); const [category, setCategory] = useState('other'); const [subject, setSubject] = useState(''); const [description, setDescription] = useState('');
  const [newFile, setNewFile] = useState(null); const [message, setMessage] = useState(''); const [messageFile, setMessageFile] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true);
  const currentId = useRef(''); const threadRef = useRef(null);
  async function reloadTickets(preferred) {
    const result = await getSupportTickets(); setTickets(result); const id = preferred || currentId.current;
    if (id && result.some(ticket => ticket.id === id)) setSelectedId(id); else setSelectedId(result[0]?.id || '');
  }
  useEffect(() => {
    let active = true;
    getSupportTickets().then(result => { if (!active) return; setTickets(result); setSelectedId(result[0]?.id || ''); }).catch(result => { if (active) setError(result.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => { const timer = setInterval(() => { getSupportTickets().then(setTickets).catch(() => {}); }, 25000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    currentId.current = selectedId; if (!selectedId) { setConversation(null); return undefined; } let active = true;
    async function refresh() { try { const detail = await getSupportTicket(selectedId); if (active) setConversation(detail); } catch (result) { if (active) setError(result.message); } }
    setConversation(null); refresh(); const timer = setInterval(refresh, 15000); return () => { active = false; clearInterval(timer); };
  }, [selectedId]);
  useEffect(() => { if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight; }, [conversation?.messages?.length]);
  async function create(event) {
    event.preventDefault(); const imageError = attachmentError(newFile); if (imageError) { setError(imageError); return; } setBusy(true); setError('');
    try { const result = await createSupportTicket({ category, subject, description }, newFile); await reloadTickets(result.id); setShowCreate(false); setCategory('other'); setSubject(''); setDescription(''); setNewFile(null); } catch (result) { setError(result.message); } finally { setBusy(false); }
  }
  async function send(event) {
    event.preventDefault(); const imageError = attachmentError(messageFile); if (imageError) { setError(imageError); return; } if ((!message.trim() && !messageFile) || !selectedId) return; setBusy(true); setError('');
    try { await sendSupportMessage(selectedId, message, messageFile); setMessage(''); setMessageFile(null); setConversation(await getSupportTicket(selectedId)); await reloadTickets(selectedId); } catch (result) { setError(result.message); } finally { setBusy(false); }
  }
  async function updateTicket(action) {
    if (!selectedId) return; setBusy(true); setError('');
    try { if (action === 'claim') await claimSupportTicket(selectedId); else await resolveSupportTicket(selectedId); setConversation(await getSupportTicket(selectedId)); await reloadTickets(selectedId); } catch (result) { setError(result.message); } finally { setBusy(false); }
  }
  const ticket = conversation?.ticket; const assignedToMe = !student && ticket?.assignedTo === user?.uid;
  const canReply = ticket && ticket.status !== 'resolved' && (student || profile?.role === 'administrator' || assignedToMe);
  return <div className="support-page">
    <header className="support-heading">
      <h1>Ayuda y soporte</h1><p className="secondary-text">{student ? 'Contanos qué necesitás. Un supervisor responderá tu consulta.' : 'Consultá los reportes recibidos y atendé las conversaciones.'}</p>
      {student && <button type="button" className="primary-button support-new" onClick={() => { setShowCreate(value => !value); setError(''); }}>{showCreate ? 'Cancelar' : 'Nuevo reporte'}</button>}
    </header>
    {showCreate && student && <form onSubmit={create} className="support-create">
      <h2>¿En qué podemos ayudarte?</h2><label>Tipo de consulta<select value={category} onChange={event => setCategory(event.target.value)}>{Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Asunto<input required minLength={4} maxLength={100} value={subject} onChange={event => setSubject(event.target.value)} placeholder="Escribí un asunto breve" /></label>
      <label>Descripción<textarea required minLength={10} maxLength={1200} rows={4} value={description} onChange={event => setDescription(event.target.value)} placeholder="Explicá qué sucede..." /></label>
      <ImagePicker file={newFile} onChange={setNewFile} disabled={busy}/><button className="primary-button" disabled={busy || subject.trim().length < 4 || description.trim().length < 10}>{busy ? 'Enviando...' : 'Enviar reporte'}</button>
    </form>}
    {error && <p role="alert" className="error support-error">{error}</p>}
    <div className="support-workspace">
      <section className="support-inbox" aria-label="Conversaciones"><h2>{student ? 'Mis conversaciones' : 'Bandeja de reportes'}</h2>
        {loading && <p className="note">Cargando reportes...</p>}{!loading && !tickets.length && <p className="support-empty">{student ? 'Aún no tenés reportes. Podés crear uno cuando lo necesités.' : 'No hay reportes por atender.'}</p>}
        {tickets.map(item => <button type="button" key={item.id} className={`support-ticket${selectedId === item.id ? ' is-active' : ''}`} onClick={() => { setSelectedId(item.id); setError(''); }}><span className="support-ticket-top"><strong>{item.subject}</strong><small>{formatTime(item.updatedAt || item.createdAt)}</small></span>{!student && <span className="support-subtitle">{item.studentName || 'Estudiante'}</span>}<span className="support-snippet">{item.lastMessage || 'Reporte recibido'}</span><span className="support-subtitle">{states[item.status] || 'En seguimiento'}{student && item.assignedName ? ` · ${item.assignedName}` : ''}</span></button>)}
      </section>
      <section className="support-conversation" aria-label="Conversación del reporte">
        {!selectedId && <p className="support-empty">Seleccioná una conversación para consultarla.</p>}{selectedId && !conversation && <p className="note">Cargando conversación...</p>}
        {ticket && <>
          <div className="support-thread-heading"><div><p className="micro">{categories[ticket.category] || 'CONSULTA'}</p><h2>{ticket.subject}</h2><p>{states[ticket.status] || 'En seguimiento'}</p></div><div className="support-staff">{ticket.assignedName ? <><strong>{ticket.assignedName}</strong><small>Supervisión</small></> : <span>Pendiente de supervisor</span>}</div></div>
          <div className="support-thread" aria-live="polite" ref={threadRef}>{(conversation.messages || []).map(item => <article className={`support-bubble${item.authorId === user?.uid ? ' is-mine' : ''}`} key={item.id}><div className="support-bubble-meta"><strong>{item.authorId === user?.uid ? 'Vos' : item.authorName || (item.authorRole === 'student' ? 'Estudiante' : 'Supervisión')}</strong><time>{formatTime(item.createdAt)}</time></div>{item.text && <p>{item.text}</p>}{item.hasImage && <SupportImage ticketId={ticket.id} messageId={item.id}/>}</article>)}</div>
          {!student && ticket.status !== 'resolved' && <div className="support-staff-actions">{!ticket.assignedTo && <button className="primary-button" disabled={busy} type="button" onClick={() => updateTicket('claim')}>Atender reporte</button>}{(assignedToMe || profile?.role === 'administrator') && <button className="support-text-button" type="button" disabled={busy} onClick={() => updateTicket('resolve')}>Marcar como resuelto</button>}</div>}
          {canReply ? <form className="support-compose" onSubmit={send}><label htmlFor="support-message-text">Responder</label><textarea id="support-message-text" rows={2} maxLength={1200} value={message} onChange={event => setMessage(event.target.value)} placeholder="Escribí tu mensaje..." /><div className="support-compose-actions"><ImagePicker file={messageFile} onChange={setMessageFile} disabled={busy}/><button className="primary-button" disabled={busy || (!message.trim() && !messageFile)}>{busy ? 'Enviando...' : 'Enviar mensaje'}</button></div></form> : <p className="support-closed">{ticket.status === 'resolved' ? 'Este reporte se encuentra resuelto.' : 'Seleccioná «Atender reporte» para responder.'}</p>}
        </>}
      </section>
    </div>
  </div>;
}
