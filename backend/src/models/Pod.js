import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const podSchema = new mongoose.Schema(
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
    description: {
      type: String,
      default: ''
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true,
    ...buildTransformOptions(['leadId'])
  }
);

podSchema.index({ leadId: 1 });

export const Pod = mongoose.models.Pod || mongoose.model('Pod', podSchema);
export default Pod;
