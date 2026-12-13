import { SetMetadata } from '@nestjs/common';
import { LimsRoleName } from './um-identity';

export const ROLES_KEY = 'roles';

/** Every role in LIMS: the UM roles plus public (external) users. */
export type RoleName = LimsRoleName | 'EXTERNAL_USER';

// limits a route (or every route in a controller) to these roles; checked by RolesGuard.
// Only real role names are accepted, so a typo is caught when the code is compiled.
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);
