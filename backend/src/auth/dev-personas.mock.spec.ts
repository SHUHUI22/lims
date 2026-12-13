import { getDevPersonas } from './dev-personas.mock';
import { MOCK_UM_USER_LIST } from '../mock-um/data/um-users.mock';
import { getAdminSeedConfig } from './admin-sso.config';
import { resolveUmRole } from './um-role';

describe('Test personas (Switch User list)', () => {
   const personas = getDevPersonas();
   const byId = (id: string) => personas.find((p) => p.persona_id === id)!;

   it('has every UM directory user as a persona, 15 in total', () => {
      expect(personas).toHaveLength(15);
      expect(personas.map((p) => p.email).sort()).toEqual(MOCK_UM_USER_LIST.map((u) => u.email).sort());
   });

   it('has no duplicate persona ids, emails or matric / staff IDs', () => {
      for (const key of ['persona_id', 'email', 'matric_or_staff_id'] as const) {
         const values = personas.map((p) => p[key].toLowerCase());
         expect(new Set(values).size).toBe(values.length);
      }
   });

   it('covers every applicant type', () => {
      const applicantRoles = personas.filter((p) => p.category === 'APPLICANT').map((p) => p.role);
      expect(new Set(applicantRoles)).toEqual(
         new Set(['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT', 'STAFF']),
      );
   });

   it('has a full approval chain in Science – Physics', () => {
      const science = personas.filter((p) => p.test_group === 'Science – Physics');
      const positions = science.map((p) => p.position_code);
      for (const code of ['HOD', 'DEPUTY_DEAN_UG', 'DEPUTY_DEAN_PG', 'DEAN']) {
         expect(positions).toContain(code);
      }
      expect(science.some((p) => p.category === 'APPROVER' && p.position_code === 'STAFF')).toBe(true);
   });

   it('gives approvers with a management position the PTJ_ADMIN role, and supervisors STAFF', () => {
      expect(byId('sci-hod').role).toBe('PTJ_ADMIN');
      expect(byId('sci-dean').role).toBe('PTJ_ADMIN');
      expect(byId('sci-deputy-dean-ug').role).toBe('PTJ_ADMIN');
      expect(byId('sci-supervisor').role).toBe('STAFF');
   });

   it('gives the configured admin emails their admin roles', () => {
      const admins = getAdminSeedConfig();
      expect(byId('super-admin')).toMatchObject({ role: 'SUPER_ADMIN', email: admins.superAdminEmail });
      expect(byId('lab-admin')).toMatchObject({ role: 'LAB_ADMIN', email: admins.labAdminEmail });
      expect(byId('lab-admin-2')).toMatchObject({ role: 'LAB_ADMIN', email: admins.labAdmin2Email });
   });

   it('gives each persona the same role Google login would', () => {
      for (const persona of personas) {
         const umUser = MOCK_UM_USER_LIST.find((u) => u.email === persona.email);
         expect(persona.role).toBe(resolveUmRole(persona.email, umUser));
      }
   });

   it('puts each Lab Admin in the faculty of the lab they manage in testing', () => {
      expect(byId('lab-admin')).toMatchObject({
         faculty_name: 'Deputy Vice-Chancellor (Research and Innovation)',
         department_name: 'Department of Research Development',
      });
      expect(byId('lab-admin-2')).toMatchObject({
         faculty_name: 'Faculty of Science',
         department_name: 'Department Of Physics',
      });
   });

   it('leaves out the developer own account unless DEV_INCLUDE_OWN_ACCOUNT=true (outside production)', () => {
      expect(personas.some((p) => p.persona_id === 'dev-own-student')).toBe(false);
   });

   describe('developer own account', () => {
      const original = { flag: process.env.DEV_INCLUDE_OWN_ACCOUNT, nodeEnv: process.env.NODE_ENV };

      afterEach(() => {
         jest.resetModules();
         if (original.flag === undefined) delete process.env.DEV_INCLUDE_OWN_ACCOUNT;
         else process.env.DEV_INCLUDE_OWN_ACCOUNT = original.flag;
         process.env.NODE_ENV = original.nodeEnv;
      });

      const loadPersonas = () => {
         let list: ReturnType<typeof getDevPersonas> = [];
         jest.isolateModules(() => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            list = (require('./dev-personas.mock') as typeof import('./dev-personas.mock')).getDevPersonas();
         });
         return list;
      };

      it('is added on the laptop when DEV_INCLUDE_OWN_ACCOUNT=true', () => {
         process.env.DEV_INCLUDE_OWN_ACCOUNT = 'true';
         process.env.NODE_ENV = 'development';
         const own = loadPersonas().find((p) => p.persona_id === 'dev-own-student');
         expect(own).toMatchObject({ role: 'UG_STUDENT', email: '23004975@siswa.um.edu.my' });
      });

      it('is never added in production, even with DEV_INCLUDE_OWN_ACCOUNT=true', () => {
         process.env.DEV_INCLUDE_OWN_ACCOUNT = 'true';
         process.env.NODE_ENV = 'production';
         expect(loadPersonas().some((p) => p.persona_id === 'dev-own-student')).toBe(false);
      });
   });

   it('defaults a user missing from the UM directory to STAFF', () => {
      expect(resolveUmRole('someone@example.com', null)).toBe('STAFF');
   });
});
