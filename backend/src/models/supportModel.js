import { db, serverTimestamp } from '../config/firebase.js';

const tickets = db.collection('supportTickets');
const fail = (message, status) => Object.assign(new Error(message), { status });

export async function listSupportTickets(role, userId) {
  const query = role === 'student' ? tickets.where('userId', '==', userId) : tickets;
  const snapshot = await query.get();
  return snapshot.docs
    .map(doc => ({ id: doc.id, ...doc.data() }))
    .filter(item => role === 'student' || role === 'administrator' || !item.assignedTo || item.assignedTo === userId)
    .sort((a, b) => (b.updatedAt?.seconds || b.updatedAt?._seconds || 0) - (a.updatedAt?.seconds || a.updatedAt?._seconds || 0));
}

export async function readSupportTicket(id, role, userId) {
  const snapshot = await tickets.doc(id).get();
  const ticket = snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : null;
  const allowed = ticket && (role === 'student' && ticket.userId === userId || role === 'administrator' || role === 'supervisor' && (!ticket.assignedTo || ticket.assignedTo === userId));
  if (!allowed) throw fail('El reporte no está disponible.', 404);
  return ticket;
}

export async function createSupportTicket(userId, name, data, attachment, id) {
  const ticket = tickets.doc(id);
  const message = ticket.collection('messages').doc();
  const batch = db.batch();
  batch.set(ticket, {
    userId, studentName: name, category: data.category, subject: data.subject,
    status: 'open', assignedTo: null, assignedName: '',
    lastMessage: data.description.slice(0, 180), createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  batch.set(message, {
    authorId: userId, authorName: name, authorRole: 'student',
    text: data.description, ...attachment, createdAt: serverTimestamp()
  });
  await batch.commit();
  return { id: ticket.id, status: 'open' };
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
  const isStudent = profile.role === 'student';
  await db.runTransaction(async transaction => {
    const snap = await transaction.get(ticketRef);
    if (!snap.exists) throw fail('Reporte no encontrado.', 404);
    const ticket = snap.data();
    if (isStudent ? ticket.userId !== userId : profile.role !== 'administrator' && ticket.assignedTo && ticket.assignedTo !== userId) throw fail('Reporte no disponible.', 404);
    if (ticket.status === 'resolved') throw fail('Esta conversación ya está cerrada.', 409);
    const update = { lastMessage: text ? text.slice(0, 180) : 'Imagen adjunta', updatedAt: serverTimestamp() };
    if (!isStudent && !ticket.assignedTo) Object.assign(update, { assignedTo: userId, assignedName: profile.name || 'Supervisión', status: 'active' });
    transaction.create(messageRef, {
      authorId: userId, authorName: profile.name || (isStudent ? 'Estudiante' : 'Supervisión'),
      authorRole: profile.role, text, ...attachment, createdAt: serverTimestamp()
    });
    transaction.update(ticketRef, update);
  });
  return { id: messageRef.id };
}

export async function claimSupportTicket(id, userId, name, role) {
  const ref = tickets.doc(id);
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw fail('Reporte no encontrado.', 404);
    const data = snapshot.data();
    if (data.status === 'resolved') throw fail('El reporte ya está resuelto.', 409);
    if (data.assignedTo && data.assignedTo !== userId && role !== 'administrator') throw fail('Otro supervisor ya atiende este reporte.', 409);
    if (!data.assignedTo) transaction.update(ref, { assignedTo: userId, assignedName: name || 'Supervisión', status: 'active', updatedAt: serverTimestamp() });
  });
  return { id, status: 'active' };
}

export async function closeSupportTicket(id, userId, role) {
  const ref = tickets.doc(id);
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw fail('Reporte no encontrado.', 404);
    const data = snapshot.data();
    if (role !== 'administrator' && data.assignedTo !== userId) throw fail('Este reporte no está asignado a tu cuenta.', 403);
    if (data.status !== 'resolved') transaction.update(ref, { status: 'resolved', resolvedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  return { id, status: 'resolved' };
}
