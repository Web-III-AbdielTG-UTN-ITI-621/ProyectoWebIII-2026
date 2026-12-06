import { changeCorrection } from '../services/correctionService.js';
import { listApplications,createApplication,submitLoanApplication } from '../services/applicationService.js';
export async function list(request,response,next){try{response.json(await listApplications(request.profile.role,request.user.uid));}catch(error){next(error);}}
export async function create(request,response,next){try{response.status(201).json(await createApplication(request.user,request.body,request.profile));}catch(error){next(error);}}
export async function submit(request,response,next){try{response.json(await submitLoanApplication(request.user,request.params.id));}catch(error){next(error);}}
export async function correction(request,response,next){try{response.json(await changeCorrection(request.params.id,request.body.type,request.body.enabled,request.user.uid,request.profile.role));}catch(error){next(error);}}
