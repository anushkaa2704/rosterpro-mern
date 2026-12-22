import mongoose from 'mongoose';
import { buildTransformOptions } from './helpers.js';

export const AUDIT_ACTIONS = [
  // Auth
  'LOGIN_SUCCESS',
  'LOGOUT',
  'DEMO_LOGIN',
  // Leave Policies & Leave Workflow
  'CREATE_LEAVE_POLICY',
  'UPDATE_LEAVE_POLICY',
  'APPLY_LEAVE',
  'APPROVE_LEAVE',
  'REJECT_LEAVE',
  'CANCEL_LEAVE',
  'RECOMMEND_LEAVE',
  'REVIEW_LEAVE',
  // Roster Lifecycle
  'GENERATE_ROSTER',
  'VALIDATE_ROSTER',
  'PUBLISH_ROSTER',
  'MODIFY_ASSIGNMENT',
  'RESOLVE_CONFLICT',
  'DISMISS_CONFLICT',
  'EXPORT_ROSTER_CSV',
  'EXPORT_COVERAGE_CSV',
  'SUBMIT_ROSTER_CHANGE',
  // Users, Pods & Assignments
  'CREATE_USER',
  'UPDATE_USER',
  'CREATE_EMPLOYEE',
  'CREATE_POD_LEAD',
  'UPDATE_EMPLOYEE',
  'DELETE_EMPLOYEE',
  'DEACTIVATE_EMPLOYEE',
  'UPDATE_STATUS',
  'CHANGE_POD',
  'ADD_ASSIGNMENT',
  'UPDATE_ASSIGNMENT',
  'DELETE_ASSIGNMENT',
  // Brands, Processes & Calendars
  'CREATE_BRAND',
  'UPDATE_BRAND',
  'ACTIVATE_BRAND',
  'DEACTIVATE_BRAND',
  'DELETE_BRAND',
  'CREATE_PROCESS',
  'UPDATE_PROCESS',
  'UPDATE_CALENDAR',
  'CREATE_HOLIDAY',
  'UPDATE_HOLIDAY',
  'DELETE_HOLIDAY',
  'CREATE_OVERRIDE',
  'UPDATE_OVERRIDE',
  'DELETE_OVERRIDE',
  // Weekly Offs, Comp-Offs & Restrictions
  'CONFIGURE_WEEKLY_OFF',
  'UPDATE_WEEKLY_OFF',
  'DELETE_WEEKLY_OFF',
  'CREATE_COMPOFF',
  'APPROVE_COMPOFF',
  'REJECT_COMPOFF',
  'CANCEL_COMPOFF',
  'CREATE_RESTRICTION',
  'DELETE_RESTRICTION',
  // System
  'SYSTEM_RESET',
  'SYSTEM_RESEED'
];

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true
    },
    entityType: {
      type: String,
      required: true,
      default: 'SYSTEM'
    },
    entityId: {
      type: String,
      default: null
    },
    details: {
      type: String,
      default: ''
    },
    previousValue: {
      type: String,
      default: null
    },
    newValue: {
      type: String,
      default: null
    },
    reason: {
      type: String,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    ...buildTransformOptions(['userId'])
  }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1 });
auditLogSchema.index({ action: 1 });

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;
