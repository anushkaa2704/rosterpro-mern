import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const CALENDAR_TYPES = ['365_DAYS', 'MON_TO_SAT', 'MON_TO_FRI', 'CUSTOM'];

const brandProcessSchema = new mongoose.Schema(
  {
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
    operatingHours: {
      type: String,
      default: '09:00 - 18:00'
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE'
    },
    minStaffing: {
      type: Number,
      default: 1
    },
    targetStaffing: {
      type: Number,
      default: 2
    },
    maxStaffing: {
      type: Number,
      default: null
    },
    continuousCoverage: {
      type: Boolean,
      default: false
    },
    calendarType: {
      type: String,
      enum: CALENDAR_TYPES,
      default: 'CUSTOM'
    },
    notes: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions(['brandId', 'processId'])
  }
);

brandProcessSchema.index({ brandId: 1, processId: 1 }, { unique: true });
brandProcessSchema.index({ status: 1 });

export const BrandProcess =
  mongoose.models.BrandProcess || mongoose.model('BrandProcess', brandProcessSchema);
export default BrandProcess;
