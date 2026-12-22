import mongoose from 'mongoose';

export const USER_ROLES = ['ADMIN', 'POD_LEAD', 'EMPLOYEE'];
export const EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACT'];
export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'ON_LEAVE'];

const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      default: 'EMPLOYEE'
    },
    podId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pod',
      default: null
    },
    isLead: {
      type: Boolean,
      default: false
    },
    phone: {
      type: String,
      default: null,
      trim: true
    },
    avatarUrl: {
      type: String,
      default: null
    },
    designation: {
      type: String,
      default: 'Customer Experience Specialist',
      trim: true
    },
    department: {
      type: String,
      default: 'Operations',
      trim: true
    },
    employmentType: {
      type: String,
      enum: EMPLOYMENT_TYPES,
      default: 'FULL_TIME'
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: 'ACTIVE'
    },
    joiningDate: {
      type: Date,
      default: Date.now
    },
    workLocation: {
      type: String,
      default: 'Headquarters / Hybrid',
      trim: true
    },
    adminNotes: {
      type: String,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        if (ret.podId) {
          ret.podId = ret.podId.toString();
        }
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      }
    },
    toObject: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        if (ret.podId) {
          ret.podId = ret.podId.toString();
        }
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      }
    }
  }
);

userSchema.index({ role: 1 });
userSchema.index({ status: 1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
