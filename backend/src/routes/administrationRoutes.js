import { getPeriodConfiguration } from '../models/periodModel.js';
import { staffSites } from '../validators/periodRules.js';
import { canonicalCampus } from '../validators/campusCatalog.js';
import { Router } from 'express';
import { requireSession,requireProfile,allowRoles } from '../middlewares/auth.js';
import { listInventory,addInventory,editInventory } from '../models/inventoryModel.js';
import { createInventoryReport } from '../services/inventoryReport.js';
import { createUserReport } from '../services/userReport.js';
import { listManagedUsers,changeManagedUser,verifyManagedEmail } from '../models/administrationModel.js';
const router=Router();
router.use(requireSession,requireProfile);
const admin=allowRoles('administrator');
const handle=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(error){next(error);}};
router.get('/inventory',allowRoles('administrator','supervisor'),handle(async(req,res)=>{let rows=await listInventory(req.profile.role);if(req.profile.role==='supervisor'){const c=await getPeriodConfiguration();if(c.periods[c.currentId]?.sites?.length){const sites=new Set(Object.values(c.periods).flatMap(p=>staffSites(p,req.user.uid,'supervisors')));rows=rows.filter(r=>sites.has(canonicalCampus(r.campus)));}}res.json(rows);}));
router.post('/inventory',admin,handle(async(req,res)=>res.status(201).json(await addInventory(req.body,req.user.uid))));
router.get('/inventory/report',admin,handle(async(req,res)=>{
  const bytes=await createInventoryReport(await listInventory('administrator'),{filter:req.query.status??'all',search:req.query.search??'',campus:req.query.campus??'all',actor:req.profile.name||req.user.name||'Administrador'});
  res.set({'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="inventario-apoyotec.pdf"','Cache-Control':'no-store'}).send(bytes);
}));
router.patch('/inventory/:id',admin,handle(async(req,res)=>res.json(await editInventory(req.params.id,req.body,req.user.uid))));
router.get('/users',admin,handle(async(_req,res)=>res.json(await listManagedUsers())));

router.get('/users/report', admin, handle(async(req,res)=>{
  const records = await listManagedUsers();

  const {
    role = 'all',
    status = 'all',
    search = ''
  } = req.query;

  const key = v => String(v ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

  const access = r =>
    !r.authExists || r.authDisabled ||
    (r.profileExists && !r.active)
      ? 'inactive'
      : !r.emailVerified ? 'pending' : 'active';

  const canVerify = r =>
    r.authExists && !r.authDisabled &&
    !r.emailVerified && Boolean(r.email);

  const filtered = records.filter(r =>
    (role === 'all' || r.role === role) &&
    (status === 'all' ||
      (status === 'unverified'
        ? canVerify(r)
        : access(r) === status)) &&
    key(`${r.name} ${r.email} ${r.studentNumber}`)
      .includes(key(String(search).trim()))
  );

  const bytes = await createUserReport(filtered, {
    actor: req.profile.name || req.user.name || 'Administrador'
  });

  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="usuarios-apoyotec.pdf"',
    'Cache-Control': 'no-store'
  }).send(Buffer.from(bytes));
}));


router.post('/users/:uid/verify-email',admin,handle(async(req,res)=>res.json(await verifyManagedEmail(req.user.uid,req.params.uid,req.body))));
router.patch('/users/:uid',admin,handle(async(req,res)=>res.json(await changeManagedUser(req.user.uid,req.params.uid,req.body))));
export default router;
