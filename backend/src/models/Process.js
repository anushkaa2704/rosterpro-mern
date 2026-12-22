import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const PROCESS_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const PROCESS_STATUSES = ['ACTIVE', 'INACTIVE'];

const processSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    priority: {
      type: String,
      enum: PROCESS_PRIORITIES,
      default: 'MEDIUM'
    },
    description: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: PROCESS_STATUSES,
      default: 'ACTIVE'
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions()
  }
);

export const Process = mongoose.models.Process || mongoose.model('Process', processSchema);
export default Process;
