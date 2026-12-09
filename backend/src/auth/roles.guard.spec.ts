import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

const contextFor = (user: { role?: string } | undefined) =>
   ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
   }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
   const reflector = new Reflector();
   const guard = new RolesGuard(reflector);

   afterEach(() => jest.restoreAllMocks());

   it('allows any logged-in user when the route has no @Roles', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
      expect(guard.canActivate(contextFor({ role: 'UG_STUDENT' }))).toBe(true);
   });

   it('allows a user whose role is listed', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['SUPER_ADMIN', 'LAB_ADMIN']);
      expect(guard.canActivate(contextFor({ role: 'LAB_ADMIN' }))).toBe(true);
   });

   it('rejects a user whose role is not listed with the forbidden code', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['SUPER_ADMIN']);
      expect(() => guard.canActivate(contextFor({ role: 'LAB_ADMIN' }))).toThrow(
         ForbiddenException
      );
      try {
         guard.canActivate(contextFor({ role: 'LAB_ADMIN' }));
      } catch (err) {
         expect((err as ForbiddenException).getResponse()).toEqual({ code: 'forbidden' });
      }
   });

   it('rejects a request with no user', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['SUPER_ADMIN']);
      expect(() => guard.canActivate(contextFor(undefined))).toThrow(ForbiddenException);
   });
});
