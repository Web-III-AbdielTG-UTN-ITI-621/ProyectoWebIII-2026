import {isDraft,isFinished} from './periodPresentation.js';
export const recordTerm=a=>a?.periodId||a?.academicTerm||a?.periodSnapshot?.id||a?.periodSnapshot?.academicTerm||'';
export const availableTerms=rows=>[...new Set(rows.map(recordTerm).filter(Boolean))].sort((a,b)=>b.slice(-4).localeCompare(a.slice(-4))||b.localeCompare(a));
export const recordState=a=>isDraft(a)?'draft':isFinished(a)?'completed':'pending';
export function filterHistory(rows,term,scope,state=recordState){return rows.filter(a=>(term==='all'||(term==='unknown'?!recordTerm(a):recordTerm(a)===term))&&(scope==='all'||state(a)===scope));}
