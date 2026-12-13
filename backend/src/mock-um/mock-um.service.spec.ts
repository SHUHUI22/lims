import { Test, TestingModule } from '@nestjs/testing';
import { MockUmService } from './mock-um.service';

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

   it('should get staff by email', async () => {
      const allStaff = await service.getStaffList();
      const firstStaff = allStaff[0];
      const staff = await service.getStaffByEmail(firstStaff.email);
      expect(staff).toBeDefined();
      expect(staff?.full_name).toBe(firstStaff.full_name);
   });


   it('should return available position definitions', () => {
      const positions = service.getPositions();
      expect(positions.length).toBeGreaterThan(0);
      expect(positions.some((p) => p.code === 'DEAN')).toBe(true);
   });

   it('should get user by email for both students and staff from existing personas', () => {
      const allUsers = service.getAllUsers();
      const studentUser = allUsers.find((u) => u.user_category === 'UG_STUDENT');
      expect(studentUser).toBeDefined();

      const lookupStudent = service.getUserByEmail(studentUser!.email);
      expect(lookupStudent).toBeDefined();
      expect(lookupStudent?.matric_or_staff_id).toBe(studentUser?.matric_or_staff_id);

      const staffUser = allUsers.find((u) => u.user_category === 'STAFF');
      expect(staffUser).toBeDefined();
      const lookupStaff = service.getUserByEmail(staffUser!.email);
      expect(lookupStaff).toBeDefined();
      expect(lookupStaff?.full_name).toBe(staffUser?.full_name);
   });

   it('should get user by matric or staff ID from existing personas', () => {
      const allUsers = service.getAllUsers();
      const firstUser = allUsers[0];
      const lookup = service.getUserByMatricOrStaffId(firstUser.matric_or_staff_id);
      expect(lookup).toBeDefined();
      expect(lookup?.email).toBe(firstUser.email);
   });

   it('should find a student by matric ID and then by email', () => {
      const student = service.getUserByMatricOrStaffId('22010001');
      expect(student).toBeDefined();
      expect(student?.full_name).toBe('Aiman Hakimi bin Rosli');
      expect(student?.user_category).toBe('UG_STUDENT');
      expect(student?.is_active).toBe(true);
      expect(service.getUserByEmail(student!.email)?.matric_or_staff_id).toBe('22010001');
   });

   it('should not expose the persona testing fields as UM data', () => {
      const user = service.getAllUsers()[0] as unknown as Record<string, unknown>;
      expect(user).not.toHaveProperty('persona_id');
      expect(user).not.toHaveProperty('test_group');
      expect(user).not.toHaveProperty('test_role');
   });

   it('should filter all users by user_category and search query', () => {
      const ugStudents = service.getAllUsers({ user_category: 'UG_STUDENT' });
      expect(ugStudents.length).toBeGreaterThan(0);
      expect(ugStudents.every((u) => u.user_category === 'UG_STUDENT')).toBe(true);

      const searched = service.getAllUsers({ search: 'Aiman Hakimi' });
      expect(searched.length).toBe(1);
      expect(searched[0].matric_or_staff_id).toBe('22010001');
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

