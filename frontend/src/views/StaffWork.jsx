import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { usePeriod, signature } from '../controllers/usePeriod';
import { useAuth } from '../controllers/useAuth';
import { campusLabel } from '../models/campusCatalog';
import {
  windowLabel,
  staffEvent,
  termLabel
} from '../models/periodPresentation';
import {
  availableTerms,
  filterHistory,
  recordTerm
} from '../models/workHistory';
import ScheduleHours from '../components/ScheduleHours';

import '../styles/periods.css';

const labels = {
  delivery: 'Entrega',
  returns: 'Devolución'
};

export default function StaffWork({ standalone = false }) {
  const { profile, user } = useAuth();

  const [term, setTerm] = useState('all');
  const [scope, setScope] = useState('pending');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [condition, setCondition] = useState('');
  const [notes, setNotes] = useState('');
  const [refresh, setRefresh] = useState(0);

  const { data: live } = usePeriod();
  const liveKey = signature(live);

  useEffect(() => {
    if (
      !user?.uid ||
      !['supervisor', 'delivery', 'technician'].includes(profile?.role)
    ) {
      return;
    }

    let active = true;
    let version = 0;
    let timer;

    async function load() {
      clearTimeout(timer);

      const n = ++version;
      let delay = 15000;

      try {
        const result = await api(
          '/periods/staff' + (standalone ? '' : '?operations=0')
        );

        if (active && n === version) {
          setData(result);
          setError('');

          if (result.nextBoundary && result.serverNow) {
            delay = Math.max(
              100,
              Math.min(
                delay,
                result.nextBoundary - result.serverNow + 100
              )
            );
          }
        }
      } catch (e) {
        if (active && n === version) {
          setError(e.message);
        }
      } finally {
        if (active && n === version) {
          timer = setTimeout(load, delay);
        }
      }
    }

    load();
    window.addEventListener('focus', load);

    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('focus', load);
    };

  }, [
    profile?.role,
    user?.uid,
    standalone,
    liveKey,
    refresh
  ]);

  function selectOperation(row) {
    setSelected(row);
    setCondition('');
    setNotes('');
    setMessage('');
    setError('');
  }

  async function registerOperation(event) {
    event.preventDefault();

    if (!selected || busy) return;

    setError('');
    setMessage('');

    if (selected.field === 'returns' && !condition) {
      setError('Selecciona la condición del equipo.');
      return;
    }

    if (condition === 'damaged' && notes.trim().length < 10) {
      setError('Describe los daños encontrados.');
      return;
    }

    const confirmed = window.confirm(
      selected.field === 'delivery'
        ? '¿Confirmas que entregaste el equipo al estudiante?'
        : '¿Confirmas que recibiste el equipo del estudiante?'
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      const result = await api(
        `/applications/${encodeURIComponent(selected.id)}/operation`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            operation: selected.field,
            condition,
            notes
          })
        }
      );

      if (selected.field === 'delivery') {
        setMessage('Entrega registrada correctamente.');
      } else {
        let text = 'Devolución registrada correctamente.';

        if (result.lateReturn === true) {
          text += ' La devolución se realizó fuera del plazo.';
        }

        if (result.equipmentStatus === 'maintenance') {
          text += ' El equipo pasó a mantenimiento.';
        }

        if (result.equipmentStatus === 'available') {
          text += ' El equipo está disponible nuevamente.';
        }

        setMessage(text);
      }

      setSelected(null);
      setNotes('');
      setCondition('');
      setRefresh(value => value + 1);

    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const operations = data?.operations || data?.tasks || [];

  const tasks = filterHistory(
    operations,
    term,
    scope,
    a => a.completed ? 'completed' : 'pending'
  );

  const event = data && staffEvent(
    data.assignments || [],
    data.currentId,
    profile?.role
  );

  if (standalone) {
    return (
      <section className="dashboard-content staff-history">

        <h1>Entregas y devoluciones</h1>

        <p className="secondary-text">
          Consulta y registra las operaciones de tu sede de trabajo.
        </p>

        <div className="staff-history-filters">

          <label>
            Cuatrimestre

            <select
              value={term}
              onChange={e => setTerm(e.target.value)}
            >
              <option value="all">
                Todos los cuatrimestres
              </option>

              {availableTerms(operations).map(t => (
                <option value={t} key={t}>
                  {termLabel(t)}
                </option>
              ))}

              {operations.some(a => !recordTerm(a)) && (
                <option value="unknown">
                  Sin cuatrimestre registrado
                </option>
              )}
            </select>
          </label>

          <label>
            Estado

            <select
              value={scope}
              onChange={e => setScope(e.target.value)}
            >
              <option value="pending">Pendientes</option>
              <option value="completed">Registradas</option>
              <option value="all">Todas</option>
            </select>
          </label>

        </div>

        {error && (
          <p role="alert" className="admin-error">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="operation-success">
            {message}
          </p>
        )}

        {!data && !error && (
          <p className="note">
            Consultando operaciones...
          </p>
        )}

        {data && (
          !tasks.length ? (
            <p className="secondary-text">
              No hay operaciones para esta selección.
            </p>
          ) : (
            <div className="admin-table-wrap">

              <table className="admin-table">

                <thead>
                  <tr>
                    <th>Estudiante</th>
                    <th>Activo</th>
                    <th>Cuatrimestre</th>
                    <th>Sede</th>
                    <th>Operación</th>
                    <th>Estado</th>
                    <th>Acción</th>
                  </tr>
                </thead>

                <tbody>
                  {tasks.map(row => (
                    <tr key={row.id + ':' + row.field}>

                      <td>{row.studentName}</td>

                      <td>
                        {row.assetCode || 'Por confirmar'}
                      </td>

                      <td>
                        {termLabel(recordTerm(row))}
                      </td>

                      <td>
                        {campusLabel(row.campus)}
                      </td>

                      <td>{labels[row.field]}</td>

                      <td>
                        <span className={
                          row.completed
                            ? 'operation-completed'
                            : 'operation-pending'
                        }>
                          {row.completed
                            ? 'Registrada'
                            : 'Pendiente'}
                        </span>
                      </td>

                      <td>
                        {!row.completed &&
                          profile?.role === 'delivery' && (
                            <button
                              type="button"
                              className="operation-button"
                              disabled={busy}
                              onClick={() => selectOperation(row)}
                            >
                              {row.field === 'delivery'
                                ? 'Registrar entrega'
                                : 'Registrar devolución'}
                            </button>
                          )}

                        {row.completed && '—'}
                      </td>

                    </tr>
                  ))}
                </tbody>

              </table>

            </div>
          )
        )}

        {selected && (

          <form
            className="operation-form"
            onSubmit={registerOperation}
          >

            <h2>
              {selected.field === 'delivery'
                ? 'Registrar entrega'
                : 'Registrar devolución'}
            </h2>

            <p>
              <strong>Estudiante:</strong> {selected.studentName}
            </p>

            <p>
              <strong>Equipo:</strong> {selected.assetCode}
            </p>

            <p>
              <strong>Sede:</strong> {campusLabel(selected.campus)}
            </p>

            {selected.field === 'returns' && (
              <>
                <label htmlFor="return-condition">
                  Condición del equipo
                </label>

                <select
                  id="return-condition"
                  required
                  value={condition}
                  disabled={busy}
                  onChange={e => setCondition(e.target.value)}
                >
                  <option value="">Selecciona una condición</option>
                  <option value="excellent">Óptima</option>
                  <option value="good">Buena</option>
                  <option value="fair">Regular</option>
                  <option value="damaged">Con daños</option>
                </select>

                {condition === 'damaged' && (
                  <p className="operation-warning">
                    El equipo será enviado a mantenimiento.
                    Describe los daños encontrados.
                  </p>
                )}
              </>
            )}

            <label htmlFor="operation-notes">
              Observaciones
            </label>

            <textarea
              id="operation-notes"
              rows={4}
              maxLength={500}
              value={notes}
              disabled={busy}
              onChange={e => setNotes(e.target.value)}
              placeholder="Escribe las observaciones correspondientes..."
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
                disabled={busy}
              >
                {busy ? 'Registrando...' : 'Confirmar operación'}
              </button>

            </div>

          </form>

        )}

      </section>
    );
  }

  if (error) {
    return (
      <p role="alert" className="note">
        No se pudieron consultar tus asignaciones.
      </p>
    );
  }

  if (!event) return null;

  const a = event.assignment;

  return (
    <aside
      className="staff-event-notice"
      aria-live="polite"
      aria-atomic="true"
    >

      <div className="staff-event-head">

        <div>
          <h2>{event.title}</h2>

          <p className="secondary-text">
            {campusLabel(a.campus)}
          </p>
        </div>

        {!event.final && (
          <span className={
            `staff-event-state ${event.active ? 'is-active' : ''}`
          }>
            {event.active ? 'En curso' : 'Finalizada'}
          </span>
        )}

      </div>

      {event.active ? (
        <>
          <p className="staff-event-date">
            {windowLabel(a.window)}
          </p>

          {a.schedule && (
            <ScheduleHours
              title="Horario de atención"
              schedule={a.schedule}
              showRange={false}
            />
          )}
        </>
      ) : (
        <p className="secondary-text">
          Puedes continuar atendiendo los trámites pendientes.
        </p>
      )}

      <Link
        className="simple-link"
        to={
          profile?.role === 'supervisor'
            ? '/app/applications'
            : '/app/deliveries'
        }
      >
        {profile?.role === 'supervisor'
          ? 'Ver solicitudes'
          : 'Ver operaciones'}
      </Link>

    </aside>
  );
}