import { getAdminSeedConfig } from './admin-sso.config';
import { MockUmUser } from '../mock-um/data/um-users.mock';

export type LimsRoleName =
   | 'UG_STUDENT'
   | 'PG_COURSEWORK_STUDENT'
   | 'PG_RESEARCH_STUDENT'
   | 'STAFF'
   | 'LAB_ADMIN'
   | 'PTJ_ADMIN'
   | 'SUPER_ADMIN';

/**
 * The LIMS role a UM user gets, used by both Google login and persona login so they always agree:
 * the configured admin emails get their admin role, staff holding a management position
 * (HOD, Dean, Deputy Dean, ...) get PTJ_ADMIN, everyone else gets their UM category.
 * A user missing from the UM directory defaults to STAFF.
 */
export function resolveUmRole(email: string, umUser?: MockUmUser | null): LimsRoleName {
   const normalized = email.trim().toLowerCase();
   const admins = getAdminSeedConfig();
   if (normalized === admins.superAdminEmail.toLowerCase()) return 'SUPER_ADMIN';
   if (normalized === admins.labAdminEmail.toLowerCase() || normalized === admins.labAdmin2Email.toLowerCase()) {
      return 'LAB_ADMIN';
   }
   if (!umUser) return 'STAFF';
   if (umUser.position_code && umUser.position_code !== 'STAFF') return 'PTJ_ADMIN';
   return umUser.user_category;
}
