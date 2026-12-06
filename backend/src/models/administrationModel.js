import {phaseState,staffFields} from '../validators/periodRules.js';
import { auth,db,serverTimestamp } from '../config/firebase.js';
export const roles=['student','administrator','supervisor','technician','delivery'];
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const users=db.collection('users');
export async function listManagedUsers(){
  const profiles=await users.get();
  const authUsers=new Map();
  let pageToken;
  do {
    const page=await auth.listUsers(1000,pageToken);
    for(const account of page.users)authUsers.set(account.uid,account);
    pageToken=page.pageToken;
  } while(pageToken);
  const profileMap=new Map(profiles.docs.map(doc=>[doc.id,doc.data()]));
  const ids=new Set([...profileMap.keys(),...authUsers.keys()]);
  return [...ids].map(uid=>{
    const p=profileMap.get(uid),a=authUsers.get(uid);
    return {uid,name:p?.name||a?.displayName||'Sin nombre',email:a?.email||'',emailVerified:a?.emailVerified===true,authExists:Boolean(a),authDisabled:a?.disabled===true,profileExists:Boolean(p),role:p?.role||'student',active:p?p.active===true:Boolean(a&&a.emailVerified===true&&!a.disabled),studentNumber:p?.role==='student'?p.studentNumber||'':''};
  }).sort((a,b)=>a.name.localeCompare(b.name,'es')||a.email.localeCompare(b.email,'es'));
}
// Direct administrator action; not proof that an email link was opened.
// Verification alone permits onboarding, but never grants a role or undoes a block.
// An explicit administrative access update can initialize a missing profile.
export async function verifyManagedEmail(actorUid,uid,input){
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/'))throw fail('Usuario no encontrado.',404);
  if(actorUid===uid)throw fail('No puedes verificar tu propia cuenta.',409);
  const expected=typeof input?.email==='string'?input.email.trim().toLowerCase():'';
  if(!expected)throw fail('El correo de la cuenta es obligatorio. Actualiza el listado.');
  const actor=await users.doc(actorUid).get();
  if(!actor.exists||actor.data().role!=='administrator'||actor.data().active!==true)throw fail('No tienes permiso para verificar cuentas.',403);
  let account;try{account=await auth.getUser(uid);}catch(e){if(e.code==='auth/user-not-found')throw fail('La cuenta de acceso ya no existe.',404);throw e;}
  if(!account.email||account.email.trim().toLowerCase()!==expected)throw fail('El correo cambió o no está disponible. Actualiza el listado.',409);
  if(account.disabled)throw fail('La cuenta está deshabilitada en Firebase Authentication.',409);
  if(account.emailVerified)return {uid,emailVerified:true,alreadyVerified:true};
  // Record the intent before the Auth write, since Firestore and Auth cannot share one transaction.
  const audit=db.collection('administrationHistory').doc();
  await audit.create({action:'user_email_verification',status:'pending',targetUid:uid,actorUid,email:account.email,method:'administrator_direct',createdAt:serverTimestamp()});
  try{
    const latest=await auth.getUser(uid);
    if(latest.disabled||latest.email?.trim().toLowerCase()!==expected)throw fail('La cuenta cambió. Actualiza el listado.',409);
    if(!latest.emailVerified)await auth.updateUser(uid,{emailVerified:true});
  }catch(error){
    try{await audit.update({status:'failed',finishedAt:serverTimestamp()});}catch{ /* pending audit retained */ }
    throw error;
  }
  // If this write fails, retain the initial audit record and report uncertainty rather than undoing verification.
  try{await audit.update({status:'completed',finishedAt:serverTimestamp()});}catch{throw fail('El correo fue marcado como verificado, pero no se pudo finalizar el registro de auditoría. Actualiza el listado.',503);}
  return {uid,emailVerified:true};
}
export async function changeManagedUser(actorUid,uid,input){
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/'))throw fail('Usuario no encontrado.',404);
  if(actorUid===uid)throw fail('No puedes modificar tu propio rol o acceso.',409);
  if(!roles.includes(input?.role)||typeof input?.active!=='boolean')throw fail('Selecciona un rol y estado válidos.');
  let account;try{account=await auth.getUser(uid);}catch(e){if(e.code==='auth/user-not-found')throw fail('La cuenta de acceso ya no existe.',404);throw e;}
  if(input.active&&(account.disabled||!account.emailVerified))throw fail('La cuenta debe estar habilitada y tener el correo verificado.',409);
  return db.runTransaction(async tx=>{
    const actor=await tx.get(users.doc(actorUid));const ref=users.doc(uid);const target=await tx.get(ref);
    if(!actor.exists||actor.data().role!=='administrator'||actor.data().active!==true)throw fail('No tienes permiso para realizar esta operación.',403);
    if(!target.exists&&(account.disabled||!account.emailVerified))throw fail('Verifica y habilita la cuenta antes de administrar su acceso.',409);
    const previous=target.exists?target.data():{role:'student',active:account.emailVerified===true&&!account.disabled};
    if(target.exists&&previous.role===input.role&&Boolean(previous.active)===input.active)return {uid};
    if(previous.role==='student'&&(input.role!=='student'||!input.active)){
      const apps=await tx.get(db.collection('applications').where('userId','==',uid));
      if(apps.docs.some(d=>!['rejected','returned','cancelled','closed','completed','finalized'].includes(d.data().status)))throw fail('El estudiante tiene una solicitud o préstamo en curso. Resuelve el trámite antes de cambiar su rol o acceso.',409);
    }
    if(['supervisor','delivery','technician'].includes(previous.role)&&(input.role!==previous.role||!input.active)){
      const config=await tx.get(db.collection('applicationPeriods').doc('configuration'));
      if(config.exists&&Object.values(config.data().periods||{}).some(p=>phaseState(p).phase!=='closed'&&Object.values(p.staff||{}).some(s=>Object.entries(staffFields).some(([field,role])=>role===previous.role&&s[field]?.includes(uid)))))throw fail('El usuario tiene asignaciones vigentes. Reasigna sus actividades antes de cambiar su rol o acceso.',409);
    }
    const changes={role:input.role,active:input.active,updatedAt:serverTimestamp(),updatedBy:actorUid};
    if(target.exists)tx.update(ref,changes);
    else tx.create(ref,{...changes,name:account.displayName?.trim().slice(0,120)||account.email||'Sin nombre',studentNumber:'',createdAt:serverTimestamp()});
    tx.create(db.collection('administrationHistory').doc(),{action:'user_access_updated',targetUid:uid,actorUid,profileCreated:!target.exists,previousRole:target.exists?previous.role||null:null,previousActive:previous.active===true,role:input.role,active:input.active,createdAt:serverTimestamp()});return {uid};
  });
}
