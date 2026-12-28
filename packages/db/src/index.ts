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
  sessionActivity,
  userProfiles,
  userRoles,
  type AuditAction,
  type AuditDetails,
  type PolicyKindValue,
  type UserLocaleValue,
  type UserRoleValue,
} from './schema/index.js';
export { migrateDatabase } from './migrate.js';
