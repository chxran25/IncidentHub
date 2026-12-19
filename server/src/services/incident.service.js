import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { canTransition, allowedNext } from '../utils/incidentStatus.js';

// Business rules live here. No req/res: this layer could be called from a
// CLI, a queue worker or a test without any HTTP involved.

// Only these fields of referenced docs are sent to the client.
const POPULATE = [
  { path: 'service', select: 'name ownerTeam' },
  { path: 'reportedBy', select: 'name email' },
  { path: 'assignee', select: 'name email' },
  { path: 'timeline.author', select: 'name' },
];

async function findOrThrow(id) {
  const incident = await Incident.findById(id);
  if (!incident) throw ApiError.notFound('Incident not found');
  return incident;
}

async function assertRefsExist({ service, assignee }) {
  if (service && !(await Service.exists({ _id: service }))) {
    throw ApiError.badRequest('Service does not exist');
  }
  if (assignee && !(await User.exists({ _id: assignee }))) {
    throw ApiError.badRequest('Assignee does not exist');
  }
}

export async function listIncidents({ status, severity, service, page, limit, sort }) {
  // Only add a filter when it was given: { status: undefined } would match nothing.
  const filter = {};
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (service) filter.service = service;

  // Two queries at once: the page of results, and the total for "page X of Y".
  const [items, total] = await Promise.all([
    Incident.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-timeline') // the list doesn't need the full history
      .populate(POPULATE.slice(0, 3)),
    Incident.countDocuments(filter),
  ]);

  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function getIncident(id) {
  const incident = await Incident.findById(id).populate(POPULATE);
  if (!incident) throw ApiError.notFound('Incident not found');
  return incident;
}

export async function createIncident(data, user) {
  await assertRefsExist(data);
  const incident = await Incident.create({
    ...data,
    reportedBy: user._id, // from the logged-in user, NEVER from the request body
    timeline: [{ type: 'created', message: 'Incident reported', author: user._id }],
  });
  return getIncident(incident._id);
}

export async function updateIncident(id, changes, user) {
  const incident = await findOrThrow(id);
  await assertRefsExist(changes);

  // Record what changed, e.g. "severity: SEV3 → SEV1", so the timeline shows edits too.
  const changed = Object.keys(changes).filter(
    (key) => String(incident[key] ?? '') !== String(changes[key] ?? ''),
  );
  if (changed.length === 0) return getIncident(id);

  const summary = changed
    .map((key) =>
      key === 'severity' ? `severity: ${incident.severity} → ${changes.severity}` : `${key} updated`,
    )
    .join(', ');

  incident.set(changes);
  incident.timeline.push({ type: 'update', message: summary, author: user._id });
  await incident.save();
  return getIncident(id);
}

export async function changeStatus(id, { status: to, message }, user) {
  const incident = await findOrThrow(id);
  const from = incident.status;

  if (!canTransition(from, to)) {
    throw ApiError.conflict(`Cannot move incident from "${from}" to "${to}"`, {
      from,
      to,
      allowed: allowedNext(from),
    });
  }

  // Atomic update that only applies if the status is STILL `from`. If two
  // responders click at the same moment, the second one finds no match
  // (the first already changed it) and gets a 409, instead of both writes
  // silently going through on stale data.
  const updated = await Incident.findOneAndUpdate(
    { _id: id, status: from },
    {
      $set: {
        status: to,
        // MTTR depends on this: set when resolving, cleared on reopen.
        resolvedAt: to === 'resolved' ? new Date() : null,
      },
      $push: {
        timeline: { type: 'status_change', from, to, message: message ?? '', author: user._id, at: new Date() },
      },
    },
    { returnDocument: 'after' },
  );
  if (!updated) {
    throw ApiError.conflict('Incident was changed by someone else, refresh and try again');
  }
  return getIncident(id);
}

export async function addNote(id, { message }, user) {
  const result = await Incident.updateOne(
    { _id: id },
    { $push: { timeline: { type: 'note', message, author: user._id, at: new Date() } } },
  );
  if (result.matchedCount === 0) throw ApiError.notFound('Incident not found');
  return getIncident(id);
}

export async function deleteIncident(id) {
  const result = await Incident.deleteOne({ _id: id });
  if (result.deletedCount === 0) throw ApiError.notFound('Incident not found');
}
