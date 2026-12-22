import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const WEEKLY_OFF_TYPES = ['FIXED', 'MULTIPLE_FIXED', 'ROTATIONAL', 'CUSTOM'];

const weeklyOffSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    offType: {
      type: String,
      enum: WEEKLY_OFF_TYPES,
      required: true,
      default: 'FIXED'
    },
    dayOfWeek: {
      type: Number,
      min: 0,
      max: 6,
      default: null
    },
    dayName: {
      type: String,
      default: null
    },
    pattern: {
      type: String,
      default: null
    },
    effectiveFrom: {
      type: String,
      required: true
    },
    effectiveTo: {
      type: String,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    notes: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['userId'])
  }
);

weeklyOffSchema.index({ userId: 1, isActive: 1 });

export const WeeklyOff =
  mongoose.models.WeeklyOff || mongoose.model('WeeklyOff', weeklyOffSchema);
export default WeeklyOff;
