import pdfLib from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { inventoryStates } from '../validators/inventoryValidator.js';
import { campusLabels, campusLabel, canonicalCampus, matchesCampus } from '../validators/campusCatalog.js';
const { PDFDocument, StandardFonts, rgb } = pdfLib;
const labels = {available:'Disponible',reserved:'Reservado',loaned:'En préstamo',maintenance:'En mantenimiento',out_of_service:'Fuera de servicio',all:'Todos los estados',unavailable:'No disponibles'};
const conditions = {excellent:'Óptima',good:'Buena',fair:'Regular',damaged:'Con daños'};
const norm = value => String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
export function selectInventoryReport(records,filter='all',search='',campus='all') {
  if (!['all','unavailable',...inventoryStates].includes(filter) || typeof search !== 'string' || search.length>200 || typeof campus !== 'string' || (campus!=='all'&&!own(campusLabels,campus))) {
    throw Object.assign(new Error('Revisa los filtros del reporte.'),{status:400});
  }
  const q=norm(search.trim());
  return records.filter(r=>matchesCampus(r.campus,campus) && (filter==='all'||(filter==='unavailable'?!['available','loaned'].includes(r.status):r.status===filter)) && norm(`${r.assetCode} ${r.brand} ${r.model} ${r.serialNumber}`).includes(q));
}
const logoPath=new URL('../../../frontend/src/assets/apoyotec-logo.png',import.meta.url);
const locale = (a,b)=>String(a??'').localeCompare(String(b??''),'es',{sensitivity:'base',numeric:true});
const val = value => value===null||value===undefined||value===''?'—':String(value);
const accessoryText = record => record.accessories && typeof record.accessories==='object' ? Object.entries({charger:'Cargador',case:'Estuche',mouse:'Ratón'}).filter(([k])=>record.accessories[k]===true).map(([,v])=>v).join(', ')||'Ninguno' : 'Sin registrar';
export async function createInventoryReport(records,{filter='all',search='',campus='all',actor='Administrador',now=new Date()}={}) {
  const rows=selectInventoryReport(records,filter,search,campus).sort((a,b)=>locale(a.brand,b.brand)||locale(a.assetCode,b.assetCode));
  const groups=new Map();
  for(const record of rows){const brand=String(record.brand||'Sin marca').trim()||'Sin marca',key=norm(brand);if(!groups.has(key))groups.set(key,{brand,rows:[]});groups.get(key).rows.push(record);}
  const pdf=await PDFDocument.create();
  pdf.setTitle('Reporte de inventario - ApoyoTec');pdf.setAuthor('ApoyoTec');pdf.setCreationDate(now);
  const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo=await pdf.embedPng(await readFile(logoPath));
  const ink=rgb(.145,.212,.267),muted=rgb(.34,.40,.43),orange=rgb(.72,.345,.165),line=rgb(.86,.88,.88),pale=rgb(.94,.95,.95),white=rgb(1,1,1);
  const W=841.89,H=595.28,M=32,usable=W-2*M,bottom=48;
  const cols=[['Activo',65],['N.º de serie',100],['Modelo',104],['Procesador',112],['RAM / disco',76],['Sede',80],['Condición',60],['Estado',95],['Accesorios',85.89]];
  const stamp=new Intl.DateTimeFormat('es-CR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Costa_Rica'}).format(now);
  const scope=campus==='all'?'Todas las sedes':campusLabel(campus);
  const printable=(v,font=regular)=>Array.from(String(v??'').replace(/\s+/g,' ').trim()).map(c=>{try{font.encodeText(c);return c;}catch{return '?';}}).join('');
  function wrap(v,width,size,font=regular){
    const result=[];let current='';
    for(const word of printable(v,font).split(' ')){
      if(!word)continue;
      const combined=current?`${current} ${word}`:word;
      if(font.widthOfTextAtSize(combined,size)<=width){current=combined;continue;}
      if(current){result.push(current);current='';}
      for(const char of word){if(current&&font.widthOfTextAtSize(current+char,size)>width){result.push(current);current='';}current+=char;}
    }
    if(current||!result.length)result.push(current);return result;
  }
  function fit(v,width,size,font=regular){const text=printable(v,font);if(font.widthOfTextAtSize(text,size)<=width)return text;let s=text;while(s&&font.widthOfTextAtSize(s+'...',size)>width)s=s.slice(0,-1);return s+'...';}
  const draw=(page,v,x,y,size=9,font=regular,color=ink)=>page.drawText(printable(v,font),{x,y,size,font,color});
  const hr=(page,y,color=line,thickness=.5)=>page.drawLine({start:{x:M,y},end:{x:W-M,y},thickness,color});
  const right=(page,v,y,size=9,font=regular,color=ink)=>{const s=printable(v,font);draw(page,s,W-M-font.widthOfTextAtSize(s,size),y,size,font,color);};
  let page,y;
  function newPage(){
    page=pdf.addPage([W,H]);const dim=logo.scaleToFit(140,43);
    page.drawImage(logo,{x:M,y:H-22-dim.height,width:dim.width,height:dim.height});
    draw(page,'Reporte de inventario',M+158,H-37,19,bold);
    draw(page,'Programa de préstamo de equipos',M+158,H-54,10,regular,muted);
    right(page,`Emisión: ${stamp}`,H-35,9,regular,muted);
    right(page,fit(`Generado por: ${actor}`,270,9),H-50,9,regular,muted);
    hr(page,H-75,orange,1.15);
    draw(page,`Sede: ${scope}`,M,H-92,10,bold);
    draw(page,`Estado: ${labels[filter]}`,M+350,H-92,10,regular,muted);
    let cursor=H-106;
    if(search.trim())for(const text of wrap(`Búsqueda: ${search.trim()}`,usable,9)){draw(page,text,M,cursor,9,regular,muted);cursor-=12;}
    y=cursor-8;
  }
  function groupHeading(brand,continued=false){
    page.drawRectangle({x:M,y:y-21,width:usable,height:21,color:ink});
    draw(page,fit(`${brand}${continued?' (continuación)':''}`,usable-16,10,bold),M+7,y-14,10,bold,white);y-=21;
    page.drawRectangle({x:M,y:y-23,width:usable,height:23,color:pale});
    let x=M;for(const [label,width] of cols){draw(page,label,x+5,y-15,8.5,bold);x+=width;}y-=23;
  }
  function rowData(r){
    const campusName=canonicalCampus(r.campus)||val(r.campus);
    const memory=Number.isFinite(r.ramGB)?`${r.ramGB} GB RAM`:'RAM: —';
    const disk=Number.isFinite(r.storageGB)?`${r.storageGB} GB ${val(r.storageType)}`:'Disco: —';
    const values=[val(r.assetCode),val(r.serialNumber),val(r.model),val(r.processor),`${memory}\n${disk}`,campusName,conditions[r.condition]||val(r.condition),labels[r.status]||val(r.status),accessoryText(r)];
    const cellLines=values.map((v,i)=>String(v).split('\n').flatMap(part=>wrap(part,cols[i][1]-10,8.5)));
    const detail=r.reason&&r.status!=='available'?wrap(`Motivo: ${r.reason}`,usable-16,8.5):[];
    return {cellLines,detail,height:Math.max(27,Math.max(...cellLines.map(a=>a.length))*11+12)+(detail.length?detail.length*11+5:0)};
  }
  function renderRow(data){
    const {cellLines,detail,height}=data;let x=M;
    cellLines.forEach((texts,i)=>{texts.forEach((text,j)=>draw(page,text,x+5,y-12-j*11,8.5,regular,ink));x+=cols[i][1];});
    const bodyHeight=Math.max(27,Math.max(...cellLines.map(a=>a.length))*11+12);
    detail.forEach((text,j)=>draw(page,text,M+7,y-bodyHeight-8-j*11,8.5,regular,muted));
    y-=height;hr(page,y);
  }
  newPage();
  const brandGroups=[...groups.values()];
  for(const [groupIndex,group] of brandGroups.entries()){
    const data=group.rows.map(rowData);
    const endSpace=30+(groupIndex===brandGroups.length-1?29:0);
    const firstNeeded=44+data[0].height+(data.length===1?endSpace:0);
    if(y-firstNeeded<bottom)newPage();
    groupHeading(group.brand);
    data.forEach((row,index)=>{
      const isLast=index===data.length-1;
      if(y-row.height-(isLast?endSpace:0)<bottom){newPage();groupHeading(group.brand,true);}
      renderRow(row);
    });
    y-=15;right(page,`Subtotal ${fit(group.brand,usable-160,9,bold)}: ${group.rows.length} equipo${group.rows.length===1?'':'s'}`,y,9,bold);y-=15;
  }
  if(!rows.length){draw(page,'No hay equipos que coincidan con la consulta.',M,y-12,10,regular,muted);y-=30;}
  if(y-29<bottom)newPage();
  hr(page,y,ink,.8);right(page,`Total de registros: ${rows.length}`,y-18,11,bold);
  const pages=pdf.getPages();pages.forEach((p,i)=>{hr(p,34);draw(p,'ApoyoTec | Gestión de inventario',M,19,8,regular,muted);right(p,`Página ${i+1} de ${pages.length}`,19,8,regular,muted);});
  return Buffer.from(await pdf.save());
}
