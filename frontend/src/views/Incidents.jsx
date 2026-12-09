import { useEffect, useState } from 'react';

import {
  getIncidents,
  reportIncident,
  resolveIncident,
  updateTechnicalIncident,
  getReplacementEquipment
} from '../models/portalModel';

import { useAuth } from '../controllers/useAuth';

import '../styles/loan.css';
import '../styles/document-validation.css';
import '../styles/periods.css';

const subjects = {
  application: 'Solicitud',
  documents: 'Documentación',
  equipment: 'Equipo recibido',
  access: 'Acceso a la plataforma',
  other: 'Otro problema'
};

const statuses = {
  open: 'Pendiente de atención',
  diagnosed: 'Diagnosticado',
  awaiting_reception: 'Pendiente de recepción',
  in_repair: 'En reparación',
  awaiting_pickup: 'Pendiente de entrega',
  resolved: 'Resuelto'
};

const actionLabels = {
  diagnose: 'Registrar diagnóstico',
  remote_resolution: 'Resolver sin recibir equipo',
  request_reception: 'Solicitar recepción',
  receive: 'Recibir equipo',
  repair: 'Registrar reparación',
  replace: 'Sustituir computadora',
  pickup: 'Entregar computadora'
};

function dateLabel(item) {
  const seconds =
    item.createdAt?.seconds ??
    item.createdAt?._seconds;

  return seconds
    ? new Date(seconds * 1000).toLocaleDateString('es-CR')
    : '';
}

export default function Incidents() {

  const { profile } = useAuth();
  const role = profile?.role;

  const student = role === 'student';
  const technical = ['technician', 'administrator'].includes(role);
  const delivery = ['delivery', 'administrator'].includes(role);

  const [records, setRecords] = useState([]);
  const [type, setType] = useState('equipment');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState('');
  const [detail, setDetail] = useState('');
  const [equipment, setEquipment] = useState([]);
  const [replacement, setReplacement] = useState('');
  const [loadingEquipment, setLoadingEquipment] = useState(false);

  async function load() {
    setRecords(await getIncidents());
  }

  useEffect(() => {
    if (!role) return;

    load().catch(e => setError(e.message));
  }, [role]);

  async function create(event) {
    event.preventDefault();

    setBusy(true);
    setError('');
    setMessage('');

    try {
      await reportIncident({ type, description });

      setDescription('');
      setMessage('Reporte registrado correctamente.');

      await load();

    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function resolve(id) {
    if (!window.confirm('¿Deseas resolver este reporte?')) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      await resolveIncident(id);
      await load();
      setMessage('Reporte resuelto correctamente.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function selectAction(record, nextAction) {
    setSelected(record);
    setAction(nextAction);
    setDetail('');
    setReplacement('');
    setEquipment([]);
    setError('');
    setMessage('');

    if (nextAction === 'replace') {
      setLoadingEquipment(true);

      try {
        setEquipment(
          await getReplacementEquipment(record.id)
        );
      } catch (e) {
        setError(e.message);
      } finally {
        setLoadingEquipment(false);
      }
    }
  }

  async function submitAction(event) {
    event.preventDefault();

    if (!selected || busy) return;

    if (detail.trim().length < 10) {
      setError('Describe la operación con al menos 10 caracteres.');
      return;
    }

    if (action === 'replace' && !replacement) {
      setError('Selecciona una computadora.');
      return;
    }

    if (!window.confirm('¿Confirmas esta operación?')) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      await updateTechnicalIncident(selected.id, {
        action,
        diagnosis: detail,
        replacementAssetCode: replacement
      });

      setSelected(null);
      setAction('');
      setDetail('');
      setReplacement('');

      setMessage('Operación registrada correctamente.');

      await load();

    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function availableActions(item) {
    if (item.type !== 'equipment' || !item.applicationId) {
      return [];
    }

    const actions = [];

    if (technical && item.status === 'open') {
      actions.push('diagnose');
    }

    if (technical && item.status === 'diagnosed') {
      actions.push(
        'diagnose',
        'remote_resolution',
        'request_reception'
      );
    }

    if (delivery && item.status === 'awaiting_reception') {
      actions.push('receive');
    }

    if (technical && item.status === 'in_repair') {
      actions.push('repair', 'replace');
    }

    if (delivery && item.status === 'awaiting_pickup') {
      actions.push('pickup');
    }

    return actions;
  }

  return (
    <div className="loan-flow student-space">

      <p className="micro">AYUDA Y SOPORTE</p>

      <h1>
        {student ? 'Reportar fallas' : 'Gestión de incidencias'}
      </h1>

      <p className="secondary-text">
        {student
          ? 'Reporta un problema y consulta su seguimiento.'
          : 'Consulta y registra la atención de las incidencias.'}
      </p>

      {error && (
        <p className="error" role="alert">{error}</p>
      )}

      {message && (
        <p className="operation-success" role="status">
          {message}
        </p>
      )}

      {student && (
        <form
          className="operation-form"
          onSubmit={create}
        >

          <h2>Nuevo reporte</h2>

          <label htmlFor="incident-type">Asunto</label>

          <select
            id="incident-type"
            value={type}
            onChange={e => setType(e.target.value)}
          >
            {Object.entries(subjects).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <label htmlFor="incident-description">
            Descripción
          </label>

          <textarea
            id="incident-description"
            rows={4}
            required
            minLength={10}
            maxLength={1000}
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Describe el problema que presenta tu equipo..."
          />

          <div className="operation-actions">
            <button
              type="submit"
              className="operation-button"
              disabled={busy || description.trim().length < 10}
            >
              Enviar reporte
            </button>
          </div>

        </form>
      )}

      <div className="space-history">

        <h2>
          {student ? 'Mis reportes' : 'Reportes recibidos'}
        </h2>

        {!records.length && (
          <p className="note">
            No hay reportes registrados.
          </p>
        )}

        {records.map(item => (
          <section
            className="review-decision"
            key={item.id}
          >

            <h2>{subjects[item.type] || 'Problema'}</h2>

            <p className="secondary-text">
              {!student && `${item.studentName || 'Estudiante'} · `}
              {dateLabel(item)}
            </p>

            <span className={
              item.status === 'resolved'
                ? 'operation-completed'
                : 'operation-pending'
            }>
              {statuses[item.status] || item.status}
            </span>

            {item.assetCode && (
              <p><strong>Equipo:</strong> {item.assetCode}</p>
            )}

            <p>
              <strong>Descripción:</strong> {item.description}
            </p>

            {item.diagnosis && (
              <p>
                <strong>Diagnóstico:</strong> {item.diagnosis}
              </p>
            )}

            {item.receptionReason && (
              <p>
                <strong>Motivo de recepción:</strong> {item.receptionReason}
              </p>
            )}

            {item.receptionNotes && (
              <p>
                <strong>Recepción:</strong> {item.receptionNotes}
              </p>
            )}

            {item.resolution && (
              <p>
                <strong>Solución:</strong> {item.resolution}
              </p>
            )}

            {item.replacementAssetCode && (
              <p>
                <strong>Equipo sustituto:</strong> {item.replacementAssetCode}
              </p>
            )}

            <div className="operation-actions">

              {availableActions(item).map(nextAction => (
                <button
                  key={nextAction}
                  type="button"
                  className="operation-button"
                  disabled={busy || loadingEquipment}
                  onClick={() => selectAction(item, nextAction)}
                >
                  {actionLabels[nextAction]}
                </button>
              ))}

              {['administrator', 'supervisor', 'technician'].includes(role) &&
                item.status !== 'resolved' &&
                !(item.type === 'equipment' && item.applicationId) && (
                  <button
                    type="button"
                    className="operation-button"
                    disabled={busy}
                    onClick={() => resolve(item.id)}
                  >
                    Marcar como resuelto
                  </button>
                )}

            </div>

          </section>
        ))}

      </div>

      {selected && (
        <form
          className="operation-form"
          onSubmit={submitAction}
        >

          <h2>{actionLabels[action]}</h2>

          <p>
            <strong>Equipo:</strong> {selected.assetCode}
          </p>

          {action === 'replace' && (
            <>
              <label htmlFor="replacement-equipment">
                Computadora de sustitución
              </label>

              <select
                id="replacement-equipment"
                required
                disabled={busy || loadingEquipment}
                value={replacement}
                onChange={e => setReplacement(e.target.value)}
              >
                <option value="">Selecciona una computadora</option>

                {equipment.map(item => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.assetCode} - {item.brand} {item.model}
                  </option>
                ))}
              </select>

              {loadingEquipment && (
                <p>Consultando equipos disponibles...</p>
              )}

              {!loadingEquipment && !equipment.length && (
                <p className="note">
                  No hay computadoras disponibles para sustituir el equipo.
                </p>
              )}

            </>
          )}

          <label htmlFor="technical-detail">
            Detalle de la operación
          </label>

          <textarea
            id="technical-detail"
            rows={4}
            required
            minLength={10}
            maxLength={1000}
            value={detail}
            disabled={busy}
            onChange={e => setDetail(e.target.value)}
            placeholder="Describe el procedimiento realizado..."
          />

          <div className="operation-actions">

            <button
              type="button"
              className="operation-cancel"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="operation-button"
              disabled={
                busy ||
                detail.trim().length < 10 ||
                (action === 'replace' && !replacement)
              }
            >
              {busy ? 'Registrando...' : 'Confirmar operación'}
            </button>

          </div>

        </form>
      )}

    </div>
  );
}