import {
   assertHandlesEquipment,
   canViewEquipmentBookings,
   equipmentHandlerIds,
   handlesEquipment,
   handledBy,
   isEquipmentHandler,
   parsePicUserIds,
} from './equipment-pics';
import { PrismaService } from '../prisma/prisma.service';

// a PrismaService with only labAdmin.findMany, which is all equipmentHandlerIds uses
const prismaWith = (findMany: jest.Mock, findFirst: jest.Mock = jest.fn()) =>
   ({ labAdmin: { findMany, findFirst } }) as unknown as PrismaService;

describe('equipment PIC rule: its PICs, or every lab admin when it has none', () => {
   it('a PIC handles the equipment, another lab admin does not', () => {
      const pics = [{ user_id: 'pic-1' }];
      expect(isEquipmentHandler(pics, 'pic-1')).toBe(true);
      expect(isEquipmentHandler(pics, 'admin-2')).toBe(false);
   });

   it('with no PIC, any admin of the lab handles it', () => {
      expect(isEquipmentHandler([], 'admin-2')).toBe(true);
      expect(isEquipmentHandler(undefined, 'admin-2')).toBe(true);
   });

   it('the list filter matches equipment the user is PIC of, or with no PIC', () => {
      expect(handledBy('u1')).toEqual({
         OR: [{ pics: { some: { user_id: 'u1' } } }, { pics: { none: {} } }],
      });
   });

   it('notices go to the PICs, without asking for the lab admins', async () => {
      const findMany = jest.fn();
      const ids = await equipmentHandlerIds(prismaWith(findMany), {
         lab_id: 'lab-1',
         pics: [{ user_id: 'pic-1' }, { user_id: 'pic-2' }],
      });
      expect(ids).toEqual(['pic-1', 'pic-2']);
      expect(findMany).not.toHaveBeenCalled();
   });

   it('with no PIC, notices go to every admin of the lab', async () => {
      const findMany = jest.fn().mockResolvedValue([{ user_id: 'a1' }, { user_id: 'a2' }]);
      const ids = await equipmentHandlerIds(prismaWith(findMany), { lab_id: 'lab-1', pics: [] });
      expect(ids).toEqual(['a1', 'a2']);
      expect(findMany).toHaveBeenCalledWith({
         where: { lab_id: 'lab-1' },
         select: { user_id: true },
      });
   });

   it("reads the form's PIC ids without blanks or repeats", () => {
      expect(parsePicUserIds(' a, b ,,a ')).toEqual(['a', 'b']);
      expect(parsePicUserIds(undefined)).toEqual([]);
   });

   describe("who may act on an equipment's bookings and results", () => {
      const equipment = { lab_id: 'lab-1', pics: [{ user_id: 'pic-1' }] };
      const adminOfLab = jest.fn().mockResolvedValue({ lab_id: 'lab-1' });
      const notAdminOfLab = jest.fn().mockResolvedValue(null);

      it('the Super Admin always may', async () => {
         const findFirst = jest.fn();
         const prisma = prismaWith(jest.fn(), findFirst);
         expect(
            await handlesEquipment(prisma, { user_id: 'sa', role: 'SUPER_ADMIN' }, equipment)
         ).toBe(true);
         expect(findFirst).not.toHaveBeenCalled();
      });

      it('a PIC who is an admin of the lab may', async () => {
         const prisma = prismaWith(jest.fn(), adminOfLab);
         expect(
            await handlesEquipment(prisma, { user_id: 'pic-1', role: 'LAB_ADMIN' }, equipment)
         ).toBe(true);
      });

      it('an admin of another lab, a non-PIC admin, a PTJ admin and a student may not', async () => {
         const other = prismaWith(jest.fn(), notAdminOfLab);
         const sameLab = prismaWith(jest.fn(), adminOfLab);
         expect(
            await handlesEquipment(other, { user_id: 'pic-1', role: 'LAB_ADMIN' }, equipment)
         ).toBe(false);
         expect(
            await handlesEquipment(sameLab, { user_id: 'admin-2', role: 'LAB_ADMIN' }, equipment)
         ).toBe(false);
         expect(
            await handlesEquipment(sameLab, { user_id: 'ptj', role: 'PTJ_ADMIN' }, equipment)
         ).toBe(false);
         await expect(
            assertHandlesEquipment(sameLab, { user_id: 's', role: 'UG_STUDENT' }, equipment)
         ).rejects.toMatchObject({ response: { code: 'forbidden' } });
      });

      it('with no PIC, every admin of the lab may', async () => {
         const prisma = prismaWith(jest.fn(), adminOfLab);
         const noPic = { lab_id: 'lab-1', pics: [] };
         expect(
            await handlesEquipment(prisma, { user_id: 'admin-2', role: 'LAB_ADMIN' }, noPic)
         ).toBe(true);
      });
   });

   it('any admin of the lab may view its bookings, PIC or not; others may not', async () => {
      const equipment = { lab_id: 'lab-1' };
      const sameLab = prismaWith(jest.fn(), jest.fn().mockResolvedValue({ lab_id: 'lab-1' }));
      const otherLab = prismaWith(jest.fn(), jest.fn().mockResolvedValue(null));
      expect(
         await canViewEquipmentBookings(
            sameLab,
            { user_id: 'admin-2', role: 'LAB_ADMIN' },
            equipment
         )
      ).toBe(true);
      expect(
         await canViewEquipmentBookings(
            otherLab,
            { user_id: 'admin-9', role: 'LAB_ADMIN' },
            equipment
         )
      ).toBe(false);
      expect(
         await canViewEquipmentBookings(sameLab, { user_id: 'ptj', role: 'PTJ_ADMIN' }, equipment)
      ).toBe(false);
      expect(
         await canViewEquipmentBookings(otherLab, { user_id: 'sa', role: 'SUPER_ADMIN' }, equipment)
      ).toBe(true);
   });
});
