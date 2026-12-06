import { db, serverTimestamp } from '../config/firebase.js';
const collection=db.collection('documents');
export async function saveDocument(data){const reference=await collection.add({...data,createdAt:serverTimestamp()});return {id:reference.id,status:data.status};}
export async function getDocuments(applicationId){const result=await collection.where('applicationId','==',applicationId).get();return result.docs.map(document=>({...document.data(),id:document.id}));}
export function getDocument(documentId){return collection.doc(documentId).get();}
export async function listOwnDocumentStatuses(userId){
  const result=await collection.where('userId','==',userId).get();
  return result.docs.map(document=>{const {applicationId,type,status,createdAt,validation,periodId}=document.data();return {id:document.id,applicationId,type,status,createdAt:createdAt?.toMillis?.()??null,validation:validation||null,periodId:periodId||null};});
}
