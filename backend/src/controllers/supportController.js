import { listTickets, createTicket, getTicket, sendTicketMessage, getTicketImage, claimTicket, resolveTicket } from '../services/supportService.js';
import { listRecipients } from '../services/supportService.js';

export async function list(request, response, next) {
  try { response.json(await listTickets(request.profile.role, request.user.uid)); }
  catch (error) { next(error); }
}

export async function create(request, response, next) {
  try { response.status(201).json(await createTicket(request.user.uid, request.profile, request.body, request.file)); }
  catch (error) { next(error); }
}

export async function detail(request, response, next) {
  try { response.json(await getTicket(request.params.id, request.profile.role, request.user.uid)); }
  catch (error) { next(error); }
}

export async function reply(request, response, next) {
  try { response.status(201).json(await sendTicketMessage(request.params.id, request.user.uid, request.profile, request.body, request.file)); }
  catch (error) { next(error); }
}

export async function image(request, response, next) {
  try {
    const file = await getTicketImage(request.params.id, request.params.messageId, request.profile.role, request.user.uid);
    response.set({ 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
    file.stream.on('error', next);
    file.stream.pipe(response);
  } catch (error) { next(error); }
}

export async function claim(request, response, next) {
  try { response.json(await claimTicket(request.params.id, request.user.uid, request.profile)); }
  catch (error) { next(error); }
}

export async function resolve(request, response, next) {
  try { response.json(await resolveTicket(request.params.id, request.user.uid, request.profile)); }
  catch (error) { next(error); }
}

export async function recipients(request, response, next) {
  try {
    response.json(
      await listRecipients(request.profile.role, request.user.uid)
    );
  } catch (error) {
    next(error);
  }
}
