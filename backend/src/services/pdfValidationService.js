import pdfLib from 'pdf-lib';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
const { PDFDocument, PDFTextField, PDFCheckBox } = pdfLib;
import { readFileStream } from '../config/r2.js';
import { getTemplatePath } from './templateService.js';
import { validateCompleteness, templateFieldNames } from '../validators/templateCompleteness.js';
import { norm, issue, validationError, validateApplicationFields, validateEnrollmentRows, isEnrollmentDocument } from '../validators/academicDocumentRules.js';

const require=createRequire(import.meta.url);
export const requiresAcademicValidation=type=>type==='enrollment'||type==='application';
const result=(status,notes=[])=>({status,notes,version:2});
function invalid(code,message){throw validationError([issue('file',code,message)]);}
export async function readBuffer(key){
  const stream=await readFileStream(key);
  const chunks=[];let size=0;
  for await(const chunk of stream){size+=chunk.length;if(size>16*1024*1024)throw new Error('PDF exceeds reference size limit');chunks.push(Buffer.from(chunk));}
  return Buffer.concat(chunks);
}
// Inspect visual pixels, not just extracted text. Transparent pixels count as white.
export function hasVisibleInk(rgba){
  let faint=0;
  for(let i=0;i<rgba.length;i+=4){
    const alpha=rgba[i+3]/255;
    const darkness=(255-Math.min(rgba[i],rgba[i+1],rgba[i+2]))*alpha;
    if(darkness>=30)return true;
    if(darkness>=5&&++faint>=4)return true;
  }
  return false;
}
const serviceUnavailable=()=>Object.assign(new Error('No fue posible comprobar el documento. Inténtalo nuevamente.'),{status:503});
function pdfFailure(error){
  if(error?.status)throw error;
  if(error?.name==='PasswordException'||/encrypted|password/i.test(error?.message||''))invalid('password_pdf','Adjunta una versión del PDF sin contraseña.');
  if(['InvalidPDFException','FormatError','MissingPDFException','UnknownErrorException'].includes(error?.name))invalid('unreadable_pdf','No se pudo abrir el documento. Adjunta un PDF en buen estado.');
  throw serviceUnavailable();
}
async function pdfRows(bytes,{visual=false,extractText=true,regions={}}={}){
  let getDocument,createCanvas,assetRoot;
  try{
    // Load the Node renderer before PDF.js, which also uses its canvas implementation.
    if(visual){const canvas=await import('@napi-rs/canvas');createCanvas=canvas.createCanvas||canvas.default?.createCanvas;if(!createCanvas)throw new Error('Canvas unavailable');}
    ({getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs'));
    assetRoot=dirname(require.resolve('pdfjs-dist/package.json'));
  }catch{throw serviceUnavailable();}
  const task=getDocument({data:Uint8Array.from(bytes),disableFontFace:false,isEvalSupported:false,useSystemFonts:true,stopAtErrors:true,standardFontDataUrl:join(assetRoot,'standard_fonts')+sep,cMapUrl:join(assetRoot,'cmaps')+sep,cMapPacked:true,canvasMaxAreaInBytes:32*1024*1024});
  let visible=false;
  try{
    const pdf=await task.promise;
    if(pdf.numPages>40)invalid('too_many_pages','El PDF supera el límite de 40 páginas.');
    const pages=[];
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i);
      let pageInk=false, masks={};
      try{
        if(visual){
          const natural=page.getViewport({scale:1});
          if(!Number.isFinite(natural.width)||!Number.isFinite(natural.height)||natural.width<=0||natural.height<=0)invalid('unreadable_pdf','No se pudo abrir el documento. Adjunta un PDF en buen estado.');
          const scale=Math.min(1.5,1600/Math.max(natural.width,natural.height));
          const viewport=page.getViewport({scale});
          const canvas=createCanvas(Math.max(1,Math.ceil(viewport.width)),Math.max(1,Math.ceil(viewport.height)));
          const ctx=canvas.getContext('2d');
          try{
            await page.render({canvasContext:ctx,viewport,background:'rgb(255,255,255)'}).promise;
            const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
            pageInk=hasVisibleInk(pixels);visible=visible||pageInk;
            for(const [name,rect] of Object.entries(regions[i-1]||{})){
              const [x0,y0,x1,y1]=rect.map(v=>Math.round(v*scale));
              const x=Math.max(0,x0),y=Math.max(0,y0),w=Math.min(canvas.width,x1)-x,h=Math.min(canvas.height,y1)-y;
              if(w>0&&h>0)masks[name]=inkMask(ctx.getImageData(x,y,w,h).data,w,h);
            }
          }finally{canvas.width=1;canvas.height=1;}
        }
        if(!extractText)continue;
        const content=await page.getTextContent();const rows=[];
        for(const item of content.items){
          if(!item.str?.trim())continue;
          const x=(item.transform[4]-page.view[0])*612/(page.view[2]-page.view[0]);
          const y=item.transform[5];
          let row=rows.find(r=>Math.abs(r.y-y)<2.2);if(!row){row={y,parts:[]};rows.push(row);}
          row.parts.push({x,text:item.str.trim()});
        }
        rows.sort((a,b)=>b.y-a.y);
        for(const row of rows)row.parts.sort((a,b)=>a.x-b.x);
        pages.push({width:page.view[2]-page.view[0],height:page.view[3]-page.view[1],rotation:page.rotate,lines:rows,rows:rows.map(r=>r.parts),pageInk,masks});
      }finally{page.cleanup();}
    }
    if(visual&&!visible)invalid('empty_pdf','El documento está vacío. Adjunta un PDF que contenga la información solicitada.');
    return pages;
  }catch(error){pdfFailure(error);}
  finally{await task.destroy().catch(()=>{});}
}
// Regions measured from the published PDFs, in unrotated top-left PDF points.
function templateRegions(type,scholarshipType){
  if(type==='guarantor')return {0:{guarantor_signature:[50,682,545,710]}};
  const consent=scholarshipType==='nonScholarship'?2:1;
  const regions={0:{applicant_signature:[257,749,545,789],scholarship_yes:[50,662,61,673],scholarship_active:[183,662,194,673],scholarship_inactive:[316,662,327,673],scholarship_expired:[430,662,441,673],scholarship_none:[50,699,61,710]},[consent]:{consent_signature:[50,669,288,697]}};
  if(scholarshipType==='nonScholarship')regions[3]={income_signature:[50,773,322,801]};
  return regions;
}
export function inkMask(rgba,width,height){
  const data=new Uint8Array(width*height);
  for(let i=0;i<data.length;i++){const j=i*4;data[i]=((255-Math.min(rgba[j],rgba[j+1],rgba[j+2]))*rgba[j+3]/255>=35)?1:0;}
  return {width,height,data};
}
export function addedInk(actual,original,min=10){
  if(!actual||!original||actual.width!==original.width||actual.height!==original.height)return false;
  const {width:w,height:h,data}=actual;let count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(!data[y*w+x])continue;
    let existing=false;
    for(let dy=-1;dy<=1&&!existing;dy++)for(let dx=-1;dx<=1;dx++)if(x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<h&&original.data[(y+dy)*w+x+dx]){existing=true;break;}
    if(!existing&&++count>=min)return true;
  }
  return false;
}
function fieldPage(name,type,scholarshipType){
  if(type==='guarantor')return 0;
  if(name.startsWith('income_'))return 3;
  if(name.startsWith('family_member_')||name.startsWith('expense_')||name.startsWith('total_family_'))return 1;
  if(name.startsWith('consent_')||name.startsWith('declarant_')||name==='loan_justification')return scholarshipType==='nonScholarship'?2:1;
  return 0;
}
// Flattened text remains readable only when it is actually positioned in the original field.
function textInWidget(originalField,page,reference){
  if(!page||!reference)return '';
  const rect=originalField.acroField.getWidgets()[0]?.getRectangle();if(!rect)return '';
  const factor=612/page.width;
  const fragments=[];
  for(const line of page.lines){
    if(line.y<rect.y-1||line.y>rect.y+rect.height+1)continue;
    for(const part of line.parts){
      if(part.x<rect.x*factor-1||part.x>(rect.x+rect.width)*factor+1)continue;
      const fixed=reference.lines.some(r=>Math.abs(r.y-line.y)<2.2&&r.parts.some(p=>Math.abs(p.x-part.x)<2&&norm(p.text)===norm(part.text)));
      if(!fixed)fragments.push(part.text);
    }
  }
  return fragments.join(' ').trim();
}
const tokens = page => norm(page.rows.flat().map(x=>x.text).join(' ')).split(' ').filter(Boolean);
function containsSequence(actual,expected){let i=0;for(const token of actual)if(token===expected[i])i++;return i===expected.length;}
function fieldMap(pdf){
  return new Map(pdf.getForm().getFields().map(f=>[f.getName(),f]));
}
function widgetRects(f){return f.acroField.getWidgets().map(w=>{const r=w.getRectangle();return [r.x,r.y,r.width,r.height];}).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);}
function sameWidgets(a,b){if(a.constructor.name!==b.constructor.name)return false;const x=widgetRects(a),y=widgetRects(b);return x.length===y.length&&x.every((r,i)=>r.every((v,j)=>Math.abs(v-y[i][j])<1.5));}
async function checkTemplate(pdf,pages,type,scholarshipType){
  const name=type==='application'?(scholarshipType==='scholarship'?'scholarship':'non-scholarship'):'guarantor';
  let original, reference;
  try{const bytes=await readBuffer(getTemplatePath(name));original=await PDFDocument.load(bytes,{updateMetadata:false});reference=await pdfRows(bytes,{visual:true,regions:templateRegions(type,scholarshipType)});}catch{throw Object.assign(new Error('No pudimos consultar la plantilla original. Intenta nuevamente más tarde.'),{status:503});}
  const isGuarantor=type==='guarantor';
  const firstTokens=tokens(reference[0]);
  const anchor=firstTokens.slice(0,Math.min(12,firstTokens.length));
  if(!pages.length || (anchor.length && !containsSequence(tokens(pages[0]),anchor)))invalid('wrong_document',isGuarantor?'El archivo adjuntado no corresponde al compromiso de la persona garante.':'El archivo adjuntado no corresponde al formulario de solicitud requerido. Descarga la plantilla disponible en el portal.');
  if((!isGuarantor&&pages.length!==reference.length)||(isGuarantor&&pages.length<reference.length))invalid('template_pages','El número de páginas no corresponde a la plantilla requerida.');
  for(let i=0;i<reference.length;i++){
    const a=pages[i],b=reference[i];
    if(Math.abs(a.width-b.width)>1.5||Math.abs(a.height-b.height)>1.5||a.rotation!==b.rotation)invalid('template_geometry','Utiliza la plantilla sin modificar su tamaño u orientación.');
    if(!containsSequence(tokens(a),tokens(b)))invalid('template_content','Utiliza la plantilla disponible en el portal sin modificar su estructura.');
    for (const line of b.lines) {
      const expected=norm(line.parts.map(x=>x.text).join(' ')).split(' ').filter(Boolean);
      const matched=a.lines.some(row=>Math.abs(row.y-line.y)<3 && containsSequence(norm(row.parts.map(x=>x.text).join(' ')).split(' ').filter(Boolean),expected) && Math.abs(row.parts[0].x-line.parts[0].x)<4);
      if(!matched)invalid('template_layout','Utiliza la plantilla disponible en el portal sin modificar su estructura.');
    }
  }
  const originalFields=fieldMap(original),fields=fieldMap(pdf);
  const flattened=originalFields.size>0&&![...fields.values()].some(f=>f instanceof PDFTextField||f instanceof PDFCheckBox);
  if(!flattened)for(const [name,f] of originalFields){if(!fields.has(name)||!sameWidgets(fields.get(name),f))invalid('template_fields','La estructura de campos de la plantilla no coincide con la original.');}
  if(!isGuarantor&&[...fields.keys()].some(name=>!originalFields.has(name)&&fields.get(name).constructor.name!=='PDFSignature'))invalid('template_fields','La plantilla contiene campos adicionales no reconocidos.');
  return {fields,originalFields,reference,flattened};
}
export function assertPdfFile(file){
  const bytes=file?.buffer;
  if(!Buffer.isBuffer(bytes)||!file.originalname?.toLowerCase().endsWith('.pdf'))invalid('invalid_pdf','Selecciona un archivo en formato PDF.');
  if(!bytes.length)invalid('empty_pdf','El documento está vacío. Adjunta un PDF que contenga la información solicitada.');
  if(bytes.length>8*1024*1024)throw validationError([issue('file','file_too_large','El archivo supera el tamaño máximo de 8 MB.')],413);
  if(bytes.subarray(0,5).toString()!=='%PDF-')invalid('invalid_pdf','El archivo no es un PDF válido.');
}
export async function inspectDocument(file,type,scholarshipType){
  assertPdfFile(file);const bytes=file.buffer;
  let pdf;
  try{pdf=await PDFDocument.load(bytes,{updateMetadata:false});}catch(error){
    if((pdfLib.EncryptedPDFError&&error instanceof pdfLib.EncryptedPDFError)||/encrypted|password/i.test(error?.message||''))invalid('password_pdf','Adjunta una versión del PDF sin contraseña.');
    invalid('unreadable_pdf','No se pudo abrir el documento. Adjunta un PDF en buen estado.');
  }
  if(!pdf.getPageCount())invalid('empty_pdf','El documento está vacío. Adjunta un PDF que contenga la información solicitada.');
  if(pdf.getPageCount()>40)invalid('too_many_pages','El PDF supera el límite de 40 páginas.');
  const structural=requiresAcademicValidation(type)||type==='guarantor';
  const regions=type==='application'||type==='guarantor'?templateRegions(type,scholarshipType):{};
  const pages=await pdfRows(bytes,{visual:true,extractText:structural,regions});
  if(!structural)return {type};
  if(type==='enrollment'){
    if(!pages.some(p=>p.rows.length))invalid('unreadable_enrollment','Adjunta la boleta PDF original descargada de AVATAR, no una imagen escaneada.');
    if(!isEnrollmentDocument(pages))invalid('wrong_document','El archivo adjuntado no corresponde a una boleta de matrícula de AVATAR. Adjunta el documento solicitado.');
    return {type,pages};
  }
  const {fields,originalFields,reference,flattened}=await checkTemplate(pdf,pages,type,scholarshipType);
  const expected=templateFieldNames(type,scholarshipType);
  // Do not silently skip fields if the published template is changed in R2.
  if(expected.some(n=>!originalFields.has(n))||[...originalFields.keys()].some(n=>!expected.includes(n)))throw serviceUnavailable();
  const values={},checks={},signatures={};
  for(const name of expected){
    const original=originalFields.get(name),field=fields.get(name),pi=fieldPage(name,type,scholarshipType);
    if(original instanceof PDFCheckBox){checks[name]=field instanceof PDFCheckBox?field.isChecked():addedInk(pages[pi]?.masks[name],reference[pi]?.masks[name],4);continue;}
    if(!(original instanceof PDFTextField))throw serviceUnavailable();
    if(field instanceof PDFTextField)values[name]=field.getText()||textInWidget(original,pages[pi],reference[pi]);
    else if(flattened)values[name]=textInWidget(original,pages[pi],reference[pi]);
    else invalid('template_fields','La plantilla no contiene todos los campos requeridos.');
  }
  for(const [pi,rects] of Object.entries(regions))for(const name of Object.keys(rects))if(name.endsWith('_signature'))signatures[name]=addedInk(pages[pi]?.masks[name],reference[pi]?.masks[name]);
  const attachments=type==='guarantor'&&pages.slice(reference.length).some(p=>p.pageInk);
  const missing=validateCompleteness({type,scholarshipType,values,checks,signatures,attachments});
  if(missing.length)throw validationError(missing);
  return {type,values,flattened};
}
// Structural checks are completed before the academic lookup in the upload flow.
export function validateInspectedDocument(inspected,context){
  const {type,pages,values}=inspected;
  if(type==='enrollment'){
    // Check the term in the AVATAR student header before any layout fallback.
    const rows=pages.flatMap(page=>page.rows);
    const text=row=>norm(row.map(part=>part.text).join(' '));
    const header=rows.findIndex(row=>/CARNET.*NOMBRE Y APELLIDOS.*CARRERA.*PLAN.*PERIODO/.test(text(row)));
    const term=header<0?null:text(rows[header+1]||[]).match(/\b(I{1,3})\s*[-/]\s*(20\d{2})\b/);
    const expected=context.period.academicTerm;
    const [quarter,year]=expected.split('-');
    if(!term)throw validationError([issue('term','enrollment_term_unreadable','No se pudo comprobar el cuatrimestre de la boleta. Adjunta la boleta original de AVATAR.')]);
    if(`${term[1]}-${term[2]}`!==expected)throw validationError([issue('term','enrollment_term_mismatch',`La boleta de matrícula no corresponde al ${quarter} cuatrimestre de ${year}. Adjunta la boleta de ese cuatrimestre.`)]);
    if(pages.length!==1||Math.abs(pages[0].width-612)>3||pages[0].rotation!==0)return result('manual_review',['El documento requiere revisión.']);
    const {issues,manual}=validateEnrollmentRows(pages[0].rows,context.record,context.period);
    if(issues.length)throw validationError(issues);
    return manual.length?result('manual_review',manual):result('validated');
  }
  if(type!=='application')return result('manual_review',['Documento recibido para revisión.']);
  const issues=validateApplicationFields(values,context.record,context.period,context.today);
  if(issues.length)throw validationError(issues);
  return result('validated');
}

// Existing callers (including the final submission) still use the same contract.
export async function validateDocument(file,type,context,scholarshipType){
  return validateInspectedDocument(await inspectDocument(file,type,scholarshipType),context);
}
