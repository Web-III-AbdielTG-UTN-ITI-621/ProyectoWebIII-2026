import { getApplications } from '../models/applicationModel.js';
import { getPeriodConfiguration } from '../models/periodModel.js';
import { findAcademicRecord } from '../models/academicRecordModel.js';
import { hasActiveLoan, makeReturnNotice, legacyAcademicCampus, returnLocation, hasPendingPickup, makePickupNotice } from '../validators/returnNoticeRules.js';
import { dateCR } from '../validators/periodRules.js';
export async function listReturnNotices(user){
 const own=(await getApplications('student',user.uid)).filter(a=>hasActiveLoan(a)||hasPendingPickup(a));if(!own.length)return {notices:[]};
 const config=await getPeriodConfiguration(),today=dateCR();let record=null;
 if(own.some(a=>!returnLocation(a)))try{record=await findAcademicRecord(user.email||'',user.uid);}catch{}
 return {notices:own.map(a=>(hasActiveLoan(a)?makeReturnNotice:makePickupNotice)(a,config,{today,legacyCampus:legacyAcademicCampus(a,record)})).filter(Boolean)};
}
