
import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { campusLabel } from '../models/campusCatalog';

import '../styles/obligations.css';
import '../styles/maintenance.css';

const conditions = {
    excellent: 'Óptima',
    good: 'Buena',
    fair: 'Regular',
    damaged: 'Con daños'
};

const accessoryNames = {
    charger: 'Cargador',
    case: 'Estuche',
    mouse: 'Mouse'
};

export default function Maintenance() {

    const [equipment, setEquipment] = useState([]);
    const [selected, setSelected] = useState(null);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    const [diagnosis, setDiagnosis] = useState('');
    const [repair, setRepair] = useState('');
    const [condition, setCondition] = useState('');
    const [completed, setCompleted] = useState(false);

    const [accessories, setAccessories] = useState({});

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');


    async function load() {

        try {

            const result = await api(
                '/applications/maintenance'
            );

            setEquipment(
                Array.isArray(result) ? result : []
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


    function selectEquipment(item) {

        setSelected(item);
        setDiagnosis('');
        setRepair('');
        setCondition(item.condition || '');
        setCompleted(false);

        setAccessories({
            charger: '',
            case: '',
            mouse: ''
        });

        setError('');
        setMessage('');
    }


    async function save(event) {

        event.preventDefault();

        if (!selected || busy) return;

        setError('');
        setMessage('');

        if (
            diagnosis.trim().length < 10 ||
            repair.trim().length < 10
        ) {

            setError(
                'Completa el diagnóstico y el trabajo realizado.'
            );

            return;
        }

        if (
            Object.keys(accessoryNames).some(
                key => !['yes', 'no'].includes(accessories[key])
            )
        ) {

            setError(
                'Confirma todos los accesorios.'
            );

            return;
        }

        if (
            completed &&
            (
                condition === 'damaged' ||
                accessories.charger !== 'yes'
            )
        ) {

            setError(
                'No puedes habilitar un equipo dañado o sin cargador.'
            );

            return;
        }

        const confirmed = window.confirm(
            completed
                ? '¿Confirmas que el equipo está listo para nuevos préstamos?'
                : '¿Deseas guardar esta intervención de mantenimiento?'
        );

        if (!confirmed) return;

        setBusy(true);

        try {

            const result = await api(
                `/applications/maintenance/${encodeURIComponent(selected.id)}`,
                {
                    method: 'PATCH',

                    body: JSON.stringify({

                        diagnosis,
                        repair,
                        condition,
                        completed,

                        accessories: Object.fromEntries(
                            Object.keys(accessoryNames).map(key => [
                                key,
                                accessories[key] === 'yes'
                            ])
                        )
                    })
                }
            );

            setMessage(
                result.status === 'available'
                    ? 'Mantenimiento finalizado. El equipo está disponible y se notificó a la administración.'
                    : 'Intervención registrada. El equipo continúa en mantenimiento.'
            );

            setSelected(null);

            await load();

        } catch (e) {

            setError(e.message);

        } finally {

            setBusy(false);
        }
    }


    return (

        <section className="dashboard-content maintenance-page">

            <p className="micro">
                GESTIÓN TÉCNICA
            </p>

            <h1>Mantenimiento</h1>

            <p className="secondary-text">

                Consulta los equipos de tus sedes asignadas
                que necesitan mantenimiento y registra
                las intervenciones realizadas.

            </p>


            <div className="maintenance-summary">

                <small>Equipos en mantenimiento</small>

                <strong>
                    {loading ? '—' : equipment.length}
                </strong>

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
                    Consultando equipos...
                </p>

            )}


            {!loading && !error && !equipment.length && (

                <div className="obligations-empty">

                    <h3>
                        No hay equipos pendientes de mantenimiento
                    </h3>

                    <p className="secondary-text">
                        Los equipos que requieran atención
                        aparecerán en este apartado.
                    </p>

                </div>

            )}


            {equipment.length > 0 && (

                <div className="table-responsive">

                    <table className="obligation-table">

                        <thead>

                            <tr>

                                <th>Activo</th>
                                <th>Equipo</th>
                                <th>Sede</th>
                                <th>Condición</th>
                                <th>Motivo</th>
                                <th>Acción</th>

                            </tr>

                        </thead>

                        <tbody>

                            {equipment.map(item => (

                                <tr key={item.id}>

                                    <td>
                                        {item.assetCode}
                                    </td>

                                    <td>
                                        {item.brand} {item.model}
                                    </td>

                                    <td>
                                        {campusLabel(item.campus)}
                                    </td>

                                    <td>
                                        {conditions[item.condition] ||
                                            item.condition}
                                    </td>

                                    <td>
                                        {item.reason ||
                                            'Pendiente de revisión'}
                                    </td>

                                    <td>

                                        <button
                                            type="button"
                                            className="obligation-button"
                                            disabled={busy}
                                            onClick={() =>
                                                selectEquipment(item)
                                            }
                                        >
                                            Atender equipo
                                        </button>

                                    </td>

                                </tr>

                            ))}

                        </tbody>

                    </table>

                </div>

            )}


            {selected && (

                <form
                    className="obligation-resolution maintenance-form"
                    onSubmit={save}
                >

                    <h2>Registrar mantenimiento</h2>

                    <p>

                        <strong>Equipo:</strong>
                        {' '}{selected.assetCode}
                        {' — '}
                        {selected.brand} {selected.model}

                    </p>

                    <p>

                        <strong>Sede:</strong>
                        {' '}{campusLabel(selected.campus)}

                    </p>

                    <p>

                        <strong>Motivo:</strong>
                        {' '}{selected.reason ||
                            'Pendiente de revisión'}

                    </p>


                    {selected.lastMaintenance && (

                        <div className="maintenance-previous">

                            <strong>
                                Última intervención
                            </strong>

                            <p>
                                {selected.lastMaintenance.diagnosis}
                            </p>

                            <p>
                                {selected.lastMaintenance.repair}
                            </p>

                        </div>

                    )}


                    <label htmlFor="maintenance-diagnosis">
                        Diagnóstico
                    </label>

                    <textarea
                        id="maintenance-diagnosis"
                        rows={3}
                        required
                        minLength={10}
                        maxLength={500}
                        value={diagnosis}
                        disabled={busy}
                        onChange={e =>
                            setDiagnosis(e.target.value)
                        }
                        placeholder="Describe el problema encontrado..."
                    />


                    <label htmlFor="maintenance-repair">
                        Trabajo realizado
                    </label>

                    <textarea
                        id="maintenance-repair"
                        rows={3}
                        required
                        minLength={10}
                        maxLength={500}
                        value={repair}
                        disabled={busy}
                        onChange={e =>
                            setRepair(e.target.value)
                        }
                        placeholder="Describe la reparación o revisión realizada..."
                    />


                    <label htmlFor="maintenance-condition">
                        Condición actual del equipo
                    </label>

                    <select
                        id="maintenance-condition"
                        value={condition}
                        required
                        disabled={busy}
                        onChange={e =>
                            setCondition(e.target.value)
                        }
                    >

                        <option value="">
                            Selecciona una condición
                        </option>

                        {Object.entries(conditions).map(
                            ([value, label]) => (

                                <option
                                    key={value}
                                    value={value}
                                >
                                    {label}
                                </option>

                            )
                        )}

                    </select>


                    <h3>Accesorios disponibles</h3>

                    <div className="maintenance-accessories">

                        {Object.entries(accessoryNames).map(
                            ([key, label]) => (

                                <label key={key}>

                                    {label}

                                    <select
                                        required
                                        disabled={busy}
                                        value={accessories[key] || ''}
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
                                            Disponible
                                        </option>

                                        <option value="no">
                                            No disponible
                                        </option>

                                    </select>

                                </label>

                            )
                        )}

                    </div>


                    <label className="maintenance-complete">

                        <input
                            type="checkbox"
                            checked={completed}
                            disabled={busy}
                            onChange={e =>
                                setCompleted(e.target.checked)
                            }
                        />

                        Equipo listo para nuevos préstamos

                    </label>


                    <p className="secondary-text">

                        {completed

                            ? 'El equipo volverá al inventario disponible y se notificará a la administración.'

                            : 'La intervención se guardará y el equipo continuará en mantenimiento.'

                        }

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
                            disabled={busy}
                        >

                            {busy

                                ? 'Guardando...'

                                : completed

                                    ? 'Finalizar mantenimiento'

                                    : 'Guardar intervención'

                            }

                        </button>

                    </div>

                </form>

            )}

        </section>

    );
}
