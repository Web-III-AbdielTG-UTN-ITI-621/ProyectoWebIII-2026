import { getConversation, postMessage } from '../services/messageService.js';

export async function list(request, response, next) {
  try { response.json(await getConversation(request.params.id, request.user.uid, request.profile.role)); }
  catch (error) { next(error); }
}

export async function create(request, response, next) {
  try { response.status(201).json(await postMessage(request.params.id, request.body.text, request.user.uid, request.profile)); }
  catch (error) { next(error); }
}
