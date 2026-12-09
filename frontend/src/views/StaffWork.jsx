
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
    filterHistory,
    recordTerm
} from '../models/workHistory';

import ScheduleHours from '../components/ScheduleHours';

import '../styles/periods.css';
import '../styles/loan-accessories.css';

const labels = {
    delivery: 'Entrega',
    returns: 'Devolución'
};

const accessoryNames = {
    charger: 'Cargador',
    case: 'Estuche',
    mouse: 'Mouse'
};

const accessoryKeys = Object.keys(accessoryNames);

const emptyAccessories = () => ({
    charger: '',
    case: '',
    mouse: ''
});

export default function StaffWork({
    standalone = false
}) {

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

    const [accessories, setAccessories] =
        useState(emptyAccessories);

    const { data: live } = usePeriod();
    const liveKey = signature(live);

    useEffect(() => {

        if (
            !user?.uid ||
            !['supervisor', 'delivery', 'technician']
                .includes(profile?.role)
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
                    '/periods/staff' +
                    (standalone ? '' : '?operations=0')
                );

                if (active && n === version) {

                    setData(result);
                    setError('');

                    if (
                        result.nextBoundary &&
                        result.serverNow
                    ) {

                        delay = Math.max(
                            100,
                            Math.min(
                                delay,
                                result.nextBoundary -
                                result.serverNow + 100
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
        setAccessories(emptyAccessories());
    }


    const expectedAccessories =
        selected?.field === 'delivery'
            ? selected.expectedAccessories
            : selected?.deliveredAccessories;

    const missing = selected?.field === 'returns'
        && expectedAccessories

        ? accessoryKeys.filter(key =>
            expectedAccessories[key] === true &&
            accessories[key] === 'no'
        )

        : [];


    async function registerOperation(event) {

        event.preventDefault();

        if (!selected || busy) return;

        setError('');
        setMessage('');

        if (
            selected.field === 'returns' &&
            !condition
        ) {
            setError(
                'Selecciona la condición del equipo.'
            );
            return;
        }

        if (
            condition === 'damaged' &&
            notes.trim().length < 10
        ) {
            setError(
                'Describe los daños encontrados.'
            );
            return;
        }

        if (
            accessoryKeys.some(
                key => !['yes', 'no']
                    .includes(accessories[key])
            )
        ) {
            setError(
                'Confirma el estado de todos los accesorios.'
            );
            return;
        }

        if (selected.field === 'delivery') {

            if (accessories.charger !== 'yes') {
                setError(
                    'No se puede entregar un equipo sin cargador.'
                );
                return;
            }

            if (!expectedAccessories) {
                setError(
                    'No se pudieron comprobar los accesorios del inventario.'
                );
                return;
            }

            const mismatch = accessoryKeys.some(
                key =>
                    (accessories[key] === 'yes') !==
                    (expectedAccessories[key] === true)
            );

            if (mismatch) {
                setError(
                    'Los accesorios confirmados no coinciden con el inventario.'
                );
                return;
            }
        }

        if (
            missing.length &&
            notes.trim().length < 10
        ) {
            setError(
                'Describe los accesorios faltantes.'
            );
            return;
        }

        const confirmed = window.confirm(
            selected.field === 'delivery'
                ? '¿Confirmas que entregaste el equipo y los accesorios indicados?'
                : '¿Confirmas que recibiste el equipo y los accesorios indicados?'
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
                        notes,

                        accessories: Object.fromEntries(
                            accessoryKeys.map(key => [
                                key,
                                accessories[key] === 'yes'
                            ])
                        )
                    })
                }
            );

            if (selected.field === 'delivery') {

                setMessage(
                    'Entrega y accesorios registrados correctamente.'
                );

            } else {

                let text =
                    'Devolución registrada correctamente.';

                if (result.lateReturn === true) {
                    text +=
                        ' La devolución se realizó fuera del plazo.';
                }

                if (result.missingAccessoryNames?.length) {

                    text +=
                        ` Accesorios faltantes: ${result.missingAccessoryNames.join(', ')}.`;

                    text +=
                        ' Se registró un caso pendiente de revisión.';
                }

                if (
                    result.accessoryVerification === false
                ) {
                    text +=
                        ' No existe un registro verificable de los accesorios entregados originalmente.';
                }

                if (
                    result.equipmentStatus === 'maintenance'
                ) {
                    text +=
                        ' El equipo pasó a mantenimiento.';
                }

                if (
                    result.equipmentStatus === 'available'
                ) {
                    text +=
                        ' El equipo está disponible nuevamente.';
                }

                setMessage(text);
            }

            setSelected(null);
            setNotes('');
            setCondition('');
            setAccessories(emptyAccessories());

            setRefresh(value => value + 1);

        } catch (e) {

            setError(e.message);

        } finally {

            setBusy(false);
        }
    }


    const operations =
        data?.operations || data?.tasks || [];

    const terms = [
        ...new Set(
            operations.map(recordTerm).filter(Boolean)
        )
    ].sort((a, b) =>
        String(b).localeCompare(String(a))
    );

    const tasks = filterHistory(
        operations,
        term,
        scope,
        a => a.completed
            ? 'completed'
            : 'pending'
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
                    Consulta y registra las operaciones
                    de tu sede de trabajo.
                </p>

                <div className="staff-history-filters">

                    <label>

                        Cuatrimestre

                        <select
                            value={term}
                            onChange={e =>
                                setTerm(e.target.value)
                            }
                        >

                            <option value="all">
                                Todos
                            </option>

                            {terms.map(value => (

                                <option
                                    key={value}
                                    value={value}
                                >
                                    {termLabel(value)}
                                </option>

                            ))}

                            {operations.some(
                                row => !recordTerm(row)
                            ) && (
                                <option value="unknown">
                                    Sin cuatrimestre
                                </option>
                            )}

                        </select>

                    </label>

                    <label>

                        Estado

                        <select
                            value={scope}
                            onChange={e =>
                                setScope(e.target.value)
                            }
                        >

                            <option value="all">
                                Todas
                            </option>

                            <option value="pending">
                                Pendientes
                            </option>

                            <option value="completed">
                                Registradas
                            </option>

                        </select>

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

                {!data && !error && (
                    <p className="note">
                        Consultando operaciones...
                    </p>
                )}

                {data && (

                    tasks.length === 0 ? (

                        <p className="note">
                            No hay operaciones para
                            los filtros seleccionados.
                        </p>

                    ) : (

                        <div className="table-responsive">

                            <table className="staff-history-table">

                                <thead>

                                    <tr>

                                        <th>Estudiante</th>
                                        <th>Activo</th>
                                        <th>Cuatrimestre</th>
                                        <th>Sede</th>
                                        <th>Operación</th>
                                        <th>Estado</th>
                                        <th>Accesorios</th>
                                        <th>Acción</th>

                                    </tr>

                                </thead>

                                <tbody>

                                    {tasks.map(row => (

                                        <tr key={
                                            row.id + ':' + row.field
                                        }>

                                            <td>
                                                {row.studentName}
                                            </td>

                                            <td>
                                                {row.assetCode ||
                                                    'Por confirmar'}
                                            </td>

                                            <td>
                                                {termLabel(
                                                    recordTerm(row)
                                                )}
                                            </td>

                                            <td>
                                                {campusLabel(row.campus)}
                                            </td>

                                            <td>
                                                {labels[row.field]}
                                            </td>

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

                                                {row.field === 'returns' &&
                                                    row.completed &&
                                                    row.lateReturn === true && (

                                                        <small className="accessory-warning">
                                                            Fuera del plazo
                                                        </small>
                                                    )}

                                            </td>

                                            <td>

                                                {!row.completed
                                                    ? 'Por confirmar'

                                                    : row.field === 'delivery'

                                                        ? row.deliveredAccessories
                                                            ? 'Registrados'
                                                            : 'Sin registro'

                                                        : row.missingAccessories?.length

                                                            ? (
                                                                <small className="accessory-warning">
                                                                    Faltantes: {
                                                                        row.missingAccessories
                                                                            .map(key =>
                                                                                accessoryNames[key] || key
                                                                            )
                                                                            .join(', ')
                                                                    }
                                                                </small>
                                                            )

                                                            : row.accessoryVerification === true
                                                                ? 'Completos'
                                                                : 'Sin comparación verificable'
                                                }

                                            </td>

                                            <td>

                                                {!row.completed &&
                                                    profile?.role === 'delivery' && (

                                                        <button
                                                            type="button"
                                                            className="operation-button"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                selectOperation(row)
                                                            }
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
                            <strong>Estudiante:</strong>
                            {' '}{selected.studentName}
                        </p>

                        <p>
                            <strong>Equipo:</strong>
                            {' '}{selected.assetCode}
                        </p>

                        <p>
                            <strong>Sede:</strong>
                            {' '}{campusLabel(selected.campus)}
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
                                    onChange={e =>
                                        setCondition(e.target.value)
                                    }
                                >

                                    <option value="">
                                        Selecciona una condición
                                    </option>

                                    <option value="excellent">
                                        Óptima
                                    </option>

                                    <option value="good">
                                        Buena
                                    </option>

                                    <option value="fair">
                                        Regular
                                    </option>

                                    <option value="damaged">
                                        Con daños
                                    </option>

                                </select>

                                {condition === 'damaged' && (

                                    <p className="operation-warning">

                                        El equipo será enviado
                                        a mantenimiento.
                                        Describe los daños encontrados.

                                    </p>

                                )}

                            </>

                        )}


                        <fieldset className="accessory-control">

                            <legend>
                                Control de accesorios
                            </legend>

                            <p className="secondary-text">

                                Confirma físicamente los accesorios
                                {selected.field === 'delivery'
                                    ? ' entregados.'
                                    : ' recibidos.'}

                            </p>

                            {!expectedAccessories && (

                                <p className="operation-warning">

                                    {selected.field === 'returns'
                                        ? 'Este préstamo no tiene un registro verificable de accesorios entregados. Se registrará lo recibido sin atribuir automáticamente faltantes al estudiante.'
                                        : 'No fue posible consultar los accesorios registrados en el inventario.'}

                                </p>

                            )}

                            <div className="table-responsive">

                                <table className="accessory-table">

                                    <thead>

                                        <tr>

                                            <th>Accesorio</th>

                                            <th>

                                                {selected.field === 'delivery'
                                                    ? 'Inventario'
                                                    : 'Entregado'}

                                            </th>

                                            <th>

                                                {selected.field === 'delivery'
                                                    ? 'Confirmar entrega'
                                                    : 'Confirmar devolución'}

                                            </th>

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {accessoryKeys.map(key => (

                                            <tr key={key}>

                                                <td>
                                                    {accessoryNames[key]}
                                                </td>

                                                <td>

                                                    {!expectedAccessories
                                                        ? 'Sin registro'

                                                        : expectedAccessories[key]
                                                            ? 'Sí'
                                                            : 'No'}

                                                </td>

                                                <td>

                                                    <select
                                                        aria-label={accessoryNames[key]}
                                                        required
                                                        disabled={busy}
                                                        value={accessories[key]}
                                                        onChange={e =>
                                                            setAccessories(current => ({
                                                                ...current,
                                                                [key]: e.target.value
                                                            }))
                                                        }
                                                    >

                                                        <option value="">
                                                            Confirmar
                                                        </option>

                                                        <option value="yes">
                                                            Sí
                                                        </option>

                                                        <option value="no">
                                                            No
                                                        </option>

                                                    </select>

                                                </td>

                                            </tr>

                                        ))}

                                    </tbody>

                                </table>

                            </div>

                            {missing.length > 0 && (

                                <p className="operation-warning">

                                    Accesorios faltantes: {
                                        missing
                                            .map(key => accessoryNames[key])
                                            .join(', ')
                                    }.

                                    El equipo quedará en mantenimiento
                                    y se notificará al personal responsable.

                                </p>

                            )}

                            {accessories.charger === 'no' && (

                                <p className="operation-warning">

                                    {selected.field === 'delivery'
                                        ? 'El cargador es obligatorio para entregar el equipo.'
                                        : 'El equipo sin cargador quedará en mantenimiento.'}

                                </p>

                            )}

                        </fieldset>


                        <label htmlFor="operation-notes">
                            Observaciones
                        </label>

                        <textarea
                            id="operation-notes"
                            rows={4}
                            maxLength={500}
                            value={notes}
                            disabled={busy}
                            required={
                                condition === 'damaged' ||
                                missing.length > 0
                            }
                            onChange={e =>
                                setNotes(e.target.value)
                            }
                            placeholder="Escribe las observaciones correspondientes..."
                        />

                        <div className="operation-actions">

                            <button
                                type="button"
                                className="operation-cancel"
                                disabled={busy}
                                onClick={() =>
                                    setSelected(null)
                                }
                            >
                                Cancelar
                            </button>

                            <button
                                type="submit"
                                className="operation-button"
                                disabled={busy}
                            >

                                {busy
                                    ? 'Registrando...'
                                    : 'Confirmar operación'}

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

                        {event.active
                            ? 'En curso'
                            : 'Finalizada'}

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
                    Puedes continuar atendiendo
                    los trámites pendientes.
                </p>

            )}

            <Link
                className="simple-link"
                to={
                    profile?.role === 'supervisor'
                        ? '/app/applications'
                        : profile?.role === 'technician'
                            ? '/app/support'
                            : '/app/deliveries'
                }
            >

                {profile?.role === 'supervisor'
                    ? 'Ver solicitudes'
                    : profile?.role === 'technician'
                        ? 'Ayuda y soporte'
                        : 'Ver operaciones'}

            </Link>

        </aside>

    );
}
