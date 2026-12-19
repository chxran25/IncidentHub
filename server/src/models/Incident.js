import mongoose from 'mongoose';
import { STATUSES, SEVERITIES, allowedNext } from '../utils/incidentStatus.js';
import { toJSONOptions } from '../utils/toJSON.js';

const { ObjectId } = mongoose.Schema.Types;

// One entry in an incident's history. EMBEDDED in the incident (not its own
// collection) because it's always read together with its incident, never
// queried on its own, and stays small. One read returns everything.
const timelineEntrySchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['created', 'status_change', 'update', 'note'], required: true },
    message: { type: String, trim: true, maxlength: 2000, default: '' },
    from: { type: String }, // previous status (status_change only)
    to: { type: String }, //   new status      (status_change only)
    author: { type: ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 5000, default: '' },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: STATUSES, default: 'open' },
    // REFERENCED (not embedded): services and users are shared by many
    // incidents and change on their own. .populate() fetches their names.
    service: { type: ObjectId, ref: 'Service', required: true },
    reportedBy: { type: ObjectId, ref: 'User', required: true },
    assignee: { type: ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null }, // set/cleared by the service layer only
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  { timestamps: true },
);

// Indexes match the queries we actually run, so Mongo doesn't scan every document:
incidentSchema.index({ status: 1, severity: 1 }); //       list filters
incidentSchema.index({ service: 1, createdAt: -1 }); //    incidents per service, newest first

incidentSchema.set('toJSON', {
  transform(doc, ret) {
    toJSONOptions.transform(doc, ret);
    ret.allowedNext = allowedNext(ret.status); // lets the UI show only legal buttons
    return ret;
  },
});

export const Incident = mongoose.model('Incident', incidentSchema);
