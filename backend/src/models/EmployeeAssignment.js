import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const employeeAssignmentSchema = new mongoose.Schema(
  {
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
    assignmentType: {
      type: String,
      enum: ['DEDICATED', 'SHARED'],
      default: 'DEDICATED'
    },
    isPrimary: {
      type: Boolean,
      default: true
    },
    startDate: {
      type: String,
      default: () => new Date().toISOString().slice(0, 10)
    },
    endDate: {
      type: String,
      default: null
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE'
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['userId', 'brandId', 'processId'])
  }
);

employeeAssignmentSchema.index({ userId: 1, status: 1 });
employeeAssignmentSchema.index({ brandId: 1, processId: 1, status: 1 });

export const EmployeeAssignment =
  mongoose.models.EmployeeAssignment ||
  mongoose.model('EmployeeAssignment', employeeAssignmentSchema);
export default EmployeeAssignment;
