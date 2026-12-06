import { db, serverTimestamp } from '../config/firebase.js';

const collection = db.collection('messages');

export async function listMessages(applicationId) {
  const snapshot = await collection.where('applicationId', '==', applicationId).get();
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
}

export async function saveMessage(data) {
  const reference = await collection.add({ ...data, createdAt: serverTimestamp() });
  return { id: reference.id };
}
