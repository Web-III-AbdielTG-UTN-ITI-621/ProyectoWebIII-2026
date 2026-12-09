
import {
    listIncidents,
    createIncident,
    closeIncident
} from '../services/incidentService.js';

export async function list(request, response, next) {
    try {
        response.json(
            await listIncidents(
                request.profile.role,
                request.user.uid
            )
        );
    } catch (error) {
        next(error);
    }
}

export async function create(request, response, next) {
    try {
        response.status(201).json(
            await createIncident(
                request.user.uid,
                request.profile,
                request.body
            )
        );
    } catch (error) {
        next(error);
    }
}

export async function resolve(request, response, next) {
    try {
        response.json(
            await closeIncident(
                request.params.id,
                request.user.uid,
                request.profile.role
            )
        );
    } catch (error) {
        next(error);
    }
}
