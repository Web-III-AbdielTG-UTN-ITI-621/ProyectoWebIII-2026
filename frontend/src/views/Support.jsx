import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../controllers/useAuth';
import {
  getSupportTickets,
  getSupportTicket,
  createSupportTicket,
  sendSupportMessage,
  claimSupportTicket,
  resolveSupportTicket,
  getSupportRecipients
} from '../models/supportModel';
import SupportImage from '../components/SupportImage';
import '../styles/support.css';

const categories = {
  application: 'Solicitud',
  documents: 'Documentación',
  equipment: 'Equipo',
  access: 'Acceso',
  other: 'Consulta general'
};

const states = {
  open: 'Pendiente de atención',
  active: 'En atención',
  resolved: 'Resuelto'
};

const roleLabels = {
  student: 'Estudiante',
  supervisor: 'Supervisor',
  technician: 'Técnico',
  delivery: 'Encargado de entregas',
  administrator: 'Administrador'
};

function formatTime(value) {
  const seconds = value?.seconds ?? value?._seconds;

  return seconds
    ? new Date(seconds * 1000).toLocaleString('es-CR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Reciente';
}

function attachmentError(file) {
  if (!file) return '';

  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return 'Seleccioná una imagen JPG, PNG o WebP.';
  }

  if (file.size > 5 * 1024 * 1024) {
    return 'La imagen no puede superar 5 MB.';
  }

  return '';
}

function ImagePicker({ file, onChange, disabled }) {
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }

    const url = URL.createObjectURL(file);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="support-image-picker">
      <label className="support-attach-button">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={disabled}
          onChange={event => {
            onChange(event.target.files?.[0] || null);
            event.target.value = '';
          }}
        />

        <span aria-hidden="true">＋</span>
        Adjuntar imagen
      </label>

      {file && (
        <div className="support-file-selected">
          {preview && (
            <img
              src={preview}
              alt="Vista previa de imagen"
            />
          )}

          <span>{file.name}</span>

          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={disabled}
            aria-label="Quitar imagen"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default function Support() {
  const { profile, user } = useAuth();

  const student = profile?.role === 'student';
  const admin = profile?.role === 'administrator';
  const canCreate = student || admin;

  const [recipients, setRecipients] = useState([]);
  const [recipientRole, setRecipientRole] = useState(
    student ? 'general' : 'administrator'
  );
  const [recipientId, setRecipientId] = useState('');

  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [conversation, setConversation] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [category, setCategory] = useState('other');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const [newFile, setNewFile] = useState(null);
  const [message, setMessage] = useState('');
  const [messageFile, setMessageFile] = useState(null);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const currentId = useRef('');
  const threadRef = useRef(null);

  useEffect(() => {
    if (!canCreate) return;

    let active = true;

    getSupportRecipients()
      .then(result => {
        if (active) setRecipients(result);
      })
      .catch(result => {
        if (active) setError(result.message);
      });

    return () => {
      active = false;
    };
  }, [canCreate, user?.uid, profile?.role]);

  useEffect(() => {
    setRecipientRole(student ? 'general' : 'administrator');
    setRecipientId('');
  }, [student]);

  async function reloadTickets(preferred) {
    const result = await getSupportTickets();

    setTickets(result);

    const id = preferred || currentId.current;

    if (id && result.some(ticket => ticket.id === id)) {
      setSelectedId(id);
    } else {
      setSelectedId(result[0]?.id || '');
    }
  }

  useEffect(() => {
    let active = true;

    getSupportTickets()
      .then(result => {
        if (!active) return;

        setTickets(result);
        setSelectedId(result[0]?.id || '');
      })
      .catch(result => {
        if (active) setError(result.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      reloadTickets().catch(() => {});
    }, 25000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    currentId.current = selectedId;

    if (!selectedId) {
      setConversation(null);
      return undefined;
    }

    let active = true;

    async function refresh() {
      try {
        const detail = await getSupportTicket(selectedId);

        if (active) {
          setConversation(detail);
        }
      } catch (result) {
        if (active) {
          setConversation(null);
          setError(result.message);
        }
      }
    }

    setConversation(null);
    refresh();

    const timer = setInterval(refresh, 15000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedId]);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop =
        threadRef.current.scrollHeight;
    }
  }, [conversation?.messages?.length]);

  async function create(event) {
    event.preventDefault();

    if (recipientRole !== 'general' && !recipientId) {
      setError('Seleccioná un destinatario.');
      return;
    }

    const imageError = attachmentError(newFile);

    if (imageError) {
      setError(imageError);
      return;
    }

    setBusy(true);
    setError('');

    try {
      const result = await createSupportTicket(
        {
          category,
          subject,
          description,
          recipientId:
            recipientRole === 'general' ? '' : recipientId
        },
        newFile
      );

      await reloadTickets(result.id);

      setShowCreate(false);
      setCategory('other');
      setSubject('');
      setDescription('');
      setNewFile(null);
      setRecipientId('');
      setRecipientRole(
        student ? 'general' : 'administrator'
      );
    } catch (result) {
      setError(result.message);
    } finally {
      setBusy(false);
    }
  }

  async function send(event) {
    event.preventDefault();

    const imageError = attachmentError(messageFile);

    if (imageError) {
      setError(imageError);
      return;
    }

    if ((!message.trim() && !messageFile) || !selectedId) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      await sendSupportMessage(
        selectedId,
        message,
        messageFile
      );

      setMessage('');
      setMessageFile(null);

      setConversation(
        await getSupportTicket(selectedId)
      );

      await reloadTickets(selectedId);
    } catch (result) {
      setError(result.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateTicket(action) {
    if (!selectedId) return;

    setBusy(true);
    setError('');

    try {
      if (action === 'claim') {
        await claimSupportTicket(selectedId);
      } else {
        await resolveSupportTicket(selectedId);
      }

      setConversation(
        await getSupportTicket(selectedId)
      );

      await reloadTickets(selectedId);
    } catch (result) {
      setError(result.message);
    } finally {
      setBusy(false);
    }
  }

  const ticket =
    conversation?.ticket?.id === selectedId
      ? conversation.ticket
      : null;

  const isSender = ticket?.userId === user?.uid;
  const assignedToMe = ticket?.assignedTo === user?.uid;
  const isRecipient = ticket?.recipientId === user?.uid;

  const canReply =
    ticket &&
    ticket.status !== 'resolved' &&
    (ticket.recipientId
      ? isSender || isRecipient
      : isSender || admin || assignedToMe);

  const canClaim =
    ticket &&
    ticket.status !== 'resolved' &&
    !ticket.recipientId &&
    !ticket.assignedTo &&
    (admin || profile?.role === 'supervisor');

  const canResolve =
    ticket &&
    ticket.status !== 'resolved' &&
    (ticket.recipientId
      ? isRecipient
      : admin || assignedToMe);

  return (
    <div className="support-page">

      <header className="support-heading">
        <h1>Ayuda y soporte</h1>

        <p className="secondary-text">
          {student
            ? 'Comunicáte con el personal de ApoyoTec.'
            : 'Consultá y atendé tus conversaciones.'}
        </p>

        {canCreate && (
          <button
            type="button"
            className="primary-button support-new"
            disabled={busy}
            onClick={() => {
              setShowCreate(value => !value);
              setError('');
            }}
          >
            {showCreate ? 'Cancelar' : 'Nuevo mensaje'}
          </button>
        )}
      </header>

      {showCreate && canCreate && (
        <form
          onSubmit={create}
          className="support-create"
        >
          <h2>Nueva conversación</h2>

          <label>
            Enviar a

            <select
              value={recipientRole}
              onChange={event => {
                setRecipientRole(event.target.value);
                setRecipientId('');
              }}
            >
              {student && (
                <>
                  <option value="general">
                    Consulta general
                  </option>

                  <option value="supervisor">
                    Supervisor
                  </option>

                  <option value="technician">
                    Técnico
                  </option>

                  <option value="delivery">
                    Encargado de entregas
                  </option>
                </>
              )}

              {admin && (
                <option value="administrator">
                  Administrador
                </option>
              )}
            </select>
          </label>

          {recipientRole !== 'general' && (
            <label>
              Destinatario

              <select
                required
                value={recipientId}
                onChange={event =>
                  setRecipientId(event.target.value)
                }
              >
                <option value="">
                  Seleccioná una persona
                </option>

                {recipients
                  .filter(item => item.role === recipientRole)
                  .map(item => (
                    <option
                      key={item.id}
                      value={item.id}
                    >
                      {item.name}
                    </option>
                  ))}
              </select>
            </label>
          )}

          <label>
            Tipo de consulta

            <select
              value={category}
              onChange={event =>
                setCategory(event.target.value)
              }
            >
              {Object.entries(categories).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
          </label>

          <label>
            Asunto

            <input
              required
              minLength={4}
              maxLength={100}
              value={subject}
              onChange={event =>
                setSubject(event.target.value)
              }
              placeholder="Escribí un asunto breve"
            />
          </label>

          <label>
            Descripción

            <textarea
              required
              minLength={10}
              maxLength={1200}
              rows={4}
              value={description}
              onChange={event =>
                setDescription(event.target.value)
              }
              placeholder="Explicá qué sucede..."
            />
          </label>

          <ImagePicker
            file={newFile}
            onChange={setNewFile}
            disabled={busy}
          />

          <button
            type="submit"
            className="primary-button"
            disabled={
              busy ||
              subject.trim().length < 4 ||
              description.trim().length < 10 ||
              (recipientRole !== 'general' && !recipientId)
            }
          >
            {busy ? 'Enviando...' : 'Enviar mensaje'}
          </button>
        </form>
      )}

      {error && (
        <p role="alert" className="error support-error">
          {error}
        </p>
      )}

      <div className="support-workspace">

        <section
          className="support-inbox"
          aria-label="Conversaciones"
        >
          <h2>Mis conversaciones</h2>

          {loading && (
            <p className="note">
              Cargando conversaciones...
            </p>
          )}

          {!loading && !tickets.length && (
            <p className="support-empty">
              {canCreate
                ? 'Aún no tenés conversaciones. Podés crear una cuando lo necesités.'
                : 'No hay conversaciones por atender.'}
            </p>
          )}

          {tickets.map(item => (
            <button
              type="button"
              key={item.id}
              disabled={busy}
              className={`support-ticket${
                selectedId === item.id ? ' is-active' : ''
              }`}
              onClick={() => {
                if (selectedId !== item.id) {
                  setConversation(null);
                  setSelectedId(item.id);
                  setMessage('');
                  setMessageFile(null);
                }

                setError('');
              }}
            >
              <span className="support-ticket-top">
                <strong>{item.subject}</strong>

                <small>
                  {formatTime(
                    item.updatedAt || item.createdAt
                  )}
                </small>
              </span>

              <span className="support-subtitle">
                {item.userId === user?.uid
                  ? item.recipientName ||
                    item.assignedName ||
                    'Consulta general'
                  : item.studentName || 'Usuario'}
              </span>

              <span className="support-snippet">
                {item.lastMessage || 'Mensaje recibido'}
              </span>

              <span className="support-subtitle">
                {states[item.status] || 'En seguimiento'}
              </span>
            </button>
          ))}
        </section>

        <section
          className="support-conversation"
          aria-label="Conversación"
        >
          {!selectedId && (
            <p className="support-empty">
              Seleccioná una conversación para consultarla.
            </p>
          )}

          {selectedId && !ticket && !error && (
            <p className="note">
              Cargando conversación...
            </p>
          )}

          {ticket && (
            <>
              <div className="support-thread-heading">
                <div>
                  <p className="micro">
                    {categories[ticket.category] || 'CONSULTA'}
                  </p>

                  <h2>{ticket.subject}</h2>

                  <p>
                    {states[ticket.status] || 'En seguimiento'}
                  </p>
                </div>

                <div className="support-staff">
                  {!isSender ? (
                    <>
                      <strong>
                        {ticket.studentName || 'Usuario'}
                      </strong>

                      <small>
                        {roleLabels[
                          ticket.senderRole || 'student'
                        ] || 'Usuario'}
                      </small>
                    </>
                  ) : ticket.assignedName ? (
                    <>
                      <strong>
                        {ticket.assignedName}
                      </strong>

                      <small>
                        {ticket.recipientId
                          ? roleLabels[ticket.recipientRole] ||
                            'Personal de soporte'
                          : 'Personal de soporte'}
                      </small>
                    </>
                  ) : (
                    <span>Pendiente de atención</span>
                  )}
                </div>
              </div>

              <div
                className="support-thread"
                aria-live="polite"
                ref={threadRef}
              >
                {(conversation.messages || []).map(item => (
                  <article
                    key={item.id}
                    className={`support-bubble${
                      item.authorId === user?.uid
                        ? ' is-mine'
                        : ''
                    }`}
                  >
                    <div className="support-bubble-meta">
                      <strong>
                        {item.authorId === user?.uid
                          ? 'Vos'
                          : item.authorName ||
                            roleLabels[item.authorRole] ||
                            'Usuario'}
                      </strong>

                      <time>
                        {formatTime(item.createdAt)}
                      </time>
                    </div>

                    {item.text && <p>{item.text}</p>}

                    {item.hasImage && (
                      <SupportImage
                        ticketId={ticket.id}
                        messageId={item.id}
                      />
                    )}
                  </article>
                ))}
              </div>

              {(canClaim || canResolve) && (
                <div className="support-staff-actions">

                  {canClaim && (
                    <button
                      className="primary-button"
                      disabled={busy}
                      type="button"
                      onClick={() => updateTicket('claim')}
                    >
                      Atender reporte
                    </button>
                  )}

                  {canResolve && (
                    <button
                      className="support-text-button"
                      disabled={busy}
                      type="button"
                      onClick={() => updateTicket('resolve')}
                    >
                      Marcar como resuelto
                    </button>
                  )}

                </div>
              )}

              {canReply ? (
                <form
                  className="support-compose"
                  onSubmit={send}
                >
                  <label htmlFor="support-message-text">
                    Responder
                  </label>

                  <textarea
                    id="support-message-text"
                    rows={2}
                    maxLength={1200}
                    value={message}
                    onChange={event =>
                      setMessage(event.target.value)
                    }
                    placeholder="Escribí tu mensaje..."
                  />

                  <div className="support-compose-actions">
                    <ImagePicker
                      file={messageFile}
                      onChange={setMessageFile}
                      disabled={busy}
                    />

                    <button
                      type="submit"
                      className="primary-button"
                      disabled={
                        busy ||
                        (!message.trim() && !messageFile)
                      }
                    >
                      {busy
                        ? 'Enviando...'
                        : 'Enviar mensaje'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="support-closed">
                  {ticket.status === 'resolved'
                    ? 'Esta conversación se encuentra resuelta.'
                    : canClaim
                      ? 'Seleccioná «Atender reporte» para responder.'
                      : 'No tenés permiso para responder esta conversación.'}
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}