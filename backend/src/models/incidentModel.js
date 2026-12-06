import { db, serverTimestamp } from '../config/firebase.js';

const collection = db.collection('incidents');

export async function getIncidents(role, userId) {
  const query = role === 'student' ? collection.where('userId', '==', userId) : collection;
  const snapshot = await query.get();
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}

export async function saveIncident(data) {
  const reference = await collection.add({ ...data, status: 'open', createdAt: serverTimestamp() });
  return { id: reference.id, status: 'open' };
}

export async function resolveIncident(id) {
  const reference = collection.doc(id);
  const snapshot = await reference.get();
  if (!snapshot.exists) throw Object.assign(new Error('Report not found.'), { status: 404 });
  await reference.update({ status: 'resolved', resolvedAt: serverTimestamp() });
  return { id, status: 'resolved' };
}
