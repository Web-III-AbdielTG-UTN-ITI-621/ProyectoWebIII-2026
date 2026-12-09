
import { useEffect, useState } from 'react';

import { api } from '../services/api';

import {
    campusLabel
} from '../models/campusCatalog';

import '../styles/obligations.css';

export default function Obligations() {

    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    const [filter, setFilter] = useState('pending');
    const [type, setType] = useState('all');
    const [search, setSearch] = useState('');

    const [selected, setSelected] = useState(null);
    const [notes, setNotes] = useState('');

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');


    async function load() {

        try {

            const data = await api(
                '/applications/obligations'
            );

            setRecords(
                Array.isArray(data) ? data : []
            );

        } catch (e) {

            setError(e.message);

        } finally {

            setLoading(false);
        }
    }


    useEffect(() => {
        load();
    }, []);


    function selectRecord(record) {

        setSelected(record);
        setNotes('');
        setError('');
        setMessage('');
    }


    async function resolve(event) {

        event.preventDefault();

        if (!selected || busy) return;

        if (notes.trim().length < 10) {

            setError(
                'Describe la resolución del caso con al menos 10 caracteres.'
            );

            return;
        }

        const confirmed = window.confirm(
            '¿Confirmas que este incumplimiento fue atendido y puede darse por resuelto?'
        );

        if (!confirmed) return;

        setBusy(true);
        setError('');
        setMessage('');

        try {

            await api(
                `/applications/${encodeURIComponent(selected.applicationId)}/obligations/${encodeURIComponent(selected.type)}`,
                {
                    method: 'PATCH',

                    body: JSON.stringify({
                        notes
                    })
                }
            );

            setMessage(
                'Incumplimiento resuelto correctamente. Se notificó al estudiante.'
            );

            setSelected(null);
            setNotes('');

            await load();

        } catch (e) {

            setError(e.message);

        } finally {

            setBusy(false);
        }
    }


    const pending = records.filter(
        record => record.status === 'pending'
    ).length;

    const resolved = records.filter(
        record => record.status === 'resolved'
    ).length;

    const lateReturns = records.filter(
        record => record.type === 'late_return'
    ).length;

    const missingAccessories = records.filter(
        record => record.type === 'missing_accessories'
    ).length;


    const normalize = value =>
        String(value || '')
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .toLowerCase();


    const filtered = records.filter(record => {

        const matchesStatus =
            filter === 'all' ||
            record.status === filter;

        const matchesType =
            type === 'all' ||
            record.type === type;

        const matchesSearch = normalize(
            `${record.studentName} ${record.assetCode}`
        ).includes(normalize(search.trim()));

        return matchesStatus &&
            matchesType &&
            matchesSearch;
    });


    return (

        <section className="dashboard-content obligations-page">

            <p className="micro">
                CONTROL ADMINISTRATIVO
            </p>

            <h1>Incumplimientos</h1>

            <p className="secondary-text">

                Consulta y atiende las situaciones
                pendientes relacionadas con las
                devoluciones de equipos y accesorios.

            </p>


            <div className="obligation-summary">

                <article>
                    <small>Pendientes</small>
                    <strong>{loading ? '—' : pending}</strong>
                </article>

                <article>
                    <small>Resueltos</small>
                    <strong>{loading ? '—' : resolved}</strong>
                </article>

                <article>
                    <small>Devoluciones atrasadas</small>
                    <strong>{loading ? '—' : lateReturns}</strong>
                </article>

                <article>
                    <small>Accesorios faltantes</small>
                    <strong>{loading ? '—' : missingAccessories}</strong>
                </article>

            </div>


            <div className="obligation-filters">

                <label>

                    Estado

                    <select
                        value={filter}
                        onChange={e =>
                            setFilter(e.target.value)
                        }
                    >

                        <option value="all">
                            Todos
                        </option>

                        <option value="pending">
                            Pendientes
                        </option>

                        <option value="resolved">
                            Resueltos
                        </option>

                    </select>

                </label>

                <label>

                    Tipo

                    <select
                        value={type}
                        onChange={e =>
                            setType(e.target.value)
                        }
                    >

                        <option value="all">
                            Todos
                        </option>

                        <option value="late_return">
                            Devolución atrasada
                        </option>

                        <option value="missing_accessories">
                            Accesorios faltantes
                        </option>

                    </select>

                </label>

                <label>

                    Buscar

                    <input
                        type="search"
                        value={search}
                        placeholder="Estudiante o equipo"
                        onChange={e =>
                            setSearch(e.target.value)
                        }
                    />

                </label>

            </div>


            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}

            {message && (
                <p className="note" role="status">
                    {message}
                </p>
            )}

            {loading && (
                <p className="note">
                    Consultando incumplimientos...
                </p>
            )}

            {!loading && !error && !filtered.length && (

                <div className="obligations-empty">

                    <h3>
                        No hay incumplimientos
                    </h3>

                    <p className="secondary-text">

                        No se encontraron registros
                        con los filtros seleccionados.

                    </p>

                </div>

            )}


            {!loading && filtered.length > 0 && (

                <div className="table-responsive">

                    <table className="obligation-table">

                        <thead>

                            <tr>

                                <th>Estudiante</th>
                                <th>Equipo</th>
                                <th>Sede</th>
                                <th>Incumplimiento</th>
                                <th>Estado</th>
                                <th>Acción</th>

                            </tr>

                        </thead>

                        <tbody>

                            {filtered.map(record => (

                                <tr key={record.id}>

                                    <td>
                                        {record.studentName}
                                    </td>

                                    <td>
                                        {record.assetCode}
                                    </td>

                                    <td>
                                        {campusLabel(record.campus)}
                                    </td>

                                    <td>

                                        <strong>
                                            {record.title}
                                        </strong>

                                        <small>
                                            {record.description}
                                        </small>

                                        {record.resolutionNotes && (

                                            <small>

                                                Resolución: {
                                                    record.resolutionNotes
                                                }

                                            </small>

                                        )}

                                    </td>

                                    <td>

                                        <span className={
                                            `obligation-state ${record.status}`
                                        }>

                                            {record.status === 'pending'
                                                ? 'Pendiente'
                                                : 'Resuelto'}

                                        </span>

                                    </td>

                                    <td>

                                        {record.status === 'pending'

                                            ? (

                                                <button
                                                    type="button"
                                                    className="obligation-button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        selectRecord(record)
                                                    }
                                                >
                                                    Atender caso
                                                </button>

                                            )

                                            : '—'
                                        }

                                    </td>

                                </tr>

                            ))}

                        </tbody>

                    </table>

                </div>

            )}


            {selected && (

                <form
                    className="obligation-resolution"
                    onSubmit={resolve}
                >

                    <h2>Resolver incumplimiento</h2>

                    <p>
                        <strong>Estudiante:</strong>
                        {' '}{selected.studentName}
                    </p>

                    <p>
                        <strong>Equipo:</strong>
                        {' '}{selected.assetCode}
                    </p>

                    <p>
                        <strong>Incumplimiento:</strong>
                        {' '}{selected.title}
                    </p>

                    <p className="secondary-text">
                        {selected.description}
                    </p>

                    <label htmlFor="resolution-notes">
                        Resolución del caso
                    </label>

                    <textarea
                        id="resolution-notes"
                        rows={5}
                        required
                        minLength={10}
                        maxLength={500}
                        value={notes}
                        disabled={busy}
                        onChange={e =>
                            setNotes(e.target.value)
                        }
                        placeholder="Describe cómo se atendió el incumplimiento..."
                    />

                    <p className="secondary-text">

                        La resolución quedará guardada
                        en el historial y será notificada
                        al estudiante.

                    </p>

                    <div className="obligation-actions">

                        <button
                            type="button"
                            className="obligation-cancel"
                            disabled={busy}
                            onClick={() =>
                                setSelected(null)
                            }
                        >
                            Cancelar
                        </button>

                        <button
                            type="submit"
                            className="obligation-button"
                            disabled={
                                busy ||
                                notes.trim().length < 10
                            }
                        >

                            {busy
                                ? 'Guardando...'
                                : 'Marcar como resuelto'}

                        </button>

                    </div>

                </form>

            )}

        </section>
    );
}
