import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const COMP_OFF_ENTRY_TYPES = ['EARNING', 'USAGE'];
export const COMP_OFF_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

const compOffSchema = new mongoose.Schema(
  {
    entryType: {
      type: String,
      enum: COMP_OFF_ENTRY_TYPES,
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    // Earning fields
    workedDate: {
      type: String,
      default: null
    },
    daysEarned: {
      type: Number,
      default: 0
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      default: null
    },
    expiryDate: {
      type: String,
      default: null
    },
    // Usage fields
    compOffEarningId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CompOff',
      default: null
    },
    requestedDate: {
      type: String,
      default: null
    },
    daysUsed: {
      type: Number,
      default: 0
    },
    // Shared workflow fields
    reason: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: COMP_OFF_STATUSES,
      default: 'PENDING'
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    approvalComments: {
      type: String,
      default: null
    },
    approvedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['userId', 'brandId', 'compOffEarningId', 'approvedBy'])
  }
);

compOffSchema.index({ userId: 1, entryType: 1, status: 1 });
compOffSchema.index({ requestedDate: 1 });

export const CompOff = mongoose.models.CompOff || mongoose.model('CompOff', compOffSchema);
export default CompOff;
