import { db, serverTimestamp } from '../config/firebase.js';
import { getPeriodConfigurationInTransaction } from '../models/periodModel.js';
import { canWorkAt, dateCR } from '../validators/periodRules.js';
import { canonicalCampus } from '../validators/campusCatalog.js';
import { hasActiveLoan, makeReturnNotice } from '../validators/returnNoticeRules.js';

const fail = (message, status = 409) =>
  Object.assign(new Error(message), { status });

export async function registerLoanOperation(id, input, uid, role) {
  const { operation, condition, notes } = input || {};

  if (!['delivery', 'returns'].includes(operation)) {
    throw fail('Operación no válida.', 400);
  }

  if (!['administrator', 'delivery'].includes(role)) {
    throw fail('No tienes permiso.', 403);
  }

  const observation = typeof notes === 'string' ? notes.trim() : '';

  if (observation.length > 500) {
    throw fail('La observación es demasiado larga.', 400);
  }

  if (operation === 'returns') {
    if (!['excellent', 'good', 'fair', 'damaged'].includes(condition)) {
      throw fail('Selecciona la condición del equipo.', 400);
    }

    if (condition === 'damaged' && observation.length < 10) {
      throw fail('Describe los daños encontrados.', 400);
    }
  }

  return db.runTransaction(async tx => {
    const applicationRef = db.collection('applications').doc(id);
    const actorRef = db.collection('users').doc(uid);

    const applicationSnapshot = await tx.get(applicationRef);
    const actor = await tx.get(actorRef);
    const config = await getPeriodConfigurationInTransaction(tx);

    if (!actor.exists ||
        actor.data().active !== true ||
        actor.data().role !== role) {
      throw fail('No tienes permiso.', 403);
    }

    if (!applicationSnapshot.exists) {
      throw fail('Solicitud no encontrada.', 404);
    }

    const application = applicationSnapshot.data();

    const campus = canonicalCampus(
      operation === 'delivery'
        ? application.deliveryCampus || application.loanCampus
        : application.returnCampus || application.loanCampus
    );

    if (!campus) {
      throw fail('No se pudo confirmar la sede.');
    }

    if (role === 'delivery' &&
        !canWorkAt(application, config, uid, operation, campus)) {
      throw fail('No tienes permiso para esta operación.', 403);
    }

    const equipmentId = application.equipmentId || application.assetCode;

    if (!equipmentId) {
      throw fail('La solicitud no tiene un equipo asignado.');
    }

    const equipmentRef = db.collection('inventory').doc(equipmentId);
    const equipmentSnapshot = await tx.get(equipmentRef);

    if (!equipmentSnapshot.exists) {
      throw fail('Equipo no encontrado.', 404);
    }

    const equipment = equipmentSnapshot.data();

    if (equipment.currentLoanId !== id) {
      throw fail('El equipo no corresponde a este préstamo.');
    }

    if (canonicalCampus(equipment.campus) !== campus) {
      throw fail('El equipo pertenece a otra sede.');
    }

    // Registrar entrega
    if (operation === 'delivery') {

      if (application.status !== 'approved' ||
          equipment.status !== 'reserved') {
        throw fail('El equipo no está pendiente de entrega.');
      }

      tx.update(applicationRef, {
        status: 'delivered',
        deliveredAt: serverTimestamp(),
        deliveredBy: uid,
        deliveryNotes: observation
      });

      tx.update(equipmentRef, {
        status: 'loaned',
        enabledForLoan: false,
        totalLoans: (equipment.totalLoans || 0) + 1,
        updatedAt: serverTimestamp(),
        updatedBy: uid
      });

      return { id, status: 'delivered' };
    }

    // Registrar devolución
    if (!hasActiveLoan(application) ||
        equipment.status !== 'loaned') {
      throw fail('El equipo no tiene un préstamo activo.');
    }

    if (application.pendingIncident || application.incidentPending) {
      throw fail('El préstamo tiene una incidencia pendiente.');
    }

    const notice = makeReturnNotice(application, config);
    const lateReturn = notice?.phase === 'overdue';

    const damaged = condition === 'damaged';

    const maintenance = damaged || !equipment.accessories?.charger;

    tx.update(applicationRef, {
      status: 'returned',
      returnedAt: serverTimestamp(),
      returnedBy: uid,
      actualReturnDate: dateCR(),
      returnCondition: condition,
      returnNotes: observation,
      lateReturn: notice ? lateReturn : null
    });

    tx.update(equipmentRef, {
      status: maintenance ? 'maintenance' : 'available',
      condition,
      enabledForLoan: !maintenance,
      currentLoanId: null,
      reason: damaged
        ? observation
        : maintenance ? 'Revisar cargador del equipo.' : '',
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });

    return {
      id,
      status: 'returned',
      equipmentStatus: maintenance ? 'maintenance' : 'available',
      lateReturn: notice ? lateReturn : null
    };
  });
}