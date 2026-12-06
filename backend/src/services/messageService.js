import { getApplication } from '../models/applicationModel.js';
import { listMessages, saveMessage } from '../models/messageModel.js';

async function checkAccess(applicationId, userId, role) {
  const snapshot = await getApplication(applicationId);
  if (!snapshot.exists || (role === 'student' && snapshot.data().userId !== userId)) {
    throw Object.assign(new Error('Application not found.'), { status: 404 });
  }
  return snapshot.data();
}

export async function getConversation(applicationId, userId, role) {
  await checkAccess(applicationId, userId, role);
  return listMessages(applicationId);
}

export async function postMessage(applicationId, text, userId, profile) {
  await checkAccess(applicationId, userId, profile.role);
  const content = typeof text === 'string' ? text.trim() : '';
  if (content.length < 2 || content.length > 1000) {
    throw Object.assign(new Error('Enter a message of 2 to 1000 characters.'), { status: 400 });
  }
  return saveMessage({
    applicationId, text: content, authorId: userId,
    authorName: profile.name || '', authorRole: profile.role
  });
}
