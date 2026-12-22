import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const leavePolicySchema = new mongoose.Schema(
  {
    leaveType: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    annualAllowance: {
      type: Number,
      required: true,
      default: 12.0
    },
    isPaid: {
      type: Boolean,
      default: true
    },
    carryForwardMax: {
      type: Number,
      default: 0
    },
    requiresApproval: {
      type: Boolean,
      default: true
    },
    description: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions()
  }
);

export const LeavePolicy =
  mongoose.models.LeavePolicy || mongoose.model('LeavePolicy', leavePolicySchema);
export default LeavePolicy;
