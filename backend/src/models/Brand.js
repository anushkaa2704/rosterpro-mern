import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const OPERATING_CALENDARS = [
  '365_DAYS',
  'EXCEPT_SUNDAYS',
  'EXCEPT_HOLIDAYS',
  'MON_TO_FRI',
  'CUSTOM_SCHEDULE'
];
export const ALLOCATION_TYPES = ['DEDICATED', 'SHARED'];
export const BRAND_STATUSES = ['ACTIVE', 'INACTIVE'];

const brandSchema = new mongoose.Schema(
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
    operatingCalendar: {
      type: String,
      enum: OPERATING_CALENDARS,
      required: true,
      default: '365_DAYS'
    },
    allocationType: {
      type: String,
      enum: ALLOCATION_TYPES,
      required: true,
      default: 'DEDICATED'
    },
    slaTarget: {
      type: Number,
      default: 100.0
    },
    description: {
      type: String,
      default: ''
    },
    contactEmail: {
      type: String,
      default: null,
      trim: true
    },
    contactPhone: {
      type: String,
      default: null,
      trim: true
    },
    status: {
      type: String,
      enum: BRAND_STATUSES,
      default: 'ACTIVE'
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions()
  }
);

brandSchema.index({ status: 1 });

export const Brand = mongoose.models.Brand || mongoose.model('Brand', brandSchema);
export default Brand;
