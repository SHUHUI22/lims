import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AuthGuard } from '@nestjs/passport';
import { UmDirectoryController } from './um-directory.controller';

describe('UmDirectoryController', () => {
   it('is served at /um-directory, with no "mock" in the route the frontend uses', () => {
      expect(Reflect.getMetadata(PATH_METADATA, UmDirectoryController)).toBe('um-directory');
   });

   it('needs a login for every route', () => {
      const guards =
         (Reflect.getMetadata(GUARDS_METADATA, UmDirectoryController) as unknown[]) ?? [];
      expect(guards).toContain(AuthGuard('jwt'));
   });

   it('passes the staff filter and positions through to the directory', async () => {
      const directory = {
         getStaffList: jest.fn().mockResolvedValue([{ email: 'a@um.edu.my' }]),
         getPositions: jest.fn().mockReturnValue([{ code: 'DEAN', title: 'Dean' }]),
      };
      const controller = new UmDirectoryController(directory as never);

      expect(await controller.getStaffList({ search: 'ahmad' })).toEqual([
         { email: 'a@um.edu.my' },
      ]);
      expect(directory.getStaffList).toHaveBeenCalledWith({ search: 'ahmad' });
      expect(controller.getPositions()).toEqual([{ code: 'DEAN', title: 'Dean' }]);
   });
});
