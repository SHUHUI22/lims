import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';

// use after AuthGuard('jwt'), which sets req.user:
//    @UseGuards(AuthGuard('jwt'), RolesGuard)
//    @Roles('SUPER_ADMIN')
// a route without @Roles only needs a login
@Injectable()
export class RolesGuard implements CanActivate {
   constructor(private readonly reflector: Reflector) {}

   canActivate(context: ExecutionContext): boolean {
      const roles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [
         context.getHandler(),
         context.getClass(),
      ]);

      if (!roles) {
         return true;
      }

      const { user } = context.switchToHttp().getRequest<{ user?: { role?: string } }>();

      if (!user?.role || !roles.includes(user.role)) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      return true;
   }
}
