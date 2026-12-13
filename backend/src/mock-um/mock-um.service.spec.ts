import { Test, TestingModule } from '@nestjs/testing';
import { MockUmService } from './mock-um.service';
import { MOCK_UM_USER_LIST } from './data/um-users.mock';

describe('MockUmService', () => {
   let service: MockUmService;

   beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
         providers: [MockUmService],
      }).compile();

      service = module.get<MockUmService>(MockUmService);
   });

   it('should return all mock staff when no filter provided', async () => {
      const staff = await service.getStaffList();
      expect(staff.length).toBeGreaterThan(0);
   });

   it('should filter staff by position_code', async () => {
      const staff = await service.getStaffList({ position_code: 'DEAN' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff.every((s) => s.position_code === 'DEAN')).toBe(true);
   });

   it('should filter staff by faculty_name', async () => {
      const staff = await service.getStaffList({ faculty_name: 'Faculty of Science' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff.every((s) => s.faculty_name === 'Faculty of Science')).toBe(true);
   });

   it('should filter staff by department_name', async () => {
      const staff = await service.getStaffList({ department_name: 'Department Of Physics' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff[0].department_name).toBe('Department Of Physics');
   });

   it('should filter staff by search query', async () => {
      const staff = await service.getStaffList({ search: 'Physics' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff[0].department_name).toBe('Department Of Physics');
   });

   it('should return available position definitions', () => {
      const positions = service.getPositions();
      expect(positions.length).toBeGreaterThan(0);
      expect(positions.some((p) => p.code === 'DEAN')).toBe(true);
   });

   it('should get a student and a staff member by email', async () => {
      const student = await service.getUserByEmail(MOCK_UM_USER_LIST.find((u) => u.user_category === 'UG_STUDENT')!.email);
      expect(student?.full_name).toBe('Aiman Hakimi bin Rosli');
      expect(student?.matric_or_staff_id).toBe('22010001');
      expect(student?.is_active).toBe(true);

      const staffEntry = MOCK_UM_USER_LIST.find((u) => u.user_category === 'STAFF')!;
      expect((await service.getUserByEmail(staffEntry.email))?.full_name).toBe(staffEntry.full_name);
   });

   it('should find a user by email whatever the capitals, and return null for an unknown email', async () => {
      const email = MOCK_UM_USER_LIST[0].email;
      expect((await service.getUserByEmail(`  ${email.toUpperCase()} `))?.email).toBe(email);
      expect(await service.getUserByEmail('nobody@example.com')).toBeNull();
      expect(await service.getUserByEmail('')).toBeNull();
   });

   it('should not expose the persona testing fields as UM data', async () => {
      const user = (await service.getUserByEmail(MOCK_UM_USER_LIST[0].email)) as unknown as Record<string, unknown>;
      expect(user).not.toHaveProperty('persona_id');
      expect(user).not.toHaveProperty('test_group');
      expect(user).not.toHaveProperty('test_role');
   });

   it('should exclude users who have SUPER_ADMIN or LAB_ADMIN role in LIMS database', async () => {
      const mockPrisma = {
         user: {
            findMany: jest.fn().mockResolvedValue([
               { email: 'fyplims123@gmail.com' },
               { email: 'fyplims123+labadmin1@gmail.com' },
               { email: 'fyplims123+labadmin2@gmail.com' },
            ]),
         },
      };

      const customService = new MockUmService(mockPrisma as any);
      const staff = await customService.getStaffList();

      expect(staff.some((s) => s.email === 'fyplims123@gmail.com')).toBe(false);
      expect(staff.some((s) => s.email === 'fyplims123+labadmin1@gmail.com')).toBe(false);
      expect(staff.some((s) => s.email === 'fyplims123+labadmin2@gmail.com')).toBe(false);
   });

   it('should exclude configured admin SSO emails even if database has no records', async () => {
      const mockPrisma = {
         user: {
            findMany: jest.fn().mockResolvedValue([]),
         },
      };

      const customService = new MockUmService(mockPrisma as any);
      const staff = await customService.getStaffList();

      expect(staff.some((s) => s.email === 'fyplims123@gmail.com')).toBe(false);
      expect(staff.some((s) => s.email === 'fyplims123+labadmin1@gmail.com')).toBe(false);
      expect(staff.some((s) => s.email === 'fyplims123+labadmin2@gmail.com')).toBe(false);
   });
});

