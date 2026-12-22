import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const LEAVE_TYPES = [
  'CASUAL',
  'SICK',
  'EARNED',
  'UNPAID',
  'COMP_OFF',
  'MATERNITY',
  'PATERNITY',
  'BEREAVEMENT'
];
export const LEAVE_STATUSES = ['PENDING', 'RECOMMENDED', 'APPROVED', 'REJECTED', 'CANCELLED'];
export const HALF_DAY_PERIODS = ['FIRST_HALF', 'SECOND_HALF'];
export const RECOMMENDATIONS = ['APPROVE', 'REJECT'];

const leaveRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    leaveType: {
      type: String,
      enum: LEAVE_TYPES,
      required: true
    },
    startDate: {
      type: String,
      required: true
    },
    endDate: {
      type: String,
      required: true
    },
    durationDays: {
      type: Number,
      required: true,
      default: 1.0
    },
    isHalfDay: {
      type: Boolean,
      default: false
    },
    halfDayPeriod: {
      type: String,
      enum: HALF_DAY_PERIODS,
      default: null
    },
    reason: {
      type: String,
      required: true,
      trim: true
    },
    status: {
      type: String,
      enum: LEAVE_STATUSES,
      default: 'PENDING'
    },
    podLeadRecommendation: {
      type: String,
      enum: RECOMMENDATIONS,
      default: null
    },
    approverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    approvalComments: {
      type: String,
      default: null
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewNotes: {
      type: String,
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions(['userId', 'approverId', 'reviewedBy'])
  }
);

leaveRequestSchema.index({ userId: 1 });
leaveRequestSchema.index({ status: 1 });
leaveRequestSchema.index({ startDate: 1, endDate: 1 });

export const LeaveRequest =
  mongoose.models.LeaveRequest || mongoose.model('LeaveRequest', leaveRequestSchema);
export default LeaveRequest;
