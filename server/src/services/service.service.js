import { Service } from '../models/Service.js';
import { Incident } from '../models/Incident.js';
import { ApiError } from '../utils/ApiError.js';

export async function listServices() {
  return Service.find().sort('name');
}

export async function createService(data) {
  // Duplicate name → unique index error 11000 → 409 via the error handler.
  return Service.create(data);
}

export async function updateService(id, changes) {
  const service = await Service.findById(id);
  if (!service) throw ApiError.notFound('Service not found');
  service.set(changes);
  return service.save(); // save() (not updateOne) so schema validators run
}

export async function deleteService(id) {
  const service = await Service.findById(id);
  if (!service) throw ApiError.notFound('Service not found');

  // Deleting a service with live incidents would leave them pointing at nothing.
  // Resolved incidents are history; we keep them (their service shows as deleted).
  const openCount = await Incident.countDocuments({ service: id, status: { $ne: 'resolved' } });
  if (openCount > 0) {
    throw ApiError.conflict(`Service has ${openCount} unresolved incident(s); resolve them first`, {
      openIncidents: openCount,
    });
  }
  await service.deleteOne();
}
