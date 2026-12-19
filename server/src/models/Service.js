import mongoose from 'mongoose';
import { toJSONOptions } from '../utils/toJSON.js';

// A thing that can break: payments-api, auth-service... Incidents reference it.
const serviceSchema = new mongoose.Schema(
  {
    // Slug-like and unique, e.g. "payments-api".
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes'],
      maxlength: 60,
    },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    ownerTeam: { type: String, trim: true, maxlength: 60, default: '' },
  },
  { timestamps: true },
);

serviceSchema.set('toJSON', toJSONOptions);

export const Service = mongoose.model('Service', serviceSchema);
