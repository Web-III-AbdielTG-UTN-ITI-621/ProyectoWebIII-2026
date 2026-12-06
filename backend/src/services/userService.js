import { getUser, saveUser } from '../models/userModel.js';
import { getApplications } from '../models/applicationModel.js';
import { cleanText, SCHOLARSHIP_TYPES } from '../validators/inputValidator.js';
import { isOngoing } from '../validators/periodRules.js';

async function lockedStatus(uid) {
  const applications=await getApplications('student',uid);
  return applications.some(isOngoing);
}
export async function getProfile(uid){
  const document=await getUser(uid);
  if(!document.exists)return null;
  const profile=document.data();
  if(profile.role!=='student')return profile;
  return {...profile,scholarshipLocked:await lockedStatus(uid)};
}
export async function updateProfile(user,input={}){
  if(!user.email_verified)throw Object.assign(new Error('Verifica tu correo antes de completar tu perfil.'),{status:403});
  const name=cleanText(input.name,120),studentNumber=cleanText(input.studentNumber,25);
  if(!name)throw Object.assign(new Error('Ingresa tu nombre.'),{status:400});
  const document=await getUser(user.uid),current=document.exists?document.data():null,staff=current&&current.role!=='student';
  const locked=current&&!staff?await lockedStatus(user.uid):false;
  const scholarshipType=locked?current.scholarshipType:input.scholarshipType;
  if(!staff&&!SCHOLARSHIP_TYPES.includes(scholarshipType))throw Object.assign(new Error('Selecciona tu condición de beca.'),{status:400});
  if(locked&&input.scholarshipType&&input.scholarshipType!==current.scholarshipType)throw Object.assign(new Error('No puedes cambiar tu condición de beca mientras tienes una solicitud o préstamo en curso.'),{status:409});
  await saveUser(user.uid,{name,studentNumber,scholarshipType:staff?undefined:scholarshipType});
  return getProfile(user.uid);
}
