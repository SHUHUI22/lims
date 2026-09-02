import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import { getAdminSeedConfig } from '../src/auth/admin-sso.config';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
   throw new Error('DATABASE_URL is not set');
}

const prisma = new PrismaClient({
   adapter: new PrismaPg({ connectionString }),
});

async function main() {
   // ======================
   // Seed Roles
   // ======================

   const roles = [
      'UG_STUDENT',
      'PG_COURSEWORK_STUDENT',
      'PG_RESEARCH_STUDENT',
      'STAFF',
      'LAB_ADMIN',
      'PTJ_ADMIN',
      'SUPER_ADMIN',
      'EXTERNAL_USER',
   ];

   for (const role of roles) {
      await prisma.role.upsert({
         where: {
            role_name: role,
         },
         update: {},
         create: {
            role_name: role,
         },
      });
   }

   console.log('Roles seeded successfully');

   const faculties = [
      {
         faculty_name: 'Faculty of Arts and Social Sciences',
         departments: [
            'Department of Anthropology and Sociology',
            'Department of Chinese Studies',
            'Department of East Asian Studies',
            'Department of English',
            'Department of Geography',
            'Department of History',
            'Department of Indian Studies',
            'Department of International and Strategic Studies',
            'Department of Library and Information Science',
            'Department of Media and Communication Studies',
            'Department of Social Administration And Justice',
            'Department of South East Asian Studies',
         ],
      },

      {
         faculty_name: 'Faculty of Built Environment',
         departments: [
            'Department of Architecture',
            'Department of Building Surveying',
            'Department of Quantity Surveying',
            'Department of Real Estate',
            'Department of Urban and Regional Planning',
         ],
      },

      {
         faculty_name: 'Faculty of Business and Economics',
         departments: [
            'Department of Accounting',
            'Department of Decision Science',
            'Department of Economics',
            'Department of Finance',
            'Department of Management & Marketing',
            'Department of Political Science, Public Administration and Development Studies',
         ],
      },

      {
         faculty_name: 'Faculty of Computer Science and Information Technology',
         departments: [
            'Department of Artificial Intelligence',
            'Department of Computer System & Technology',
            'Department of Information System',
            'Department of Software Engineering',
            'Department of Multimedia',
         ],
      },

      {
         faculty_name: 'Faculty of Dentistry',
         departments: [
            'Department Of Community Oral Health & Clinical Prevention',
            'Department Of Oral and Craniofacial Sciences',
            'Department Of Oro-Maxillofacial Surgical & Medical Sciences',
            'Department Of Orthodontics, Paediatric and Special Care Dentistry',
            'Department Of Restorative Dentistry',
         ],
      },

      {
         faculty_name: 'Faculty of Education',
         departments: [
            'Department Of Curriculum and Instructional Technology',
            'Department Of Educational Foundations and Humanities',
            'Department Of Educational Management, Planning and Policy',
            'Department Of Educational Psychology and Counselling',
            'Department Of Language and Literacy Education',
            'Department Of Mathematics and Science Education',
         ],
      },

      {
         faculty_name: 'Faculty of Engineering',
         departments: [
            'Department Of Biomedical Engineering',
            'Department Of Chemical Engineering',
            'Department Of Civil Engineering',
            'Department Of Electrical Engineering',
            'Department Of Mechanical Engineering',
         ],
      },

      {
         faculty_name: 'Faculty of Languages and Linguistics',
         departments: [
            'Department Of Arabic Language and Middle Eastern Languages',
            'Department Of Asian and European Languages',
            'Department Of English Language',
            'Department Of Malaysian Languages and Applied Linguistics',
         ],
      },

      {
         faculty_name: 'Faculty of Medicine',
         departments: [
            'Department Clinical Oncology',
            'Department Of Anatomy',
            'Department Of Anesthesiology',
            'Department Of Biomedical Imaging',
            'Department Of Biomedical Science',
            'Department Of Emergency Medicine',
            'Department Of Medical Microbiology',
            'Department Of Medicine',
            'Department Of Molecular Medicine',
            'Department Of Nursing Science',
            'Department Of Obstetric and Gynaecology',
            'Department Of Ophthalmology',
            'Department Of Orthopaedic Surgery',
            'Department Of Otorhinolaryngology',
            'Department Of Paediatrics',
            'Department Of Pathology',
            'Department Of Pharmacology',
            'Department Of Physiology',
            'Department Of Primary Care Medicine',
            'Department Of Psychological Medicine',
            'Department Of Rehabilitation Medicine',
            'Department Of Social and Preventive Medicine',
            'Department Of Sports Medicine',
            'Department Of Surgery',
         ],
      },

      {
         faculty_name: 'Faculty of Pharmacy',
         departments: [
            'Department Of Clinical Pharmacy and Pharmacy Practice',
            'Department Of Pharmaceutical Chemistry',
            'Department Of Pharmaceutical Life Sciences',
            'Department Of Pharmaceutical Technology',
         ],
      },

      {
         faculty_name: 'Faculty of Science',
         departments: [
            'Department Of Chemistry',
            'Department Of Geology',
            'Department Of Physics',
            'Department Of Science and Technology Studies',
         ],
      },

      {
         faculty_name: 'Deputy Vice-Chancellor (Research and Innovation)',
         departments: [
            'Department of Research Development',
            'Department of Research Management',
            'Department of Innovation & Research Commercialization Management',
            'Department of Research Synergy',
            'UM Agroforestry',
         ],
      },
   ];

   // =========================
   // Seed faculties & departments
   // =========================

   for (const facultyData of faculties) {
      const faculty = await prisma.faculty.upsert({
         where: {
            faculty_name: facultyData.faculty_name,
         },

         update: {},

         create: {
            faculty_name: facultyData.faculty_name,
         },
      });

      for (const deptName of facultyData.departments) {
         await prisma.department.upsert({
            where: {
               department_name: deptName,
            },

            update: {},

            create: {
               department_name: deptName,
               faculty_id: faculty.faculty_id,
            },
         });
      }
   }

   console.log('Faculties and departments seeded successfully');

   // ======================
   // Get role IDs
   // ======================

   const labAdminRole = await prisma.role.findUniqueOrThrow({
      where: {
         role_name: 'LAB_ADMIN',
      },
   });

   const ptjAdminRole = await prisma.role.findUniqueOrThrow({
      where: {
         role_name: 'PTJ_ADMIN',
      },
   });

   const superAdminRole = await prisma.role.findUniqueOrThrow({
      where: {
         role_name: 'SUPER_ADMIN',
      },
   });

   // ======================
   // Get Departments
   // ======================

   const researchDevelopmentDept = await prisma.department.findUniqueOrThrow({
      where: {
         department_name: 'Department of Research Development',
      },
   });

   const adminSeedConfig = getAdminSeedConfig();

   // ======================
   // Seed LAB ADMIN
   // ======================

   await prisma.user.upsert({
      where: {
         email: adminSeedConfig.labAdminEmail,
      },

      update: {},

      create: {
         full_name: 'LIMS Lab Admin',
         email: adminSeedConfig.labAdminEmail,

         role_id: labAdminRole.role_id,

         internal_user: {
            create: {
               matric_or_staff_id: 'LAB001',

               department_id: researchDevelopmentDept.department_id,
               faculty_id: researchDevelopmentDept.faculty_id,
            },
         },
      },
   });

   // ======================
   // Seed PTJ ADMIN
   // ======================

   await prisma.user.upsert({
      where: {
         email: adminSeedConfig.ptjAdminEmail,
      },

      update: {},

      create: {
         full_name: 'LIMS PTJ Admin',
         email: adminSeedConfig.ptjAdminEmail,

         role_id: ptjAdminRole.role_id,

         internal_user: {
            create: {
               matric_or_staff_id: 'PTJ001',

               department_id: researchDevelopmentDept.department_id,
               faculty_id: researchDevelopmentDept.faculty_id,
            },
         },
      },
   });

   // ======================
   // Seed SUPER ADMIN
   // ======================

   await prisma.user.upsert({
      where: {
         email: adminSeedConfig.superAdminEmail,
      },

      update: {},

      create: {
         full_name: 'LIMS Super Admin',
         email: adminSeedConfig.superAdminEmail,

         role_id: superAdminRole.role_id,

         internal_user: {
            create: {
               matric_or_staff_id: 'SUPER001',

               department_id: researchDevelopmentDept.department_id,
               faculty_id: researchDevelopmentDept.faculty_id,
            },
         },
      },
   });

   console.log('Admin users seeded successfully');

   // ======================
   // Seed Survey Questions
   // ======================

   const surveyQuestions = [
      { section: 'SERVICE', description: 'Timeliness of work performed', display_order: 1 },
      { section: 'SERVICE', description: 'Quality of work performed', display_order: 2 },
      { section: 'SERVICE', description: 'Pricing/Surcharge', display_order: 3 },
      { section: 'SERVICE', description: 'Quality of reporting', display_order: 4 },
      { section: 'STAFF', description: 'Professional', display_order: 5 },
      { section: 'STAFF', description: 'Knowledgeable', display_order: 6 },
      { section: 'STAFF', description: 'Communication', display_order: 7 },
      { section: 'STAFF', description: 'Cooperation', display_order: 8 },
      { section: 'GENERAL', description: 'Environment (Comfort and cleanliness)', display_order: 9 },
      { section: 'GENERAL', description: 'Facilities', display_order: 10 },
      { section: 'OVERALL', description: 'OVERALL SERVICE SATISFACTORY', display_order: 11 },
   ];

   for (const q of surveyQuestions) {
      await prisma.surveyQuestion.upsert({
         where: { question_id: `seed-q-${q.display_order}` },
         update: {},
         create: {
            question_id: `seed-q-${q.display_order}`,
            section: q.section,
            description: q.description,
            display_order: q.display_order,
            is_active: true,
         },
      });
   }
   console.log('Survey questions seeded successfully');
}

main()
   .catch((e) => {
      console.error(e);
   })
   .finally(async () => {
      await prisma.$disconnect();
   });
