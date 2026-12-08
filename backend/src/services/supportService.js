import { randomUUID } from 'node:crypto';
import { uploadFile, readFileStream } from '../config/r2.js';
import { validateSupportTicket, validateSupportMessage, checkSupportImage } from '../validators/supportValidator.js';
import {
  listSupportTickets, readSupportTicket, createSupportTicket, readSupportMessages,
  readSupportMessage, saveSupportMessage, claimSupportTicket, closeSupportTicket
} from '../models/supportModel.js';
import { db } from '../config/firebase.js';

const fail = (message, status) => Object.assign(new Error(message), { status });

export async function listRecipients(role, userId) {
  const allowedRoles = role === 'student'
    ? ['supervisor', 'technician', 'delivery']
    : role === 'administrator'
      ? ['administrator']
      : [];

  if (!allowedRoles.length) return [];

  const snapshot = await db.collection('users')
    .where('active', '==', true)
    .get();

  return snapshot.docs
    .filter(doc =>
      doc.id !== userId &&
      allowedRoles.includes(doc.data().role)
    )
    .map(doc => ({
      id: doc.id,
      name: doc.data().name || 'Usuario',
      role: doc.data().role
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function saveImage(ticketId, file) {
  const image = checkSupportImage(file);
  if (!image) return { hasImage: false };
  const imageKey = `private/support/${ticketId}/${randomUUID()}.${image.extension}`;
  await uploadFile(imageKey, file.buffer, image.type);
  return { hasImage: true, imageKey, imageType: image.type };
}

export function listTickets(role, userId) {
  return listSupportTickets(role, userId);
}

export async function createTicket(userId, profile, body, file) {
  const data = validateSupportTicket(body);

  const recipientId = typeof body.recipientId === 'string'
    ? body.recipientId.trim()
    : '';

  let recipient = null;

  if (recipientId) {
    const recipients = await listRecipients(profile.role, userId);

    recipient = recipients.find(item => item.id === recipientId);

    if (!recipient) {
      throw fail('El destinatario no está disponible.', 400);
    }
  } else if (profile.role !== 'student') {
    throw fail('Seleccioná un destinatario.', 400);
  }

  checkSupportImage(file);

  const id = randomUUID();
  const attachment = await saveImage(id, file);

  return createSupportTicket(
    userId,
    profile.name || 'Usuario',
    {
      ...data,
      senderRole: profile.role,
      recipientId: recipient?.id || null,
      recipientName: recipient?.name || '',
      recipientRole: recipient?.role || 'supervisor'
    },
    attachment,
    id
  );
}

export async function getTicket(id, role, uid) {
  const ticket = await readSupportTicket(id, role, uid);
  return { ticket, messages: await readSupportMessages(id) };
}

export async function sendTicketMessage(id, uid, profile, body, file) {
  const text = validateSupportMessage(body, !!file);
  await readSupportTicket(id, profile.role, uid);
  const image = checkSupportImage(file);
  const attachment = image ? await saveImage(id, file) : { hasImage: false };
  return saveSupportMessage(id, uid, profile, text, attachment);
}

export async function getTicketImage(id, messageId, role, uid) {
  await readSupportTicket(id, role, uid);
  const message = await readSupportMessage(id, messageId);
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(message.imageType)) throw fail('Imagen no disponible.', 404);
  return { stream: await readFileStream(message.imageKey), contentType: message.imageType };
}

export async function claimTicket(id, uid, profile) {
  await readSupportTicket(id, profile.role, uid);
  return claimSupportTicket(id, uid, profile.name, profile.role);
}

export async function resolveTicket(id, uid, profile) {
  await readSupportTicket(id, profile.role, uid);
  return closeSupportTicket(id, uid, profile.role);
}
