import { getProfile, updateProfile } from '../services/userService.js';

export async function myProfile(request, response, next) {
  try { response.json(await getProfile(request.user.uid)); }
  catch (error) { next(error); }
}

export async function saveProfile(request, response, next) {
  try { response.json(await updateProfile(request.user, request.body)); }
  catch (error) { next(error); }
}
