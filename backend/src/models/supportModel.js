import { db, serverTimestamp } from '../config/firebase.js';

const tickets = db.collection('supportTickets');
const fail = (message, status) => Object.assign(new Error(message), { status });
function canAccessTicket(ticket, role, userId) {
  if (ticket.userId === userId) return true;

  if (ticket.recipientId) {
    return ticket.recipientId === userId &&
      ticket.recipientRole === role;
  }

  if (role === 'administrator') return true;

  return role === 'supervisor' &&
    (!ticket.assignedTo || ticket.assignedTo === userId);
}


export async function listSupportTickets(role, userId) {
  const query = role === 'student'
    ? tickets.where('userId', '==', userId)
    : tickets;

  const snapshot = await query.get();

  return snapshot.docs
    .map(doc => ({ id: doc.id, ...doc.data() }))
    .filter(item => canAccessTicket(item, role, userId))
    .sort((a, b) =>
      (b.updatedAt?.seconds || b.updatedAt?._seconds || 0) -
      (a.updatedAt?.seconds || a.updatedAt?._seconds || 0)
    );
}

export async function readSupportTicket(id, role, userId) {
  const snapshot = await tickets.doc(id).get();

  const ticket = snapshot.exists
    ? { id: snapshot.id, ...snapshot.data() }
    : null;

  if (!ticket || !canAccessTicket(ticket, role, userId)) {
    throw fail('El reporte no está disponible.', 404);
  }

  return ticket;
}

export async function createSupportTicket(userId, name, data, attachment, id) {
  const ticket = tickets.doc(id);
  const message = ticket.collection('messages').doc();
  const batch = db.batch();

  batch.set(ticket, {
    userId,
    studentName: name,
    senderRole: data.senderRole,
    recipientId: data.recipientId,
    recipientName: data.recipientName,
    recipientRole: data.recipientRole,
    category: data.category,
    subject: data.subject,
    status: data.recipientId ? 'active' : 'open',
    assignedTo: data.recipientId || null,
    assignedName: data.recipientName || '',
    lastMessage: data.description.slice(0, 180),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  batch.set(message, {
    authorId: userId,
    authorName: name,
    authorRole: data.senderRole,
    text: data.description,
    ...attachment,
    createdAt: serverTimestamp()
  });

  await batch.commit();

  return {
    id: ticket.id,
    status: data.recipientId ? 'active' : 'open'
  };
}

export async function readSupportMessages(id) {
  const snapshot = await tickets.doc(id).collection('messages').get();
  return snapshot.docs.map(doc => {
    const { imageKey, ...data } = doc.data();
    return { id: doc.id, ...data };
  })
    .sort((a, b) => (a.createdAt?.seconds || a.createdAt?._seconds || 0) - (b.createdAt?.seconds || b.createdAt?._seconds || 0));
}

export async function readSupportMessage(id, messageId) {
  const snapshot = await tickets.doc(id).collection('messages').doc(messageId).get();
  if (!snapshot.exists || !snapshot.data().imageKey) throw fail('Imagen no encontrada.', 404);
  return snapshot.data();
}

export async function saveSupportMessage(id, userId, profile, text, attachment) {
  const ticketRef = tickets.doc(id);
  const messageRef = ticketRef.collection('messages').doc();

  await db.runTransaction(async transaction => {
    const snap = await transaction.get(ticketRef);

    if (!snap.exists) {
      throw fail('Reporte no encontrado.', 404);
    }

    const ticket = snap.data();

    if (!canAccessTicket(ticket, profile.role, userId)) {
      throw fail('Reporte no disponible.', 404);
    }

    if (ticket.status === 'resolved') {
      throw fail('Esta conversación ya está cerrada.', 409);
    }

    const update = {
      lastMessage: text ? text.slice(0, 180) : 'Imagen adjunta',
      updatedAt: serverTimestamp()
    };

    if (ticket.userId !== userId && !ticket.assignedTo) {
      Object.assign(update, {
        assignedTo: userId,
        assignedName: profile.name || 'Usuario',
        status: 'active'
      });
    }

    transaction.create(messageRef, {
      authorId: userId,
      authorName: profile.name || 'Usuario',
      authorRole: profile.role,
      text,
      ...attachment,
      createdAt: serverTimestamp()
    });

    transaction.update(ticketRef, update);
  });

  return { id: messageRef.id };
}

export async function claimSupportTicket(id, userId, name, role) {
  const ref = tickets.doc(id);

  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);

    if (!snapshot.exists) {
      throw fail('Reporte no encontrado.', 404);
    }

    const data = snapshot.data();

    if (!canAccessTicket(data, role, userId)) {
      throw fail('Reporte no disponible.', 404);
    }

    if (data.recipientId) {
      throw fail('Esta conversación tiene un destinatario específico.', 409);
    }

    if (data.status === 'resolved') {
      throw fail('El reporte ya está resuelto.', 409);
    }

    if (data.assignedTo && data.assignedTo !== userId) {
      throw fail('Otro usuario ya atiende este reporte.', 409);
    }

    if (!data.assignedTo) {
      transaction.update(ref, {
        assignedTo: userId,
        assignedName: name || 'Supervisión',
        status: 'active',
        updatedAt: serverTimestamp()
      });
    }
  });

  return { id, status: 'active' };
}

export async function closeSupportTicket(id, userId, role) {
  const ref = tickets.doc(id);

  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);

    if (!snapshot.exists) {
      throw fail('Reporte no encontrado.', 404);
    }

    const data = snapshot.data();

    if (!canAccessTicket(data, role, userId)) {
      throw fail('Reporte no disponible.', 404);
    }

    if (data.recipientId) {
      if (data.recipientId !== userId) {
        throw fail('Solo el destinatario puede cerrar la conversación.', 403);
      }
    } else if (role !== 'administrator' && data.assignedTo !== userId) {
      throw fail('Este reporte no está asignado a tu cuenta.', 403);
    }

    if (data.status !== 'resolved') {
      transaction.update(ref, {
        status: 'resolved',
        resolvedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  });

  return { id, status: 'resolved' };
}
