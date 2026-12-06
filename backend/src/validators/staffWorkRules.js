import {applicationPeriodId,canWorkAt,isDraft} from './periodRules.js';
import {canonicalCampus} from './campusCatalog.js';
import {hasPendingPickup,hasActiveLoan} from './returnNoticeRules.js';
const returned=a=>Boolean(a.returnedAt||a.actualReturnDate||a.returnCompletedAt||a.status==='returned');
const delivered=a=>Boolean(a.deliveredAt||a.actualDeliveryDate||a.deliveryCompletedAt||hasActiveLoan(a)||returned(a));
export function equipmentOperations(applications,config,uid){
 const rows=[];
 for(const a of applications){
  if(!a||isDraft(a))continue;
  const periodId=applicationPeriodId(a);
  const deliveryCampus=canonicalCampus(a.deliveryCampus||a.loanCampus||a.academicCampus);
  const returnCampus=canonicalCampus(a.returnCampus||a.loanCampus||a.deliveryCampus||a.academicCampus);
  const base={id:a.id,studentName:a.applicantName||'Estudiante',assetCode:a.assetCode||a.equipmentAssetCode||'',status:a.status,periodId,academicTerm:a.academicTerm||periodId};
  const add=(field,campus,completed)=>{if(canWorkAt(a,config,uid,field,campus))rows.push({...base,field,campus,completed});};
  if(delivered(a))add('delivery',deliveryCampus,true);
  else if(hasPendingPickup(a))add('delivery',deliveryCampus,false);
  if(returned(a))add('returns',returnCampus,true);
  else if(hasActiveLoan(a))add('returns',returnCampus,false);
 }
 return rows;
}
