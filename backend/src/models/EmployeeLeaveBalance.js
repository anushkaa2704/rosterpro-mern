import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const employeeLeaveBalanceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    leaveType: {
      type: String,
      required: true,
      uppercase: true,
      trim: true
    },
    year: {
      type: Number,
      required: true
    },
    allocatedDays: {
      type: Number,
      required: true,
      default: 12.0
    },
    usedDays: {
      type: Number,
      default: 0.0
    },
    pendingDays: {
      type: Number,
      default: 0.0
    },
    remainingDays: {
      type: Number,
      required: true,
      default: 12.0
    }
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    ...buildTransformOptions(['userId'])
  }
);

employeeLeaveBalanceSchema.index({ userId: 1, leaveType: 1, year: 1 }, { unique: true });
employeeLeaveBalanceSchema.index({ userId: 1, year: 1 });

export const EmployeeLeaveBalance =
  mongoose.models.EmployeeLeaveBalance ||
  mongoose.model('EmployeeLeaveBalance', employeeLeaveBalanceSchema);
export default EmployeeLeaveBalance;
