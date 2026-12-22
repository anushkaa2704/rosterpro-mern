import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const rosterChangeRequestSchema = new mongoose.Schema(
  {
    podId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pod',
      default: null
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    date: {
      type: String,
      required: true
    },
    currentShift: {
      type: String,
      default: 'GENERAL'
    },
    proposedShift: {
      type: String,
      required: true
    },
    reason: {
      type: String,
      required: true,
      trim: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING'
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['podId', 'requestedBy', 'targetUserId'])
  }
);

rosterChangeRequestSchema.index({ podId: 1, createdAt: -1 });

export const RosterChangeRequest =
  mongoose.models.RosterChangeRequest ||
  mongoose.model('RosterChangeRequest', rosterChangeRequestSchema);
export default RosterChangeRequest;
