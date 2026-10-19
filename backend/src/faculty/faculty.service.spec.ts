import { Test, TestingModule } from '@nestjs/testing';
import { FacultyService } from './faculty.service';
import { PrismaService } from '../prisma/prisma.service';

describe('FacultyService', () => {
   let service: FacultyService;
   let prisma: Partial<PrismaService>;

   const mockFaculties = [
      {
         faculty_id: 'fac-1',
         faculty_name: 'Faculty of Science',
         departments: [
            {
               department_id: 'dept-1',
               department_name: 'Department of Chemistry',
               faculty_id: 'fac-1',
            },
         ],
      },
   ];

   beforeEach(async () => {
      prisma = {
         faculty: {
            findMany: jest.fn().mockResolvedValue(mockFaculties),
         } as any,
         department: {
            findMany: jest.fn().mockResolvedValue(mockFaculties[0].departments),
         } as any,
      };

      const module: TestingModule = await Test.createTestingModule({
         providers: [
            FacultyService,
            { provide: PrismaService, useValue: prisma },
         ],
      }).compile();

      service = module.get<FacultyService>(FacultyService);
   });

   it('should return faculties list', async () => {
      const res = await service.getFaculties(false);
      expect(res).toBeDefined();
      expect(res.length).toBe(1);
      expect(res[0].faculty_name).toBe('Faculty of Science');
   });

   it('should return departments list for faculty', async () => {
      const res = await service.getDepartments('fac-1');
      expect(res).toBeDefined();
      expect(res.length).toBe(1);
      expect(res[0].department_name).toBe('Department of Chemistry');
   });
});
