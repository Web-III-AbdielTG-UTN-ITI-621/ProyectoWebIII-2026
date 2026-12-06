import { Router } from 'express';
import multer from 'multer';
import { upload,listOwn,open,preflight,pendingObservations } from '../controllers/documentController.js';
import { requireSession,requireProfile,allowRoles } from '../middlewares/auth.js';
import { rememberSafely } from '../models/documentRejectionModel.js';
import { issue,validationError } from '../validators/academicDocumentRules.js';
const router=Router();
const receive=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024}});
const receivePdf=(request,response,next)=>receive.single('file')(request,response,async error=>{
  if(!error)return next();
  if(error.code==='LIMIT_FILE_SIZE'){
    const rejected=validationError([issue('file','file_too_large','El archivo supera el tamaño máximo de 8 MB.')],413);
    const id=request.path==='/preflight'?null:request.body?.applicationId;
    if(!id||typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id))await rememberSafely(request.user.uid,id||null,request.body?.type,rejected);
    return next(rejected);
  }
  next(error);
});
router.get('/rejections',requireSession,requireProfile,allowRoles('student'),pendingObservations);
router.get('/',requireSession,requireProfile,allowRoles('student','supervisor','administrator'),listOwn);
router.get('/:id/file',requireSession,requireProfile,allowRoles('student','supervisor','administrator'),open);
router.post('/preflight',requireSession,requireProfile,allowRoles('student'),receivePdf,preflight);
router.post('/',requireSession,requireProfile,allowRoles('student'),receivePdf,upload);
export default router;
