import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const OVERRIDE_TYPES = [
  'WORKING_SUNDAY',
  'TEMPORARY_CLOSURE',
  'EXTENDED_HOURS',
  'REDUCED_STAFFING',
  'SPECIAL_EVENT'
];

const calendarDateOverrideSchema = new mongoose.Schema(
  {
    brandProcessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BrandProcess',
      required: true
    },
    overrideDate: {
      type: String,
      required: true
    },
    overrideType: {
      type: String,
      enum: OVERRIDE_TYPES,
      required: true
    },
    isOpen: {
      type: Boolean,
      required: true
    },
    openTime: {
      type: String,
      default: null
    },
    closeTime: {
      type: String,
      default: null
    },
    requiredStaffing: {
      type: Number,
      default: null
    },
    reason: {
      type: String,
      required: true,
      trim: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['brandProcessId'])
  }
);

calendarDateOverrideSchema.index({ brandProcessId: 1, overrideDate: 1 }, { unique: true });

export const CalendarDateOverride =
  mongoose.models.CalendarDateOverride ||
  mongoose.model('CalendarDateOverride', calendarDateOverrideSchema);
export default CalendarDateOverride;
