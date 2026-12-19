import { Incident } from '../models/Incident.js';
import { SEVERITIES, STATUSES } from '../utils/incidentStatus.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// The whole dashboard in ONE aggregation. $facet runs several sub-pipelines
// over the same input and returns all their results in one document, so the
// database does the counting and averaging; Node never loads every incident.
export async function getSummary() {
  const since = new Date(Date.now() - 7 * DAY_MS);

  const [result] = await Incident.aggregate([
    {
      $facet: {
        // Unresolved incidents, counted per severity.
        openBySeverity: [
          { $match: { status: { $ne: 'resolved' } } },
          { $group: { _id: '$severity', count: { $sum: 1 } } },
        ],

        // Every incident, counted per status.
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],

        // MTTR (mean time to resolve) = average of (resolvedAt - createdAt)
        // over resolved incidents. Date minus Date gives milliseconds.
        mttr: [
          { $match: { status: 'resolved', resolvedAt: { $ne: null } } },
          {
            $group: {
              _id: null,
              avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
              resolvedCount: { $sum: 1 },
            },
          },
        ],

        // The 5 services with the most incidents, with their names joined in.
        topServices: [
          { $group: { _id: '$service', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 5 },
          { $lookup: { from: 'services', localField: '_id', foreignField: '_id', as: 'service' } },
          {
            $project: {
              _id: 0,
              serviceId: '$_id',
              name: { $ifNull: [{ $first: '$service.name' }, '(deleted service)'] },
              count: 1,
            },
          },
        ],

        createdLast7Days: [{ $match: { createdAt: { $gte: since } } }, { $count: 'count' }],

        total: [{ $count: 'count' }],
      },
    },
  ]);

  // Turn [{ _id: 'SEV1', count: 2 }] into { SEV1: 2, SEV2: 0, ... } so every
  // key is always present, even with zero incidents.
  const toMap = (rows, keys) =>
    Object.fromEntries(keys.map((k) => [k, rows.find((r) => r._id === k)?.count ?? 0]));

  const openBySeverity = toMap(result.openBySeverity, SEVERITIES);
  const mttr = result.mttr[0];

  return {
    totalIncidents: result.total[0]?.count ?? 0,
    openIncidents: Object.values(openBySeverity).reduce((a, b) => a + b, 0),
    openBySeverity,
    byStatus: toMap(result.byStatus, STATUSES),
    mttrMinutes: mttr ? Math.round(mttr.avgMs / 60000) : null, // null = nothing resolved yet
    resolvedCount: mttr?.resolvedCount ?? 0,
    createdLast7Days: result.createdLast7Days[0]?.count ?? 0,
    topServices: result.topServices.map((s) => ({ ...s, serviceId: s.serviceId.toString() })),
  };
}
