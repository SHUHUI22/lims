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

   it('should return all mock staff when no filter provided', () => {
      const staff = service.getStaffList();
      expect(staff.length).toBeGreaterThan(0);
   });

   it('should filter staff by position_code', () => {
      const staff = service.getStaffList({ position_code: 'DEAN' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff.every((s) => s.position_code === 'DEAN')).toBe(true);
   });

   it('should filter staff by faculty_name', () => {
      const staff = service.getStaffList({ faculty_name: 'Faculty of Science' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff.every((s) => s.faculty_name === 'Faculty of Science')).toBe(true);
   });

   it('should filter staff by department_name', () => {
      const staff = service.getStaffList({ department_name: 'Department Of Physics' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff[0].department_name).toBe('Department Of Physics');
   });

   it('should filter staff by search query', () => {
      const staff = service.getStaffList({ search: 'Physics' });
      expect(staff.length).toBeGreaterThan(0);
      expect(staff[0].department_name).toBe('Department Of Physics');
   });

   it('should get staff by email', () => {
      const allStaff = service.getStaffList();
      const firstStaff = allStaff[0];
      const staff = service.getStaffByEmail(firstStaff.email);
      expect(staff).toBeDefined();
      expect(staff?.full_name).toBe(firstStaff.full_name);
   });

   it('should return available position definitions', () => {
      const positions = service.getPositions();
      expect(positions.length).toBeGreaterThan(0);
      expect(positions.some((p) => p.code === 'DEAN')).toBe(true);
   });
});
