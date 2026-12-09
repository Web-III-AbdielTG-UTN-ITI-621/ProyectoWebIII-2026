import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import {
  getApplications,
  getDocuments,
  viewDocument,
  reviewApplication,
  getAvailableEquipment
} from '../models/applicationModel';

import { allowCorrection } from '../models/portalModel';
import { requiredDocuments, applicationStatus } from '../models/loanLabels';
import { campusLabel } from '../models/campusCatalog';

import '../styles/loan.css';
import '../styles/document-validation.css';

const stamp = v => typeof v === 'number'
  ? v
  : (v?.seconds ?? v?._seconds ?? 0) * 1000
    + (v?.nanoseconds ?? v?._nanoseconds ?? 0) / 1e6;

function recent(records, type) {
  return records
    .filter(item => item.type === type)
    .sort((a, b) =>
      stamp(b.createdAt) - stamp(a.createdAt)
      || String(b.id).localeCompare(String(a.id))
    )[0];
}

const validationLabel = record =>
  record?.validation?.status === 'validated'
    ? 'Validado automáticamente'
    : record?.validation?.status === 'manual_review'
      ? 'Revisión manual'
      : 'Sin validación automática';

export default function ReviewApplication() {

  const { id } = useParams();

  const [application, setApplication] = useState(null);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [equipment, setEquipment] = useState([]);
  const [assetCode, setAssetCode] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [equipmentError, setEquipmentError] = useState('');
  const [loadingEquipment, setLoadingEquipment] = useState(false);

  async function load() {
    const [applications, documents] = await Promise.all([
      getApplications(),
      getDocuments(id)
    ]);

    setApplication(
      applications.find(item => item.id === id) || null
    );

    setRecords(documents);
  }

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');
    setMessage('');
    setAssetCode('');
    setReason('');
    setApplication(null);
    setRecords([]);

    Promise.all([
      getApplications(),
      getDocuments(id)
    ])
      .then(([applications, documents]) => {
        if (!active) return;

        setApplication(
          applications.find(item => item.id === id) || null
        );

        setRecords(documents);
      })
      .catch(e => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let active = true;

    setEquipment([]);
    setEquipmentError('');
    setAssetCode('');

    if (application?.status !== 'pending_review') {
      setLoadingEquipment(false);
      return;
    }

    setLoadingEquipment(true);

    getAvailableEquipment()
      .then(data => {
        if (!active) return;

        const items = Array.isArray(data)
          ? data
          : data.inventory || data.equipment || data.items;

        if (!Array.isArray(items)) {
          throw new Error('No se pudo interpretar el inventario.');
        }

        const available = items.filter(item =>
          item.status === 'available' &&
          item.enabledForLoan !== false &&
          !item.currentLoanId &&
          item.campus === application.academicCampus &&
          ['good', 'excellent', 'fair'].includes(item.condition) &&
          item.accessories?.charger
        );

        setEquipment(available);
      })
      .catch(e => {
        if (active) setEquipmentError(e.message);
      })
      .finally(() => {
        if (active) setLoadingEquipment(false);
      });

    return () => {
      active = false;
    };

  }, [application?.id, application?.status, application?.academicCampus]);

  async function open(documentId) {
    try {
      await viewDocument(documentId);
    } catch (e) {
      setError(e.message);
    }
  }

  async function setCorrection(type, enabled) {
    setBusy(type);
    setError('');

    try {
      await allowCorrection(id, type, enabled);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function handleReview(decision) {

    setError('');
    setMessage('');

    if (decision === 'approved' && !assetCode) {
      setError('Selecciona una computadora.');
      return;
    }

    if (
      decision === 'approved' &&
      application?.correctionTypes?.length
    ) {
      setError('La solicitud tiene correcciones pendientes.');
      return;
    }

    if (
      decision === 'rejected' &&
      reason.trim().length < 10
    ) {
      setError('Indica un motivo de rechazo de al menos 10 caracteres.');
      return;
    }

    const confirmed = window.confirm(
      decision === 'approved'
        ? '¿Deseas aprobar la solicitud y reservar el equipo?'
        : '¿Deseas rechazar esta solicitud?'
    );

    if (!confirmed) return;

    setBusy('review');

    try {

      await reviewApplication(id, {
        decision,
        assetCode,
        reason
      });

      setMessage(
        decision === 'approved'
          ? 'Solicitud aprobada y equipo reservado correctamente.'
          : 'Solicitud rechazada correctamente.'
      );

      setAssetCode('');
      setReason('');

      await load();

    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="loan-flow student-space">

      <Link
        className="simple-link"
        to="/app/applications"
      >
        Volver a solicitudes
      </Link>

      <p className="micro mt-4">REVISIÓN</p>

      <h1>Expediente</h1>

      {loading && (
        <p className="note">Consultando...</p>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="note">
          {message}
        </p>
      )}

      {!loading && !application && !error && (
        <p>No se encontró la solicitud.</p>
      )}

      {application && (
        <>

          <p className="secondary-text">
            {application.applicantName || 'Estudiante'}
            {' · '}
            {applicationStatus(application.status)}
            {application.academicTerm
              ? ` · ${application.academicTerm}`
              : ''}
          </p>

          {application.academicCampus && (
            <p className="note">
              Sede académica: {
                campusLabel(application.academicCampus)
              }
            </p>
          )}

          <div className="space-documents">

            {requiredDocuments(application.scholarshipType)
              .map(item => {

                const record = recent(records, item.type);

                const enabled = (
                  application.correctionTypes || []
                ).includes(item.type);

                const canOpen =
                  application.status === 'pending_review';

                return (
                  <div
                    className="document-validation-item"
                    key={item.type}
                  >

                    <div className="space-document">

                      <div className="space-document-name">

                        <span
                          className={`space-dot${record ? ' complete' : ''}`}
                        >
                          {record ? '✓' : ''}
                        </span>

                        <div>

                          <strong>{item.label}</strong>

                          <small>
                            {enabled
                              ? 'Corrección habilitada'
                              : record
                                ? validationLabel(record)
                                : 'Pendiente'}
                          </small>

                        </div>

                      </div>

                      <div className="space-document-actions">

                        {record && (
                          <button
                            type="button"
                            onClick={() => open(record.id)}
                          >
                            Abrir PDF
                          </button>
                        )}

                        {canOpen && (
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() =>
                              setCorrection(item.type, !enabled)
                            }
                          >
                            {enabled
                              ? 'Cerrar corrección'
                              : 'Habilitar corrección'}
                          </button>
                        )}

                      </div>

                    </div>

                    {record?.validation?.notes?.length > 0 && (
                      <p className="document-validation-note">
                        {record.validation.notes.join(' ')}
                      </p>
                    )}

                  </div>
                );
              })}

          </div>

          <p className="note">
            La validación automática no sustituye la revisión
            de firmas, justificación ni otros requisitos del préstamo.
          </p>

          {application.status === 'pending_review' && (

            <section className="review-decision">

              <h2>Resolución de solicitud</h2>

              <p className="secondary-text">
                Revisa los documentos antes de aprobar
                o rechazar la solicitud.
              </p>

              <label htmlFor="equipment-select">
                Computadora disponible
              </label>

              <select
                id="equipment-select"
                value={assetCode}
                disabled={Boolean(busy) || loadingEquipment}
                onChange={e => setAssetCode(e.target.value)}
              >

                <option value="">
                  Selecciona una computadora
                </option>

                {equipment.map(item => (
                  <option
                    key={item.id || item.assetCode}
                    value={item.assetCode}
                  >
                    {item.assetCode} - {item.brand} {item.model}
                  </option>
                ))}

              </select>

              {loadingEquipment && (
                <p className="note">
                  Consultando computadoras disponibles...
                </p>
              )}

              {equipmentError && (
                <p className="error" role="alert">
                  {equipmentError}
                </p>
              )}

              {!loadingEquipment &&
                !equipmentError &&
                equipment.length === 0 && (
                  <p className="note">
                    No hay computadoras disponibles en esta sede.
                  </p>
                )}

              {application.correctionTypes?.length > 0 && (
                <p className="note">
                  Debes resolver las correcciones pendientes
                  antes de aprobar la solicitud.
                </p>
              )}

              <label htmlFor="rejection-reason">
                Motivo de rechazo
              </label>

              <textarea
                id="rejection-reason"
                rows={4}
                maxLength={500}
                value={reason}
                disabled={Boolean(busy)}
                placeholder="Completa este campo únicamente si vas a rechazar la solicitud."
                onChange={e => setReason(e.target.value)}
              />

              <div className="review-decision-actions">

                <button
                  type="button"
                  className="review-approve-button"
                  disabled={
                    Boolean(busy) ||
                    loadingEquipment ||
                    Boolean(equipmentError) ||
                    !assetCode ||
                    Boolean(application.correctionTypes?.length)
                  }
                  onClick={() => handleReview('approved')}
                >
                  Aprobar solicitud
                </button>

                <button
                  type="button"
                  className="review-reject-button"
                  disabled={
                    Boolean(busy) ||
                    reason.trim().length < 10
                  }
                  onClick={() => handleReview('rejected')}
                >
                  Rechazar solicitud
                </button>

              </div>

            </section>
          )}

          {application.assetCode && (
            <div className="note">
              Equipo asignado: {application.assetCode}
            </div>
          )}

          {application.status === 'rejected' &&
            application.rejectionReason && (
              <p className="note">
                Motivo de rechazo: {application.rejectionReason}
              </p>
            )}

          <div className="space-next">

            <p>
              Para solicitar aclaraciones, escríbele
              al estudiante en su conversación.
            </p>

            <Link
              className="simple-link"
              to="/app/support"
            >
              Ayuda y soporte
            </Link>

          </div>

        </>
      )}

    </div>
  );
}