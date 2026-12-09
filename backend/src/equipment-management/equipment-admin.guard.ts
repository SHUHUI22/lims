import {
   CanActivate,
   ExecutionContext,
   ForbiddenException,
   Injectable,
   NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// lets through Super Admin, or a Lab Admin of the lab that owns :equipmentId
// use after AuthGuard('jwt'), which sets req.user
@Injectable()
export class EquipmentAdminGuard implements CanActivate {
   constructor(private readonly prisma: PrismaService) {}

   async canActivate(context: ExecutionContext): Promise<boolean> {
      const req = context.switchToHttp().getRequest<{
         user?: { user_id?: string; role?: string };
         params: { equipmentId?: string };
      }>();
      const { user } = req;

      if (user?.role === 'SUPER_ADMIN') {
         return true;
      }
      if (user?.role !== 'LAB_ADMIN' || !user.user_id) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      const equipment = await this.prisma.equipment.findUnique({
         where: { equipment_id: req.params.equipmentId },
         select: { lab: { select: { lab_admins: { select: { user_id: true } } } } },
      });
      if (!equipment) {
         throw new NotFoundException({ code: 'equipment_not_found' });
      }
      if (!equipment.lab.lab_admins.some((admin) => admin.user_id === user.user_id)) {
         throw new ForbiddenException({ code: 'forbidden' });
      }

      return true;
   }
}
