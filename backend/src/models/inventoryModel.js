import { db,serverTimestamp } from '../config/firebase.js';
import { equipmentInput } from '../validators/inventoryValidator.js';
const collection=db.collection('inventory');
const fail=(message,status=409)=>Object.assign(new Error(message),{status});
const lock=db.collection('administration').doc('inventory');
const safe=d=>{const r=d.data();return {id:d.id,assetCode:r.assetCode,serialNumber:r.serialNumber,brand:r.brand,model:r.model,deviceType:r.deviceType,processor:r.processor,ramGB:r.ramGB,storageGB:r.storageGB,storageType:r.storageType,campus:r.campus,condition:r.condition,status:r.status,reason:r.reason||'',accessories:r.accessories,notes:r.notes||'',currentLoanId:r.currentLoanId||null,totalLoans:r.totalLoans||0};};
async function verifyAdmin(tx,uid){const actor=await tx.get(db.collection('users').doc(uid));if(!actor.exists||actor.data().active!==true||actor.data().role!=='administrator')throw fail('No tienes permiso para realizar esta operación.',403);}
export async function listInventory(role){
  const query=role==='administrator'?collection:collection.where('status','==','available');
  const result=await query.get();
  return result.docs.filter(d=>role==='administrator'||d.data().enabledForLoan!==false).map(safe).sort((a,b)=>a.assetCode.localeCompare(b.assetCode));
}
export async function addInventory(input,uid){
  const data=equipmentInput(input,{initial:true});
  return db.runTransaction(async tx=>{
    await verifyAdmin(tx,uid);await tx.get(lock);const all=await tx.get(collection);
    if(all.docs.some(d=>d.id===data.assetCode||d.data().assetCode===data.assetCode||d.data().serialNumber===data.serialNumber))throw fail('Ya existe un equipo con ese código de activo o número de serie.');
    tx.create(collection.doc(data.assetCode),{...data,enabledForLoan:true,currentLoanId:null,totalLoans:0,createdAt:serverTimestamp(),createdBy:uid,updatedAt:serverTimestamp(),updatedBy:uid});
    tx.set(lock,{updatedAt:serverTimestamp()},{merge:true});return {id:data.assetCode};
  });
}
export async function editInventory(id,input,uid){
  if(!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(id))throw fail('Equipo no encontrado.',404);
  return db.runTransaction(async tx=>{
    await verifyAdmin(tx,uid);await tx.get(lock);const ref=collection.doc(id);const snap=await tx.get(ref);if(!snap.exists)throw fail('Equipo no encontrado.',404);
    const old=snap.data();
    if(old.currentLoanId||['reserved','loaned'].includes(old.status))throw fail('El equipo tiene una reserva o préstamo. No se puede modificar desde el inventario.');
    const data=equipmentInput({...input,assetCode:old.assetCode});
    if(data.serialNumber!==old.serialNumber)throw fail('El número de serie de un activo registrado no se puede cambiar.');
    tx.update(ref,{...data,enabledForLoan:data.status==='available',updatedAt:serverTimestamp(),updatedBy:uid});
    tx.set(lock,{updatedAt:serverTimestamp()},{merge:true});return {id};
  });
}
