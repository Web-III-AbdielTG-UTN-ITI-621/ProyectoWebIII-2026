import { changeCorrection } from '../services/correctionService.js';
import { listApplications,createApplication,submitLoanApplication } from '../services/applicationService.js';
import { createApplicationReport } from '../services/applicationReport.js';
import { reviewApplication } from '../models/applicationModel.js';
export async function list(request,response,next){try{response.json(await listApplications(request.profile.role,request.user.uid));}catch(error){next(error);}}
export async function create(request,response,next){try{response.status(201).json(await createApplication(request.user,request.body,request.profile));}catch(error){next(error);}}
export async function submit(request,response,next){try{response.json(await submitLoanApplication(request.user,request.params.id));}catch(error){next(error);}}
export async function correction(request,response,next){try{response.json(await changeCorrection(request.params.id,request.body.type,request.body.enabled,request.user.uid,request.profile.role));}catch(error){next(error);}}



export async function report(request, response, next) {
  try {
    const applications = await listApplications(
      request.profile.role,
      request.user.uid
    );

    const {term = 'all', scope = 'all'} = request.query;

const filtered = applications.filter(a => {
  const recordTerm =
    a.periodId ||
    a.academicTerm ||
    a.periodSnapshot?.id ||
    a.periodSnapshot?.academicTerm ||
    '';

  const draft = ['pending_documents','draft']
    .includes(a.status);

  const finished = [
    'rejected','returned','completed',
    'closed','cancelled'
  ].includes(a.status)
    && !(a.correctionTypes || []).length
    && !a.pendingIncident
    && !a.incidentPending
    && !a.outstandingObligation;

  const state = draft
    ? 'draft'
    : finished ? 'completed' : 'pending';

  const matchesTerm = term === 'all'
    || (term === 'unknown'
      ? !recordTerm
      : recordTerm === term);

  const matchesScope = scope === 'all'
    || state === scope;

  return matchesTerm && matchesScope;
});

    const pdf = await createApplicationReport(filtered, {
      actor: request.profile.name || 'Administrador'
    });

    response.setHeader('Content-Type', 'application/pdf');

    response.setHeader(
      'Content-Disposition',
      'attachment; filename="solicitudes-apoyotec.pdf"'
    );

    response.send(Buffer.from(pdf));

  } catch (error) {
    next(error);
  }
}
export async function review(request, response, next) {
  try {
    const result = await reviewApplication(
      request.params.id,
      request.body,
      request.user.uid,
      request.profile.role
    );

    response.json(result);
  } catch (error) {
    next(error);
  }
}
