import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

// limits a route (or every route in a controller) to these roles; checked by RolesGuard
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
