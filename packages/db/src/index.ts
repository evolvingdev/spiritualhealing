export {
  createDatabase,
  type Database,
  type DatabaseHandle,
  type DatabaseOptions,
} from './client.js';
export {
  AUDIT_ACTIONS,
  auditEvents,
  policyAcceptances,
  practitionerAvailabilityExceptions,
  practitionerProfiles,
  practitionerServices,
  practitionerWeeklyHours,
  PUBLISHED_PROFILE_CONSTRAINT,
  sessionActivity,
  userProfiles,
  userRoles,
  type AuditAction,
  type AuditDetails,
  type AvailabilityExceptionKind,
  type PolicyKindValue,
  type PractitionerProfileStatus,
  type UserLocaleValue,
  type UserRoleValue,
} from './schema/index.js';
export { migrateDatabase } from './migrate.js';
