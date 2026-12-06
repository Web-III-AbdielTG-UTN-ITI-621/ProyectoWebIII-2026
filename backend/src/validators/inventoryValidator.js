import { canonicalCampus } from './campusCatalog.js';
export const inventoryStates = ['available','reserved','loaned','maintenance','out_of_service'];
export const manualStates = ['available','maintenance','out_of_service'];
const fail = message => Object.assign(new Error(message), {status:400});
function text(value,label,max=100,required=true){
  if(typeof value!=='string' || value.trim().length>max || (required&&!value.trim()))throw fail(`Revisa el campo ${label}.`);
  return value.trim();
}
function integer(value,label,min,max){if(!Number.isInteger(value)||value<min||value>max)throw fail(`Revisa el valor de ${label}.`);return value;}
export function equipmentInput(input,{initial=false}={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Los datos del equipo no son válidos.');
  const assetCode=text(input.assetCode,'código de activo',32).toUpperCase();
  if(!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(assetCode))throw fail('Utiliza un código de activo válido (letras, números y guiones).');
  const serialNumber=text(input.serialNumber,'número de serie',64).toUpperCase();
  if(!/^[A-Z0-9][A-Z0-9 ._-]{2,63}$/.test(serialNumber))throw fail('El número de serie no es válido.');
  const status=initial?'available':input.status;
  if(!manualStates.includes(status))throw fail('Selecciona un estado permitido.');
  if(initial&&input.status!==undefined&&input.status!=='available')throw fail('Los equipos nuevos deben estar disponibles.');
  const reason=initial?'':text(input.reason??'','motivo',500,false);
  if(status!=='available'&&!reason)throw fail('Indica el motivo por el que el equipo no está disponible.');
  const condition=input.condition;
  if(!['good','excellent','fair','damaged'].includes(condition))throw fail('Selecciona la condición del equipo.');
  if(status==='available'&&!['good','excellent','fair'].includes(condition))throw fail('Un equipo dañado no puede estar disponible.');
  if(!['SSD','HDD'].includes(input.storageType))throw fail('Selecciona el tipo de almacenamiento.');
  const campus=canonicalCampus(text(input.campus,'sede',80));
  if(!campus)throw fail('Selecciona una sede válida de la UTN.');
  const accessories=input.accessories;
  if(!accessories||['charger','case','mouse'].some(k=>typeof accessories[k]!=='boolean'))throw fail('Revisa los accesorios.');
  if(status==='available'&&!accessories.charger)throw fail('Un equipo disponible debe incluir su cargador.');
  return {assetCode,serialNumber,brand:text(input.brand,'marca',60),model:text(input.model,'modelo',100),deviceType:'laptop',processor:text(input.processor,'procesador',100),ramGB:integer(input.ramGB,'memoria RAM',2,128),storageGB:integer(input.storageGB,'almacenamiento',32,8192),storageType:input.storageType,campus,condition,status,reason:status==='available'?'':reason,accessories:{charger:accessories.charger,case:accessories.case,mouse:accessories.mouse},notes:text(input.notes??'','observaciones',500,false)};
}
