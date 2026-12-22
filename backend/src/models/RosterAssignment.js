import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const SHIFT_TYPES = ['MORNING', 'AFTERNOON', 'NIGHT', 'GENERAL'];
export const ASSIGNMENT_SOURCES = ['AUTO', 'MANUAL_ADD', 'MANUAL_SWAP'];
export const ASSIGNMENT_STATUSES = ['ASSIGNED', 'MODIFIED', 'CANCELLED'];

const rosterAssignmentSchema = new mongoose.Schema(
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
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      required: true
    },
    processId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Process',
      required: true
    },
    podId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pod',
      default: null
    },
    date: {
      type: String,
      required: true
    },
    shiftType: {
      type: String,
      enum: SHIFT_TYPES,
      default: 'GENERAL'
    },
    startTime: {
      type: String,
      default: '09:00'
    },
    endTime: {
      type: String,
      default: '18:00'
    },
    source: {
      type: String,
      enum: ASSIGNMENT_SOURCES,
      default: 'AUTO'
    },
    status: {
      type: String,
      enum: ASSIGNMENT_STATUSES,
      default: 'ASSIGNED'
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions([
      'rosterId',
      'rosterVersionId',
      'userId',
      'brandId',
      'processId',
      'podId'
    ])
  }
);

// Prevent double-booking within the same roster version while allowing v2 / regeneration
rosterAssignmentSchema.index({ rosterVersionId: 1, userId: 1, date: 1 }, { unique: true });
// Non-unique lookup indexes
rosterAssignmentSchema.index({ userId: 1, date: 1 });
rosterAssignmentSchema.index({ rosterVersionId: 1, date: 1 });

export const RosterAssignment =
  mongoose.models.RosterAssignment ||
  mongoose.model('RosterAssignment', rosterAssignmentSchema);
export default RosterAssignment;
