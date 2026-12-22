import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const RESTRICTION_TYPES = [
  'UNAVAILABLE_DATE',
  'TIME_RESTRICTION',
  'MEDICAL',
  'TRAINING'
];

const availabilityRestrictionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    restrictionType: {
      type: String,
      enum: RESTRICTION_TYPES,
      required: true
    },
    startDate: {
      type: String,
      required: true
    },
    endDate: {
      type: String,
      default: null
    },
    startTime: {
      type: String,
      default: null
    },
    endTime: {
      type: String,
      default: null
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['userId'])
  }
);

availabilityRestrictionSchema.index({ userId: 1, isActive: 1 });

export const AvailabilityRestriction =
  mongoose.models.AvailabilityRestriction ||
  mongoose.model('AvailabilityRestriction', availabilityRestrictionSchema);
export default AvailabilityRestriction;
