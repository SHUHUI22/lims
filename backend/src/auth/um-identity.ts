// Who a UM person is in LIMS: whether an email is a UM one, and the role and position they get.
// Used by register, Google (UM) login and persona login, so they always agree.
import { getAdminEmailConfig, getAdminEmails } from './admin-emails.config';
import { MockUmUser } from '../mock-um/data/um-users.mock';

// UM student and staff addresses (@siswa.um.edu.my, @um.edu.my), in any capitals
const UM_EMAIL_REGEX = /@(siswa\.)?um\.edu\.my$/i;

/** A UM student or staff address. These accounts log in through UM login, never with a password. */
export const isUmEmail = (email: string) => UM_EMAIL_REGEX.test(email.trim());

/** Who may log in through UM login: UM addresses, plus the configured admin test emails. */
export const isAllowedUmLoginEmail = (email: string) =>
   isUmEmail(email) || getAdminEmails().has(email.trim().toLowerCase());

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
   const admins = getAdminEmailConfig();
   if (normalized === admins.superAdminEmail.toLowerCase()) return 'SUPER_ADMIN';
   if (
      normalized === admins.labAdminEmail.toLowerCase() ||
      normalized === admins.labAdmin2Email.toLowerCase()
   ) {
      return 'LAB_ADMIN';
   }
   if (!umUser) return 'STAFF';
   if (umUser.position_code && umUser.position_code !== 'STAFF') return 'PTJ_ADMIN';
   return umUser.user_category;
}

/**
 * The position title stored on a LIMS account: none for students and admins,
 * otherwise the UM position, or "Staff" when UM gives none.
 */
export function resolveUmPosition(role: LimsRoleName, position?: string | null): string | null {
   if (role.includes('STUDENT') || role === 'SUPER_ADMIN' || role === 'LAB_ADMIN') return null;
   return position || 'Staff';
}
