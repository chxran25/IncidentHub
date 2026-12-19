import * as serviceService from '../services/service.service.js';

export async function list(req, res) {
  res.json({ services: await serviceService.listServices() });
}

export async function create(req, res) {
  res.status(201).json({ service: await serviceService.createService(req.body) });
}

export async function update(req, res) {
  res.json({ service: await serviceService.updateService(req.params.id, req.body) });
}

export async function remove(req, res) {
  await serviceService.deleteService(req.params.id);
  res.status(204).end();
}
