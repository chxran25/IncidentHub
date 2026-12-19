import * as incidentService from '../services/incident.service.js';

// HTTP only: pick inputs off req, call the service, choose the status code.
// Validation already ran (validate middleware); errors bubble to errorHandler.

export async function list(req, res) {
  res.json(await incidentService.listIncidents(req.validatedQuery));
}

export async function get(req, res) {
  res.json({ incident: await incidentService.getIncident(req.params.id) });
}

export async function create(req, res) {
  const incident = await incidentService.createIncident(req.body, req.user);
  res.status(201).json({ incident });
}

export async function update(req, res) {
  res.json({ incident: await incidentService.updateIncident(req.params.id, req.body, req.user) });
}

export async function changeStatus(req, res) {
  res.json({ incident: await incidentService.changeStatus(req.params.id, req.body, req.user) });
}

export async function addNote(req, res) {
  const incident = await incidentService.addNote(req.params.id, req.body, req.user);
  res.status(201).json({ incident });
}

export async function remove(req, res) {
  await incidentService.deleteIncident(req.params.id);
  res.status(204).end();
}
