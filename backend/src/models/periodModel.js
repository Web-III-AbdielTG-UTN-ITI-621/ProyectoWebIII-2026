
import {
    equipmentOperations
} from '../validators/staffWorkRules.js';

import {
    db,
    serverTimestamp
} from '../config/firebase.js';

import {
    academicTerms,
    currentAcademicTerm,
    initialConfiguration,
    publicPeriod,
    nextConfiguration,
    assertOpenPeriod,
    dateCR,
    staffFields,
    staffSites,
    phaseState,
    fail,
    canSupervise,
    isDraft,
    isFinished
} from '../validators/periodRules.js';

import {
    listManagedUsers
} from './administrationModel.js';

import {
    canonicalCampus
} from '../validators/campusCatalog.js';

const ref = db.collection('applicationPeriods')
    .doc('configuration');

const fromSnapshot = s =>
    s.exists
        ? s.data()
        : initialConfiguration();

export async function getPeriodConfiguration() {
    return fromSnapshot(await ref.get());
}

export async function getPublicPeriod() {
    return publicPeriod(
        await getPeriodConfiguration()
    );
}

export async function getAdminPeriods() {

    const c = await getPeriodConfiguration();

    const users = (await listManagedUsers())
        .filter(u =>
            Object.values(staffFields).includes(u.role) &&
            u.active &&
            u.authExists &&
            !u.authDisabled &&
            u.emailVerified
        );

    return {
        revision: c.revision,
        periods: Object.values(c.periods),
        currentId: c.currentId,
        academicTerms,
        currentAcademicTerm: currentAcademicTerm(),

        staffUsers: users.map(
            ({ uid, name, email, role }) => ({
                uid,
                name,
                email,
                role
            })
        ),

        ...publicPeriod(c)
    };
}

export async function updatePeriods(input, uid) {

    const eligible = input.action === 'close'
        ? null
        : new Map(
            (await listManagedUsers())
                .filter(u =>
                    u.active &&
                    u.authExists &&
                    !u.authDisabled &&
                    u.emailVerified
                )
                .map(u => [u.uid, u.role])
        );

    await db.runTransaction(async tx => {

        const c = fromSnapshot(
            await tx.get(ref)
        );

        const actor = await tx.get(
            db.collection('users').doc(uid)
        );

        if (
            !actor.exists ||
            actor.data().role !== 'administrator' ||
            !actor.data().active
        ) {
            throw fail(
                'No tienes permiso para modificar la convocatoria.',
                403
            );
        }

        const updated =
            nextConfiguration(c, input);

        const period =
            updated.periods[updated.currentId];

        if (input.action !== 'close') {

            const assignments =
                Object.values(period.staff)
                    .flatMap(s =>
                        Object.entries(staffFields)
                            .flatMap(([field, role]) =>
                                s[field].map(
                                    id => [id, role]
                                )
                            )
                    );

            const ids = [
                ...new Set(
                    assignments.map(([id]) => id)
                )
            ];

            const docs = await Promise.all(
                ids.map(id =>
                    tx.get(
                        db.collection('users').doc(id)
                    )
                )
            );

            const profiles = new Map(
                docs.map(d => [d.id, d])
            );

            for (const [id, role] of assignments) {

                const d = profiles.get(id);

                if (
                    eligible.get(id) !== role ||
                    !d?.exists ||
                    !d.data().active ||
                    d.data().role !== role
                ) {
                    throw fail(
                        'Hay personal asignado sin el rol o acceso activo correspondiente. Actualiza las asignaciones.',
                        409
                    );
                }
            }

            const apps = await tx.get(
                db.collection('applications')
                    .where('periodId', '==', period.id)
            );

            if (
                apps.docs.some(d => {

                    const a = d.data();

                    const site = canonicalCampus(
                        a.academicCampus
                    );

                    return !isDraft(a) &&
                        !isFinished(a) &&
                        site &&
                        !period.sites.includes(site);
                })
            ) {
                throw fail(
                    'No puedes quitar una sede con trámites pendientes de esta convocatoria.',
                    409
                );
            }
        }

        tx.set(ref, {
            ...updated,
            updatedBy: uid,
            updatedAt: serverTimestamp()
        });

        tx.create(
            ref.collection('history').doc(),
            {
                ...updated,
                action: input.action,
                updatedBy: uid,
                updatedAt: serverTimestamp()
            }
        );
    });

    return getAdminPeriods();
}

export async function assertOpenInTransaction(
    tx,
    periodId,
    revision
) {
    return assertOpenPeriod(
        fromSnapshot(await tx.get(ref)),
        periodId,
        revision
    );
}

export async function readPeriodCalendar() {

    const c = await getPeriodConfiguration();

    return {
        academicTerms,
        periods: Object.values(c.periods),
        currentId: c.currentId,
        today: dateCR()
    };
}

export async function supervisorCanAccess(a, uid) {

    return canSupervise(
        a,
        await getPeriodConfiguration(),
        uid
    );
}

export async function getStaffWork(
    uid,
    role,
    includeOperations = true
) {

    const c = await getPeriodConfiguration();

    const assignments = [];
    const now = new Date();

    for (const p of Object.values(c.periods)) {

        const state = phaseState(p, now);

        const fields =
            role === 'supervisor'
                ? ['supervisors']
                : role === 'technician'
                    ? ['technicians']
                    : ['delivery', 'returns'];

        for (const field of fields) {

            for (
                const campus of staffSites(p, uid, field)
            ) {

                assignments.push({
                    periodId: p.id,
                    academicTerm: p.academicTerm,
                    campus,
                    field,
                    phase: state.phase,
                    next: state.next,
                    enabled: p.enabled,
                    closedAt: p.closedAt || null,

                    window:
                        state.windows[
                            field === 'supervisors'
                                ? 'review'
                                : field
                        ] || null,

                    schedule:
                        ['delivery', 'returns']
                            .includes(field)
                            ? p[field]
                            : null
                });
            }
        }
    }

    const result =
        role === 'delivery' && includeOperations
            ? await db.collection('applications').get()
            : null;

    const operations = equipmentOperations(
        (result?.docs || []).map(d => ({
            ...d.data(),
            id: d.id
        })),
        c,
        uid
    );


    // CONSULTAR ACCESORIOS DEL INVENTARIO
    // Únicamente para entregas pendientes autorizadas.

    const equipmentIds = [
        ...new Set(
            operations
                .filter(row =>
                    row.field === 'delivery' &&
                    !row.completed &&
                    row.equipmentId
                )
                .map(row => row.equipmentId)
        )
    ];

    const equipmentMap = new Map();

    if (equipmentIds.length) {

        const snapshots = await db.getAll(
            ...equipmentIds.map(id =>
                db.collection('inventory').doc(id)
            )
        );

        for (const snapshot of snapshots) {

            if (snapshot.exists) {
                equipmentMap.set(
                    snapshot.id,
                    snapshot.data()
                );
            }
        }
    }

    for (const row of operations) {

        if (
            row.field === 'delivery' &&
            !row.completed
        ) {

            const equipment =
                equipmentMap.get(row.equipmentId);

            row.expectedAccessories =
                equipment &&
                canonicalCampus(equipment.campus) === row.campus &&
                equipment.currentLoanId === row.id
                    ? equipment.accessories || null
                    : null;
        }
    }

    const tasks = operations.filter(
        row => !row.completed
    );

    const {
        nextBoundary,
        serverNow
    } = publicPeriod(c, now);

    return {
        assignments,
        tasks,
        operations,
        currentId: c.currentId,
        nextBoundary,
        serverNow
    };
}

export async function getPeriodConfigurationInTransaction(tx) {

    return fromSnapshot(
        await tx.get(ref)
    );
}
