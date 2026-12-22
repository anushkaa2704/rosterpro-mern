import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const DAY_NAMES = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY'
];

const operatingScheduleSchema = new mongoose.Schema(
  {
    brandProcessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BrandProcess',
      required: true
    },
    dayOfWeek: {
      type: Number,
      required: true,
      min: 0,
      max: 6
    },
    dayName: {
      type: String,
      enum: DAY_NAMES,
      required: true
    },
    isOpen: {
      type: Boolean,
      required: true,
      default: true
    },
    openTime: {
      type: String,
      default: '09:00'
    },
    closeTime: {
      type: String,
      default: '18:00'
    },
    requiredStaffing: {
      type: Number,
      default: 1
    }
  },
  {
    timestamps: false,
    ...buildTransformOptions(['brandProcessId'])
  }
);

operatingScheduleSchema.index({ brandProcessId: 1, dayOfWeek: 1 }, { unique: true });

export const OperatingSchedule =
  mongoose.models.OperatingSchedule ||
  mongoose.model('OperatingSchedule', operatingScheduleSchema);
export default OperatingSchedule;
