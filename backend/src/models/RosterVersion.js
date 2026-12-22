import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';
import { ROSTER_STATUSES } from './Roster.js';

const rosterVersionSchema = new mongoose.Schema(
  {
    rosterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Roster',
      required: true
    },
    versionNumber: {
      type: Number,
      required: true
    },
    status: {
      type: String,
      enum: ROSTER_STATUSES,
      required: true,
      default: 'DRAFT'
    },
    summaryJson: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    changeSummary: {
      type: String,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['rosterId', 'createdBy'])
  }
);

rosterVersionSchema.index({ rosterId: 1, versionNumber: 1 }, { unique: true });

export const RosterVersion =
  mongoose.models.RosterVersion || mongoose.model('RosterVersion', rosterVersionSchema);
export default RosterVersion;
