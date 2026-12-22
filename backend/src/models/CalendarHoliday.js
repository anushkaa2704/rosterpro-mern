import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const calendarHolidaySchema = new mongoose.Schema(
  {
    brandProcessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BrandProcess',
      default: null
    },
    brandId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      default: null
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    holidayDate: {
      type: String,
      required: true
    },
    isClosed: {
      type: Boolean,
      default: true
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
      default: 0
    },
    description: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['brandProcessId', 'brandId'])
  }
);

calendarHolidaySchema.index({ holidayDate: 1 });
calendarHolidaySchema.index({ brandProcessId: 1 });
calendarHolidaySchema.index({ brandId: 1 });

export const CalendarHoliday =
  mongoose.models.CalendarHoliday || mongoose.model('CalendarHoliday', calendarHolidaySchema);
export default CalendarHoliday;
