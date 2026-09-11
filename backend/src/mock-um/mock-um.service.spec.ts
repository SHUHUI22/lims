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
      expect(staff.length).toBe(2);
   });

   it('should filter staff by position_code', () => {
      const staff = service.getStaffList({ position_code: 'DEAN' });
      expect(staff.length).toBe(1);
      expect(staff[0].position_code).toBe('DEAN');
      expect(staff[0].full_name).toBe('Prof. Dr. ABC');
   });

   it('should filter staff by search query', () => {
      const staff = service.getStaffList({ search: 'Physics' });
      expect(staff.length).toBe(1);
      expect(staff[0].department_name).toBe('Department of Physics');
   });

   it('should get staff by email', () => {
      const staff = service.getStaffByEmail('example@um.edu.my');
      expect(staff).toBeDefined();
      expect(staff.full_name).toBe('Prof. Dr. ABC');
   });

   it('should return available position definitions', () => {
      const positions = service.getPositions();
      expect(positions.length).toBeGreaterThan(0);
      expect(positions.some((p) => p.code === 'DEAN')).toBe(true);
   });
});
