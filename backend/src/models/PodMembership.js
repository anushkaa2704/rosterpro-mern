import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

const podMembershipSchema = new mongoose.Schema(
  {
    podId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pod',
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    isLead: {
      type: Boolean,
      default: false
    },
    joinedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: false,
    ...buildTransformOptions(['podId', 'userId'])
  }
);

podMembershipSchema.index({ podId: 1, userId: 1 }, { unique: true });
podMembershipSchema.index({ userId: 1 });
podMembershipSchema.index({ podId: 1 });

export const PodMembership =
  mongoose.models.PodMembership || mongoose.model('PodMembership', podMembershipSchema);
export default PodMembership;
