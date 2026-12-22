import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const CONFLICT_TYPES = [
  'LEAVE_OVERLAP',
  'WEEKLY_OFF_OVERLAP',
  'COMPOFF_OVERLAP',
  'DOUBLE_BOOKING',
  'INACTIVE_USER',
  'INVALID_ASSIGNMENT',
  'CLOSED_DAY_ASSIGNMENT',
  'UNDERSTAFFED'
];
export const CONFLICT_SEVERITIES = ['CRITICAL', 'WARNING', 'SUGGESTION'];
export const CONFLICT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'];

const rosterConflictSchema = new mongoose.Schema(
  {
    rosterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Roster',
      required: true
    },
    rosterVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RosterVersion',
      required: true
    },
    date: {
      type: String,
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      default: null
    },
    processId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Process',
      default: null
    },
    conflictType: {
      type: String,
      enum: CONFLICT_TYPES,
      required: true
    },
    severity: {
      type: String,
      enum: CONFLICT_SEVERITIES,
      required: true
    },
    description: {
      type: String,
      required: true
    },
    suggestedResolution: {
      type: String,
      default: null
    },
    status: {
      type: String,
      enum: CONFLICT_STATUSES,
      default: 'OPEN'
    },
    resolvedAt: {
      type: Date,
      default: null
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resolutionNotes: {
      type: String,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions([
      'rosterId',
      'rosterVersionId',
      'userId',
      'brandId',
      'processId',
      'resolvedBy'
    ])
  }
);

rosterConflictSchema.index({ rosterVersionId: 1, status: 1 });
rosterConflictSchema.index({ rosterVersionId: 1 });

export const RosterConflict =
  mongoose.models.RosterConflict || mongoose.model('RosterConflict', rosterConflictSchema);
export default RosterConflict;
