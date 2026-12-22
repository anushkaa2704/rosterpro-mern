import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const ROSTER_SCOPES = ['ORGANIZATION', 'POD', 'BRAND', 'PROCESS'];
export const ROSTER_STATUSES = ['DRAFT', 'VALIDATED', 'PUBLISHED', 'SUPERSEDED'];

const rosterSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    month: {
      type: String,
      required: true
    },
    year: {
      type: Number,
      required: true
    },
    scope: {
      type: String,
      enum: ROSTER_SCOPES,
      required: true,
      default: 'ORGANIZATION'
    },
    scopeId: {
      type: String,
      default: null
    },
    status: {
      type: String,
      enum: ROSTER_STATUSES,
      required: true,
      default: 'DRAFT'
    },
    currentVersion: {
      type: Number,
      required: true,
      default: 1
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    publishedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions(['generatedBy', 'publishedBy'])
  }
);

rosterSchema.index({ year: 1, month: 1, scope: 1 });

export const Roster = mongoose.models.Roster || mongoose.model('Roster', rosterSchema);
export default Roster;
