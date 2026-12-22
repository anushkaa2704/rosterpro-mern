import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const coverageGapSchema = new mongoose.Schema(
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
    requiredStaffing: {
      type: Number,
      required: true
    },
    assignedStaffing: {
      type: Number,
      required: true
    },
    shortage: {
      type: Number,
      required: true
    },
    reason: {
      type: String,
      default: ''
    },
    recommendation: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['rosterId', 'rosterVersionId', 'brandId', 'processId'])
  }
);

coverageGapSchema.index({ rosterVersionId: 1 });

export const CoverageGap =
  mongoose.models.CoverageGap || mongoose.model('CoverageGap', coverageGapSchema);
export default CoverageGap;
