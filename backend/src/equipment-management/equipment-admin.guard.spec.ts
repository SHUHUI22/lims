import { ExecutionContext, ForbiddenException, NotFoundException } from '@nestjs/common';
import { EquipmentAdminGuard } from './equipment-admin.guard';
import { PrismaService } from '../prisma/prisma.service';

const contextFor = (user: { user_id?: string; role?: string } | undefined) =>
   ({
      switchToHttp: () => ({ getRequest: () => ({ user, params: { equipmentId: 'eq-1' } }) }),
   }) as unknown as ExecutionContext;

describe('EquipmentAdminGuard', () => {
   const findUnique = jest.fn();
   const guard = new EquipmentAdminGuard({ equipment: { findUnique } } as unknown as PrismaService);

   beforeEach(() => findUnique.mockReset());

   it('allows Super Admin without looking up the equipment', async () => {
      await expect(
         guard.canActivate(contextFor({ user_id: 'u1', role: 'SUPER_ADMIN' }))
      ).resolves.toBe(true);
      expect(findUnique).not.toHaveBeenCalled();
   });

   it('allows a Lab Admin of the lab that owns the equipment', async () => {
      findUnique.mockResolvedValue({ lab: { lab_admins: [{ user_id: 'u1' }] } });
      await expect(
         guard.canActivate(contextFor({ user_id: 'u1', role: 'LAB_ADMIN' }))
      ).resolves.toBe(true);
   });

   it('refuses a Lab Admin of another lab', async () => {
      findUnique.mockResolvedValue({ lab: { lab_admins: [{ user_id: 'someone-else' }] } });
      await expect(
         guard.canActivate(contextFor({ user_id: 'u1', role: 'LAB_ADMIN' }))
      ).rejects.toThrow(ForbiddenException);
   });

   it('refuses other roles', async () => {
      await expect(
         guard.canActivate(contextFor({ user_id: 'u1', role: 'UG_STUDENT' }))
      ).rejects.toThrow(ForbiddenException);
      expect(findUnique).not.toHaveBeenCalled();
   });

   it('reports equipment that does not exist', async () => {
      findUnique.mockResolvedValue(null);
      await expect(
         guard.canActivate(contextFor({ user_id: 'u1', role: 'LAB_ADMIN' }))
      ).rejects.toThrow(NotFoundException);
   });
});
