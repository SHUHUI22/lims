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

   // Lab Admin 2 belongs to Science – Physics, the faculty of the lab they manage in testing,
   // so the STAR cross-faculty auditor rule treats them as Science staff
   const physicsDept = await prisma.department.findUniqueOrThrow({
      where: {
         department_name: 'Department Of Physics',
      },
   });

   const adminSeedConfig = getAdminSeedConfig();

   // ======================
   // Seed LAB ADMIN 1
   // ======================

   await prisma.user.upsert({
      where: {
         email: adminSeedConfig.labAdminEmail,
      },

      update: {
         full_name: 'LIMS Lab Admin 1',
         internal_user: {
            update: {
               position: null,
            },
         },
      },

      create: {
         full_name: 'LIMS Lab Admin 1',
         email: adminSeedConfig.labAdminEmail,

         role_id: labAdminRole.role_id,

         internal_user: {
            create: {
               matric_or_staff_id: 'LAB001',
               position: null,

               department_id: researchDevelopmentDept.department_id,
               faculty_id: researchDevelopmentDept.faculty_id,
            },
         },
      },
   });

   // ======================
   // Seed LAB ADMIN 2
   // ======================

   await prisma.user.upsert({
      where: {
         email: adminSeedConfig.labAdmin2Email,
      },

      update: {
         role_id: labAdminRole.role_id,
         internal_user: {
            update: {
               matric_or_staff_id: 'LAB002',
               position: null,
               department_id: physicsDept.department_id,
               faculty_id: physicsDept.faculty_id,
            },
         },
      },

      create: {
         full_name: 'LIMS Lab Admin 2',
         email: adminSeedConfig.labAdmin2Email,

         role_id: labAdminRole.role_id,

         internal_user: {
            create: {
               matric_or_staff_id: 'LAB002',
               position: null,

               department_id: physicsDept.department_id,
               faculty_id: physicsDept.faculty_id,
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

      update: {
         internal_user: {
            update: {
               position: null,
            },
         },
      },

      create: {
         full_name: 'LIMS Super Admin',
         email: adminSeedConfig.superAdminEmail,

         role_id: superAdminRole.role_id,

         internal_user: {
            create: {
               matric_or_staff_id: 'SUPER001',
               position: null,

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

   // ======================================
   // Seed STAR Safety Compliance Items (15)
   // ======================================

   const safetyComplianceItems = [
      {
         sc_code: 'SC_01',
         sc_item: 'Tidak memakai Alat Pelindung Diri (PPE) yang lengkap mengikut aktiviti kerja selamat.',
         sc_item_en: 'Failure to wear complete Personal Protective Equipment (PPE) according to safe work activities.',
      },
      {
         sc_code: 'SC_02',
         sc_item: 'Merokok di kawasan Universiti',
         sc_item_en: 'Smoking within University premises.',
      },
      {
         sc_code: 'SC_03',
         sc_item: 'Menutup dan menghalang alat pencegah kebakaran seperti pili bomba, tangga kecemasan, dan laluan kecemasan BOMBA.',
         sc_item_en: 'Obstructing fire prevention equipment such as fire hydrants, emergency stairs, and BOMBA emergency routes.',
      },
      {
         sc_code: 'SC_04',
         sc_item: 'Melakukan pembakaran terbuka di kawasan Universiti.',
         sc_item_en: 'Conducting open burning within University premises.',
      },
      {
         sc_code: 'SC_05',
         sc_item: 'Bergurau (horseplay) di tempat kerja yang boleh mengundang kepada kemalangan.',
         sc_item_en: 'Engaging in horseplay/rough play in the workplace that could lead to accidents.',
      },
      {
         sc_code: 'SC_06',
         sc_item: 'Menjalankan kerja tanpa mematuhi prosedur kerja selamat (safe work Procedure).',
         sc_item_en: 'Performing work without complying with Safe Work Procedures (SWP).',
      },
      {
         sc_code: 'SC_07',
         sc_item: 'Tidak melaksanakan housekeeping yang mengundang kepada tempat kerja tidak selamat.',
         sc_item_en: 'Failing to carry out housekeeping leading to an unsafe workplace.',
      },
      {
         sc_code: 'SC_08',
         sc_item: 'Mengoperasi peralatan/jentera tanpa kelulusan dan sijil yang sah.',
         sc_item_en: 'Operating equipment/machinery without valid approval and certification.',
      },
      {
         sc_code: 'SC_09',
         sc_item: 'Menanggalkan atau mengubah peralatan pelindung keselamatan pada sesuatu peralatan/jentera.',
         sc_item_en: 'Removing or modifying safety protective devices on equipment/machinery.',
      },
      {
         sc_code: 'SC_10',
         sc_item: 'Menggunakan peralatan/kelengkapan yang telah rosak dan dalam keadaan yang tidak selamat.',
         sc_item_en: 'Using damaged and unsafe equipment/tools.',
      },
      {
         sc_code: 'SC_11',
         sc_item: 'Gagal memberi amaran atau peringatan kepada staf/pelajar mengenai kejadian bahaya yang mungkin berlaku disebabkan aktiviti kerja.',
         sc_item_en: 'Failing to provide warnings or notices to staff/students regarding potential hazards arising from work activities.',
      },
      {
         sc_code: 'SC_12',
         sc_item: 'Melaksanakan sesuatu kerja tanpa permit yang sah (seperti Permit to Work (PTW), Hot Work Permit, Confined Space Permit dan Working at Height Permit).',
         sc_item_en: 'Executing work without a valid permit (such as Permit to Work (PTW), Hot Work Permit, Confined Space Permit, and Working at Height Permit).',
      },
      {
         sc_code: 'SC_13',
         sc_item: 'Menjalankan sesuatu kerja ataupun aktiviti yang boleh ditafsirkan sebagai merbahaya dan mengundang bahaya terhadap orang lain.',
         sc_item_en: 'Carrying out work or activities that can be construed as dangerous and posing hazard to others.',
      },
      {
         sc_code: 'SC_14',
         sc_item: 'Ketakakuran kepada pematuhan Akta Makanan 1983. (seperti Sijil Latihan Pengendali Makanan (SLPM) dan tidak mematuhi etika pemakaian yang ditetapkan dan sebagainya)',
         sc_item_en: 'Non-compliance with the Food Act 1983 (such as Food Handler Training Certificate (SLPM), non-compliance with designated dress code, etc.).',
      },
      {
         sc_code: 'SC_15',
         sc_item: 'Kesalahan-kesalahan lain yang berkaitan dengan pematuhan kepada akta dan peraturan KKP dan Alam Sekitar.',
         sc_item_en: 'Other violations related to compliance with OSH and Environmental acts and regulations.',
      },
   ];

   for (const item of safetyComplianceItems) {
      await prisma.starSafetyComplianceItem.upsert({
         where: { sc_code: item.sc_code },
         update: {
            sc_item: item.sc_item,
            sc_item_en: item.sc_item_en,
         },
         create: {
            sc_code: item.sc_code,
            sc_item: item.sc_item,
            sc_item_en: item.sc_item_en,
         },
      });
   }
   console.log('STAR Safety Compliance items seeded successfully');

   const elements = [
      { element_code: "A", element_name: "Management & Organization", weightage: 0.15, total_original_list: 15 },
      { element_code: "B", element_name: "Personnel", weightage: 0.05, total_original_list: 5 },
      { element_code: "C", element_name: "Laboratory Services", weightage: 0.1, total_original_list: 10 },
      { element_code: "D", element_name: "Financial Management & Purchasing", weightage: 0.05, total_original_list: 5 },
      { element_code: "E", element_name: "Consumable Items & Stock", weightage: 0.05, total_original_list: 10 },
      { element_code: "F", element_name: "Equipment Management & Maintenance", weightage: 0.2, total_original_list: 20 },
      { element_code: "G", element_name: "Facility & Infrastructure", weightage: 0.1, total_original_list: 20 },
      { element_code: "H", element_name: "Laboratory Safety", weightage: 0.2, total_original_list: 58 },
      { element_code: "I", element_name: "Information Management, Document & Records", weightage: 0.05, total_original_list: 10 },
      { element_code: "J", element_name: "Laboratory Quality", weightage: 0.05, total_original_list: 5 },
   ];

   const items = [
      { element_code: "A", item_number: "A1", sub_element_title: "Structure", checklist_item: "Clear organizational chart exists and is up to date include backup / alternate roles are assigned", expected_evidence: ["Organizational chart", "List PIC / Backup Staff record"], evidence_group_id: null },
      { element_code: "A", item_number: "A2", sub_element_title: "Structure", checklist_item: "Job description are available and well-defined", expected_evidence: ["Functional Chart - Lab"], evidence_group_id: null },
      { element_code: "A", item_number: "A3", sub_element_title: "Laboratory QMS", checklist_item: "Laboratory referred documents including procedures, SOPs and guidelines are available", expected_evidence: ["Files of Procedures / SOP Guidelines (Softcopy / Hardcopy)"], evidence_group_id: null },
      { element_code: "A", item_number: "A4", sub_element_title: "Laboratory QMS", checklist_item: "Internal inspection / audits was implemented", expected_evidence: ["Information Management (audit / meeting) record / Inspection / Audit Report"], evidence_group_id: null },
      { element_code: "A", item_number: "A5", sub_element_title: "Laboratory QMS", checklist_item: "Nonconformance & Corrective Actions is documented and follow-up action completed", expected_evidence: ["Nonconformance & Corrective Actions record"], evidence_group_id: null },
      { element_code: "A", item_number: "A6", sub_element_title: "Laboratory QMS", checklist_item: "Customer satisfaction record is available (customer satisfaction survey)", expected_evidence: ["Customer satisfaction survey / complaint report"], evidence_group_id: null },
      { element_code: "A", item_number: "A7", sub_element_title: "Laboratory KPI", checklist_item: "Programme / Activities / Laboratory Logbook & PIC (sample / lab supervision per staff was recorded and updated)", expected_evidence: ["Log book / Programme Report"], evidence_group_id: null },
      { element_code: "A", item_number: "A8", sub_element_title: "5S - Sort", checklist_item: "Identify all items (apparatus, consumable, equipment etc) in the workspace (proper inventory list)", expected_evidence: ["Updated inventory / asset list"], evidence_group_id: null },
      { element_code: "A", item_number: "A9", sub_element_title: "5S - Sort", checklist_item: "Broken / obsolete equipment and consumables was labelled and disposed accordingly", expected_evidence: ["Broken / obsolete items labelled or disposed of"], evidence_group_id: null },
      { element_code: "A", item_number: "A10", sub_element_title: "5S - Sort", checklist_item: "Waste (chemical, biological, sharps) was segregated accordingly", expected_evidence: ["Waste (sample, general, glass) segregated according to requirements"], evidence_group_id: null },
      { element_code: "A", item_number: "A11", sub_element_title: "5S - Set in Order", checklist_item: "Fixed location was assigned for all tools, reagent and equipment", expected_evidence: ["Designated storage locations", "Shelves, drawers and containers are labelled", "Items are returned to their assigned location"], evidence_group_id: "evgrp-A11-A12" },
      { element_code: "A", item_number: "A12", sub_element_title: "5S - Set in Order", checklist_item: "Storage, shelves, drawers and containers was clearly labelled", expected_evidence: ["Designated storage locations", "Shelves, drawers and containers are labelled", "Items are returned to their assigned location"], evidence_group_id: "evgrp-A11-A12" },
      { element_code: "A", item_number: "A13", sub_element_title: "5S - Shine", checklist_item: "Cleaning activities were carried out as required to ensure working areas and equipment were clean and dust-free and well maintained", expected_evidence: ["Cleaning schedule / checklist", "Clean and tidy work areas", "Equipment is clean and well maintained"], evidence_group_id: null },
      { element_code: "A", item_number: "A14", sub_element_title: "5S - Standardize", checklist_item: "SOP / Checklist / Schedule to maintain the 5S is implemented", expected_evidence: ["Approved SOP or work instruction report", "Standardised labelling system / signage / designated area", "Routine inspection / checklist completed"], evidence_group_id: null },
      { element_code: "A", item_number: "A15", sub_element_title: "5S - Sustain", checklist_item: "Visible signage / awareness / programme for good practice", expected_evidence: ["5S awareness / signage displayed", "Staff training or awareness records", "Periodic 5S audit or inspection records"], evidence_group_id: null },
      { element_code: "B", item_number: "B1", sub_element_title: "Training / Continuing Education", checklist_item: "Training records are up-to-date for all active staff", expected_evidence: ["TNA Report", "Certificates of completion", "Training records / Logs", "Attendance records", "Course material / content (Slides, training syllabus)", "Professional certification maintenance", "Examination or assessment result", "On job training / coaching record", "Seminar / Webinar records"], evidence_group_id: "evgrp-B1-B5" },
      { element_code: "B", item_number: "B2", sub_element_title: "Training / Continuing Education", checklist_item: "Training Need Analysis (TNA) / Annual Re-training Plan is documented (Physical or Online)", expected_evidence: ["TNA Report", "Certificates of completion", "Training records / Logs", "Attendance records", "Course material / content (Slides, training syllabus)", "Professional certification maintenance", "Examination or assessment result", "On job training / coaching record", "Seminar / Webinar records"], evidence_group_id: "evgrp-B1-B5" },
      { element_code: "B", item_number: "B3", sub_element_title: "Training / Continuing Education", checklist_item: "New staff orientation procedure is available and recorded if applicable", expected_evidence: ["TNA Report", "Certificates of completion", "Training records / Logs", "Attendance records", "Course material / content (Slides, training syllabus)", "Professional certification maintenance", "Examination or assessment result", "On job training / coaching record", "Seminar / Webinar records"], evidence_group_id: "evgrp-B1-B5" },
      { element_code: "B", item_number: "B4", sub_element_title: "Competency Assessment", checklist_item: "Training evaluation record of the staff is available", expected_evidence: ["TNA Report", "Certificates of completion", "Training records / Logs", "Attendance records", "Course material / content (Slides, training syllabus)", "Professional certification maintenance", "Examination or assessment result", "On job training / coaching record", "Seminar / Webinar records"], evidence_group_id: "evgrp-B1-B5" },
      { element_code: "B", item_number: "B5", sub_element_title: "Professional Development", checklist_item: "Planning and implementation programme / activities (safety training, technical training etc) for career development are implemented", expected_evidence: ["TNA Report", "Certificates of completion", "Training records / Logs", "Attendance records", "Course material / content (Slides, training syllabus)", "Professional certification maintenance", "Examination or assessment result", "On job training / coaching record", "Seminar / Webinar records"], evidence_group_id: "evgrp-B1-B5" },
      { element_code: "C", item_number: "C1", sub_element_title: "Customer Group Identification", checklist_item: "Customer groups are identified and procedure of handling of test item is documented and updated for Services Lab", expected_evidence: ["Lab user list", "Log book", "Customer category"], evidence_group_id: null },
      { element_code: "C", item_number: "C2", sub_element_title: "Service Lab", checklist_item: "Visibility of services is available & reachable through Website / UMPOINT (priority) / media social / others channel", expected_evidence: ["Website / online booking system", "Customer acceptance form / review of analysis form", "Personnel Competency (Staff qualification cert)", "Test records & results (approve by Lab Manager / signatory)", "Customer Survey form / record", "Calibration / Standard reference cert", "Environmental control record (temperature / humidity / atm. pressure if applicable)", "MOA / MOU", "Ethical approval record", "Data storage"], evidence_group_id: "evgrp-C2-C7" },
      { element_code: "C", item_number: "C3", sub_element_title: "Service Lab", checklist_item: "Review of analysis request (parameter, sample type etc) is conducted", expected_evidence: ["Website / online booking system", "Customer acceptance form / review of analysis form", "Personnel Competency (Staff qualification cert)", "Test records & results (approve by Lab Manager / signatory)", "Customer Survey form / record", "Calibration / Standard reference cert", "Environmental control record (temperature / humidity / atm. pressure if applicable)", "MOA / MOU", "Ethical approval record", "Data storage"], evidence_group_id: "evgrp-C2-C7" },
      { element_code: "C", item_number: "C4", sub_element_title: "Service Lab", checklist_item: "Delivery of test results upon consent by both party (Customer and Lab Provider)", expected_evidence: ["Website / online booking system", "Customer acceptance form / review of analysis form", "Personnel Competency (Staff qualification cert)", "Test records & results (approve by Lab Manager / signatory)", "Customer Survey form / record", "Calibration / Standard reference cert", "Environmental control record (temperature / humidity / atm. pressure if applicable)", "MOA / MOU", "Ethical approval record", "Data storage"], evidence_group_id: "evgrp-C2-C7" },
      { element_code: "C", item_number: "C5", sub_element_title: "Service Lab", checklist_item: "Procedures must follow the regulation by Universiti / MOA / MOU if related", expected_evidence: ["Website / online booking system", "Customer acceptance form / review of analysis form", "Personnel Competency (Staff qualification cert)", "Test records & results (approve by Lab Manager / signatory)", "Customer Survey form / record", "Calibration / Standard reference cert", "Environmental control record (temperature / humidity / atm. pressure if applicable)", "MOA / MOU", "Ethical approval record", "Data storage"], evidence_group_id: "evgrp-C2-C7" },
      { element_code: "C", item_number: "C6", sub_element_title: "Service Lab", checklist_item: "Ethical approval obtained if related", expected_evidence: ["Website / online booking system", "Customer acceptance form / review of analysis form", "Personnel Competency (Staff qualification cert)", "Test records & results (approve by Lab Manager / signatory)", "Customer Survey form / record", "Calibration / Standard reference cert", "Environmental control record (temperature / humidity / atm. pressure if applicable)", "MOA / MOU", "Ethical approval record", "Data storage"], evidence_group_id: "evgrp-C2-C7" },
      { element_code: "C", item_number: "C7", sub_element_title: "Service Lab", checklist_item: "Data / result recorded subjected to P&C", expected_evidence: ["Website / online booking system", "Customer acceptance form / review of analysis form", "Personnel Competency (Staff qualification cert)", "Test records & results (approve by Lab Manager / signatory)", "Customer Survey form / record", "Calibration / Standard reference cert", "Environmental control record (temperature / humidity / atm. pressure if applicable)", "MOA / MOU", "Ethical approval record", "Data storage"], evidence_group_id: "evgrp-C2-C7" },
      { element_code: "C", item_number: "C8", sub_element_title: "Teaching / Class Experiment", checklist_item: "Planning and schedule classes", expected_evidence: ["Course planning and schedule"], evidence_group_id: null },
      { element_code: "C", item_number: "C9", sub_element_title: "Teaching / Class Experiment", checklist_item: "Materials for experiment prepared and function", expected_evidence: ["Student attendance records"], evidence_group_id: null },
      { element_code: "C", item_number: "C10", sub_element_title: "Teaching / Class Experiment", checklist_item: "Class conducted according to schedule", expected_evidence: ["Class / training / practical delivery records"], evidence_group_id: null },
      { element_code: "D", item_number: "D1", sub_element_title: "Budget Planning", checklist_item: "List of yearly budget planning conducted according to laboratory needs and objectives", expected_evidence: ["Yearly budget planning record", "Record of purchasing PO / invoice", "Inventory list", "Licence certificate", "Communication record (email / telephone call)", "Contract agreement", "Supplier evaluation report (FIRST)", "Tagging / inventory records"], evidence_group_id: "evgrp-D1-D5" },
      { element_code: "D", item_number: "D2", sub_element_title: "Purchasing and Monitoring", checklist_item: "Purchasing follow UM Bursary requirement", expected_evidence: ["Yearly budget planning record", "Record of purchasing PO / invoice", "Inventory list", "Licence certificate", "Communication record (email / telephone call)", "Contract agreement", "Supplier evaluation report (FIRST)"], evidence_group_id: "evgrp-D1-D5" },
      { element_code: "D", item_number: "D3", sub_element_title: "Supplies & Consumables", checklist_item: "List of supplies & consumables was recorded", expected_evidence: ["Yearly budget planning record", "Record of purchasing PO / invoice", "Inventory list", "Licence certificate", "Communication record (email / telephone call)", "Contract agreement", "Supplier evaluation report (FIRST)"], evidence_group_id: "evgrp-D1-D5" },
      { element_code: "D", item_number: "D4", sub_element_title: "Critical Services", checklist_item: "PM, Calibration, License, service contract, certification, regulation works, etc was conducted as necessary", expected_evidence: ["Yearly budget planning record", "Record of purchasing PO / invoice", "Inventory list", "Licence certificate", "Communication record (email / telephone call)", "Contract agreement", "Supplier evaluation report (FIRST)"], evidence_group_id: "evgrp-D1-D5" },
      { element_code: "D", item_number: "D5", sub_element_title: "Contract Review", checklist_item: "Contract review followed UM Bursary & Legal Office requirement if applicable (Vendor evaluation)", expected_evidence: ["Yearly budget planning record", "Record of purchasing PO / invoice", "Inventory list", "Licence certificate", "Communication record (email / telephone call)", "Contract agreement", "Supplier evaluation report (FIRST)"], evidence_group_id: "evgrp-D1-D5" },
      { element_code: "E", item_number: "E1", sub_element_title: "Items Listing & Storage", checklist_item: "Consumable masterlist with descriptions, specifications, and units are documented and updated", expected_evidence: ["Masterlist / logbook / excel / sharepoint"], evidence_group_id: "evgrp-E1-E2" },
      { element_code: "E", item_number: "E2", sub_element_title: "Items Listing & Storage", checklist_item: "Minimum stock level defined for each item", expected_evidence: ["Masterlist / logbook / excel / sharepoint"], evidence_group_id: "evgrp-E1-E2" },
      { element_code: "E", item_number: "E3", sub_element_title: "Items Listing & Storage", checklist_item: "Items are stored appropriately at suitable and adequate storage", expected_evidence: ["Maintenance records for storage systems"], evidence_group_id: null },
      { element_code: "E", item_number: "E4", sub_element_title: "Checking and Update", checklist_item: "Stock levels are updated immediately following each use and routinely monitored at defined intervals (daily, weekly, or monthly, as applicable)", expected_evidence: ["Masterlist / Checklist items / logbook / excel / sharepoint"], evidence_group_id: "evgrp-E4-E6" },
      { element_code: "E", item_number: "E5", sub_element_title: "Checking and Update", checklist_item: "Expiry dates and damaged / expired items are monitored, recorded, disposed, and documented", expected_evidence: ["Masterlist / Checklist items / logbook / excel / sharepoint"], evidence_group_id: "evgrp-E4-E6" },
      { element_code: "E", item_number: "E6", sub_element_title: "Checking and Update", checklist_item: "Stock records and inventory updates are reviewed and approved by the supervisor / head", expected_evidence: ["Masterlist / Checklist items / logbook / excel / sharepoint"], evidence_group_id: "evgrp-E4-E6" },
      { element_code: "E", item_number: "E7", sub_element_title: "Management Planning", checklist_item: "Consumption trends reviewed (depend on usage eg.month/quarterly/yearly)", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: "evgrp-E7-E8" },
      { element_code: "E", item_number: "E8", sub_element_title: "Management Planning", checklist_item: "Reorder / Procurement plan schedule was established", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: "evgrp-E7-E8" },
      { element_code: "E", item_number: "E9", sub_element_title: "Management Planning", checklist_item: "Budget allocation aligned with usage needs", expected_evidence: ["Procurement records / consumption records / inventory trend"], evidence_group_id: null },
      { element_code: "E", item_number: "E10", sub_element_title: "Management Planning", checklist_item: "First-Expiry-First-Out (FEFO) or First-In-First-Out (FIFO) principles are implemented for consumable stock management", expected_evidence: ["Signage / procedures"], evidence_group_id: null },
      { element_code: "F", item_number: "F1", sub_element_title: "Equipment Procurement", checklist_item: "Purchasing record (PO, DO, Invoice etc) is recorded and reachable", expected_evidence: ["FIRST UM / Related System"], evidence_group_id: null },
      { element_code: "F", item_number: "F2", sub_element_title: "Equipment Registration & Inventory", checklist_item: "Tagging according to UMPoint system", expected_evidence: ["UMPOINT"], evidence_group_id: null },
      { element_code: "F", item_number: "F3", sub_element_title: "Equipment Registration & Inventory", checklist_item: "Updated inventory list available", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F4", sub_element_title: "Equipment Registration & Inventory", checklist_item: "Equipment status clearly indicated (active, under repair, obsolete)", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F5", sub_element_title: "Installation / Validation", checklist_item: "Equipment installed according to manufacturer requirements", expected_evidence: ["Commissioning report"], evidence_group_id: null },
      { element_code: "F", item_number: "F6", sub_element_title: "Installation / Validation", checklist_item: "Equipment commissioning report is available", expected_evidence: ["Commissioning report"], evidence_group_id: null },
      { element_code: "F", item_number: "F7", sub_element_title: "Outsource Maintenance", checklist_item: "Preventive maintenance schedule available and maintenance performed and recorded", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F8", sub_element_title: "Self Maintenance", checklist_item: "Maintenance planning schedule", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F9", sub_element_title: "Self Maintenance", checklist_item: "Conduct maintenance according to the scheduled plan", expected_evidence: ["Maintenance service report"], evidence_group_id: null },
      { element_code: "F", item_number: "F10", sub_element_title: "Self Maintenance", checklist_item: "Problem rectification and action plan", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F11", sub_element_title: "Calibration", checklist_item: "Calibration schedule defined", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F12", sub_element_title: "Calibration", checklist_item: "Calibration performed by certified personnel / vendor", expected_evidence: ["Certification report / test report"], evidence_group_id: null },
      { element_code: "F", item_number: "F13", sub_element_title: "Calibration", checklist_item: "Internal calibration / verification is performed in-house by trained personnel (self-calibration) using suitable standard", expected_evidence: ["Checklist / records / filing"], evidence_group_id: null },
      { element_code: "F", item_number: "F14", sub_element_title: "Calibration", checklist_item: "Calibration certificates valid and filed", expected_evidence: ["Filing system"], evidence_group_id: null },
      { element_code: "F", item_number: "F15", sub_element_title: "Troubleshooting", checklist_item: "SOP available for common issues", expected_evidence: ["Approved SOP / control copy"], evidence_group_id: null },
      { element_code: "F", item_number: "F16", sub_element_title: "Troubleshooting", checklist_item: "Issues are properly recorded and tracked", expected_evidence: ["Logbook / excel / sharepoint"], evidence_group_id: null },
      { element_code: "F", item_number: "F17", sub_element_title: "Service & Repair", checklist_item: "Service contracts maintained and repair records documented", expected_evidence: ["Service report / logbook / excel / sharepoint / filing system"], evidence_group_id: null },
      { element_code: "F", item_number: "F18", sub_element_title: "Records", checklist_item: "Equipment usage, maintenance and calibration records complete", expected_evidence: ["Logbook / excel / sharepoint / filing system"], evidence_group_id: null },
      { element_code: "F", item_number: "F19", sub_element_title: "Records", checklist_item: "Documentation easily accessible for audit", expected_evidence: ["Document control records"], evidence_group_id: null },
      { element_code: "F", item_number: "F20", sub_element_title: "Certification and License", checklist_item: "Equipment is certified / license and regularly maintained", expected_evidence: ["Certification report / test report / filing system"], evidence_group_id: null },
      { element_code: "G", item_number: "G1", sub_element_title: "Air Conditioning & Ventilation", checklist_item: "Temperature controlled within required range", expected_evidence: ["Temperature log sheet (daily / continuous recording)"], evidence_group_id: null },
      { element_code: "G", item_number: "G2", sub_element_title: "Air Conditioning & Ventilation", checklist_item: "Ventilation / General Exhaust System operational", expected_evidence: ["Inspection checklist (fan / exhaust working condition)"], evidence_group_id: null },
      { element_code: "G", item_number: "G3", sub_element_title: "Air Conditioning & Ventilation", checklist_item: "Humidity monitored", expected_evidence: ["Calibration certificate for thermometer / sensor"], evidence_group_id: null },
      { element_code: "G", item_number: "G4", sub_element_title: "Lighting", checklist_item: "Adequate lighting for lab activities", expected_evidence: ["Inspection report / Photo / video"], evidence_group_id: null },
      { element_code: "G", item_number: "G5", sub_element_title: "Table / Workbench / Cabinet", checklist_item: "Work surfaces clean and tidy", expected_evidence: ["Routine cleaning schedule and logbook records / photo"], evidence_group_id: null },
      { element_code: "G", item_number: "G6", sub_element_title: "Table / Workbench / Cabinet", checklist_item: "Chemical-resistant table / workbench used where needed", expected_evidence: ["Equipment inventory list specifying chemical-resistant materials (e.g., epoxy resin, stainless steel)"], evidence_group_id: null },
      { element_code: "G", item_number: "G7", sub_element_title: "Table / Workbench / Cabinet", checklist_item: "No overcrowding or obstruction", expected_evidence: ["Photographic evidence of unobstructed aisles, exits, and emergency routes"], evidence_group_id: null },
      { element_code: "G", item_number: "G8", sub_element_title: "Table / Workbench / Cabinet", checklist_item: "Cabinet properly arranged & Labelled", expected_evidence: ["Signage / Labels"], evidence_group_id: null },
      { element_code: "G", item_number: "G9", sub_element_title: "Security", checklist_item: "Access control implemented / CCTV (if applicable) functioning", expected_evidence: ["Card / key system etc"], evidence_group_id: null },
      { element_code: "G", item_number: "G10", sub_element_title: "Security", checklist_item: "Procedures for after working hours operations are established", expected_evidence: ["CCTV system maintenance / service report from vendor or facility unit"], evidence_group_id: null },
      { element_code: "G", item_number: "G11", sub_element_title: "Security", checklist_item: "Authorised personnel list, emergency contact number are updated and displayed", expected_evidence: ["Latest authorised personnel list shown at laboratory entrance or notice board"], evidence_group_id: null },
      { element_code: "G", item_number: "G12", sub_element_title: "Engineering Control (Fumehood, Exhaust Fan)", checklist_item: "Local Exhaust Ventilation (LEV) system function properly and tested", expected_evidence: ["Certification report / test report"], evidence_group_id: null },
      { element_code: "G", item_number: "G13", sub_element_title: "Engineering Control (Fumehood, Exhaust Fan)", checklist_item: "Regular inspection and certification completed", expected_evidence: ["Certification report / test report"], evidence_group_id: null },
      { element_code: "G", item_number: "G14", sub_element_title: "Engineering Control (Fumehood, Exhaust Fan)", checklist_item: "Clear from any obstacle", expected_evidence: ["Certification report / test report / checklist"], evidence_group_id: null },
      { element_code: "G", item_number: "G15", sub_element_title: "Civil and Building Safety", checklist_item: "Wall - no cracks, mold, water stains etc", expected_evidence: ["Routine facility inspection checklist / internal audit"], evidence_group_id: null },
      { element_code: "G", item_number: "G16", sub_element_title: "Civil and Building Safety", checklist_item: "Ceiling - no cracks, mold, water stains, leaking etc", expected_evidence: ["Routine facility inspection checklist / internal audit"], evidence_group_id: null },
      { element_code: "G", item_number: "G17", sub_element_title: "Civil and Building Safety", checklist_item: "Drainage and floors were well maintained and monitored", expected_evidence: ["Routine facility inspection checklist / internal audit"], evidence_group_id: null },
      { element_code: "G", item_number: "G18", sub_element_title: "Electrical", checklist_item: "Electrical cable is covered and organized", expected_evidence: ["Routine facility inspection checklist / internal audit"], evidence_group_id: null },
      { element_code: "G", item_number: "G19", sub_element_title: "Electrical", checklist_item: "Power sockets are installed in appropriate locations, and extension cords are used safely without overloading", expected_evidence: ["Routine facility inspection checklist / internal audit"], evidence_group_id: null },
      { element_code: "G", item_number: "G20", sub_element_title: "Electrical", checklist_item: "High voltage labelled and visible", expected_evidence: ["Routine facility inspection checklist / internal audit"], evidence_group_id: null },
      { element_code: "H", item_number: "H1", sub_element_title: "Workplace Safety", checklist_item: "Safety signs & Labelling (according to OSHE) are clearly displayed", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H2", sub_element_title: "Workplace Safety", checklist_item: "Unobstructed pathways", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H3", sub_element_title: "Workplace Safety", checklist_item: "Proper and orderly storage / arrangement of items", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H4", sub_element_title: "Workplace Safety", checklist_item: "Verification of structural integrity of work platforms / load-bearing capacity and clearly displayed (if related only)", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H5", sub_element_title: "Workplace Safety", checklist_item: "Demarcation / marking of work areas - Good condition of floors, platforms, and stairs", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H6", sub_element_title: "Workplace Safety", checklist_item: "Open edges properly guarded / Floor openings and holes covered / guarded", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H7", sub_element_title: "Workplace Safety", checklist_item: "Emergency Exit plan / layout are displayed and communicated to users", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H8", sub_element_title: "Workplace Safety", checklist_item: "Cleanliness and housekeeping of the work area", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H9", sub_element_title: "Workplace Safety", checklist_item: "Risk control (HIRARC) from equipment / environmental / occupational factors", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H10", sub_element_title: "Workplace Safety", checklist_item: "Personnel do not work alone when conducting high-risk procedures after working hour", expected_evidence: ["Physical inspection (site observation)", "Safety signage (exit, emergency light)", "Photographic evidence if needed", "Risk assessment (HIRARC)", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H1-H10" },
      { element_code: "H", item_number: "H11", sub_element_title: "Ergonomics (general / workplace safety)", checklist_item: "Evaluation of workstation design, posture, and work practices to ensure tasks are performed in a way that minimizes musculoskeletal strain and supports worker comfort, efficiency, and safety", expected_evidence: ["Workplace assessment checklist", "Observation report", "Staff feedback / survey"], evidence_group_id: "evgrp-H11-H12" },
      { element_code: "H", item_number: "H12", sub_element_title: "Ergonomics (general / workplace safety)", checklist_item: "Appropriate ergonomic facilities (e.g., adjustable chairs, adjustable tables, wrist supports, and adequate lighting) are provided", expected_evidence: ["Workplace assessment checklist", "Observation report", "Staff feedback / survey"], evidence_group_id: "evgrp-H11-H12" },
      { element_code: "H", item_number: "H13", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "Emergency shower and eyewash station are functional", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H14", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "Spill kits are available and accessible", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H15", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "Staff are trained on emergency response procedures, (including and not limited to chemical, biological, radiation, fire, and other emergency incidents.)", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H16", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "Fire extinguisher is available and inspected", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H17", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "First aid kit is accessible and maintained (not expired)", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H18", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "Proper PPE is worn (gloves, lab coat, goggles, etc.)", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H19", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "PPE are used appropriately (Additional shielding PPE is used when required eg: radiation / biological lab)", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H20", sub_element_title: "PPE/Emergency response/spillage/eyewash (chemicals/biological/radiation)", checklist_item: "PPE is checked regularly for contamination or damage - PPE is removed and disposed / decontaminated properly after use", expected_evidence: ["Eyewash & shower inspection log", "Spill kit checklist", "Fire extinguisher inspection tag", "First aid checklist", "Emergency response SOP"], evidence_group_id: "evgrp-H13-H20" },
      { element_code: "H", item_number: "H21", sub_element_title: "Biological Management", checklist_item: "All biological materials are recorded (type, source, quantity, storage location)", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H22", sub_element_title: "Biological Management", checklist_item: "The appropriate biosafety level (BSL) is identified and documented", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H23", sub_element_title: "Biological Management", checklist_item: "A sample inventory and tracking system is maintained", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H24", sub_element_title: "Biological Management", checklist_item: "Current approved SOPs are available and followed", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H25", sub_element_title: "Biological Management", checklist_item: "Appropriate biosafety practices are implemented according to the designated biosafety level (BSL-1, BSL-2, or BSL-3, as applicable)", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H26", sub_element_title: "Biological Management", checklist_item: "Only trained and authorized personnel are permitted to handle biological materials", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H27", sub_element_title: "Biological Management", checklist_item: "Access to biological storage is restricted to authorized personnel", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H28", sub_element_title: "Biological Management", checklist_item: "Backup storage systems are available for critical samples (if applicable)", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H29", sub_element_title: "Biological Management", checklist_item: "Biological waste is segregated properly (infectious, sharps, general waste)", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H30", sub_element_title: "Biological Management", checklist_item: "Scheduled Waste containers are labeled with symbols", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H31", sub_element_title: "Biological Management", checklist_item: "Sharps are disposed in puncture-resistant containers", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H32", sub_element_title: "Biological Management", checklist_item: "Work surfaces are disinfected before and after procedures", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H33", sub_element_title: "Biological Management", checklist_item: "Spill kits and decontamination procedures are accessible", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H34", sub_element_title: "Biological Management", checklist_item: "Incident and exposure reporting system is available for personnel", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H35", sub_element_title: "Biological Management", checklist_item: "Emergency procedures are available and readily accessible", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H36", sub_element_title: "Biological Management", checklist_item: "Laboratory activities comply with the Universiti Malaya Policy and Procedures on Biosafety and Biosecurity", expected_evidence: ["Inventory list (logbook / Excel / LIMS)", "Sample tracking system record", "BSL classification document", "Emergency Response Plan Document"], evidence_group_id: "evgrp-H21-H36" },
      { element_code: "H", item_number: "H37", sub_element_title: "Chemical Management", checklist_item: "Chemical registry and inventory is updated and maintained", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H38", sub_element_title: "Chemical Management", checklist_item: "Safety Data Sheets (SDS) are available and accessible", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H39", sub_element_title: "Chemical Management", checklist_item: "Chemicals are labeled according to GHS (Globally Harmonized System)", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H40", sub_element_title: "Chemical Management", checklist_item: "Expired or unused chemicals are identified for disposal", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H41", sub_element_title: "Chemical Management", checklist_item: "Chemicals are stored according to compatibility (acids, bases, flammables, oxidizers, volatile, corrosive, etc.)", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H42", sub_element_title: "Chemical Management", checklist_item: "Designated chemical storage cabinet is well maintained and function properly", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H43", sub_element_title: "Chemical Management", checklist_item: "Chemical containers are properly closed and in good condition", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H44", sub_element_title: "Chemical Management", checklist_item: "Secondary containment for chemicals is provided", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H45", sub_element_title: "Chemical Management", checklist_item: "No chemical stored and left in fume hood", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H46", sub_element_title: "Chemical Management", checklist_item: "Only trained personnel handle hazardous chemicals", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H47", sub_element_title: "Chemical Management", checklist_item: "Chemical waste is properly segregated, labelled and stored according to scheduled waste regulations", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H48", sub_element_title: "Chemical Management", checklist_item: "Waste disposal records are maintained", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H49", sub_element_title: "Chemical Management", checklist_item: "Periodic inspections of chemical storage areas are conducted, and corrective actions are documented", expected_evidence: ["Chemical inventory list", "SDS file (hardcopy / digital)", "GHS labeling (photo)", "Chemical registration record (According to CHRA)", "Storage cabinet inspection (photo)", "Compatibility chart / SOP", "Safety signage", "SOP document", "Training record", "Fume hood inspection record", "Waste disposal record (licensed contractor)", "Scheduled waste manifest", "Labeling on containers (photo)", "Emergency procedures"], evidence_group_id: "evgrp-H37-H49" },
      { element_code: "H", item_number: "H50", sub_element_title: "Radiation Management", checklist_item: "Use of radiation sources and related radiation work approved by the Radiation Protection Services Unit", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H51", sub_element_title: "Radiation Management", checklist_item: "Radiation signage displayed in laboratory / room and near radiation source", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H52", sub_element_title: "Radiation Management", checklist_item: "Licenses / permits are valid and up to date", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H53", sub_element_title: "Radiation Management", checklist_item: "Standard Operating Procedures (SOPs) are available and followed", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H54", sub_element_title: "Radiation Management", checklist_item: "Radiation survey meters are available and functional", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H55", sub_element_title: "Radiation Management", checklist_item: "Area monitoring is conducted regularly", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H56", sub_element_title: "Radiation Management", checklist_item: "Access to radiation areas (laboratory / room) restricted to authorized personnel under supervision of the radiation worker only", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H57", sub_element_title: "Radiation Management", checklist_item: "Radioactive waste is segregated properly (solid, liquid, sharps)", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "H", item_number: "H58", sub_element_title: "Radiation Management", checklist_item: "Waste containers are clearly labeled with radiation symbols", expected_evidence: ["License / permit (AELB)", "Radiation inventory log", "SOP document", "Reports from UPPS / Radiation Impact Assessment", "Dosimeter report", "Survey meter calibration cert", "Monitoring logbook", "Storage area inspection (photo)", "Shielding equipment record", "Access control log", "Radioactive waste record", "Disposal log", "Compliance report"], evidence_group_id: "evgrp-H50-H58" },
      { element_code: "I", item_number: "I1", sub_element_title: "Confidentiality", checklist_item: "Lab data is accessed only by authorized personnel", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I2", sub_element_title: "Confidentiality", checklist_item: "Passwords and login credentials are protected", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I3", sub_element_title: "Logs, Records & Reporting", checklist_item: "Laboratory documents are available and traceable", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I4", sub_element_title: "Logs, Records & Reporting", checklist_item: "Only the latest version of documents is used", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I5", sub_element_title: "Computer System (Digital Systems)", checklist_item: "Laboratory system / Digital records is functioning properly", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I6", sub_element_title: "Computer System (Digital Systems)", checklist_item: "Audit / Inspection trails are available", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I7", sub_element_title: "Computer System (Digital Systems)", checklist_item: "User access levels are controlled", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I8", sub_element_title: "Record Storage", checklist_item: "Records / Data are stored securely and backed up regularly (physical / digital)", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I9", sub_element_title: "Record Storage", checklist_item: "Records are easily retrievable when needed", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "I", item_number: "I10", sub_element_title: "Record Storage", checklist_item: "Record disposal follows proper procedures", expected_evidence: ["Access control policy", "User access log (system)", "Password policy document", "Data protection SOP"], evidence_group_id: "evgrp-I1-I10" },
      { element_code: "J", item_number: "J1", sub_element_title: "Quality Control", checklist_item: "Procedure / Test methods are identified / validated / verified before implemented", expected_evidence: ["SOP / Test Method", "Validation / verification report", "Request form / log book / record (hardcopy / softcopy)"], evidence_group_id: "evgrp-J1-J5" },
      { element_code: "J", item_number: "J2", sub_element_title: "Quality Control", checklist_item: "Sample traceability is maintained throughout workflow", expected_evidence: ["SOP / Test Method", "Validation / verification report", "Request form / log book / record (hardcopy / softcopy)"], evidence_group_id: "evgrp-J1-J5" },
      { element_code: "J", item_number: "J3", sub_element_title: "Quality Control", checklist_item: "Results / reports / data are verified / reviewed", expected_evidence: ["SOP / Test Method", "Validation / verification report", "Request form / log book / record (hardcopy / softcopy)"], evidence_group_id: "evgrp-J1-J5" },
      { element_code: "J", item_number: "J4", sub_element_title: "Quality Control", checklist_item: "Continual improvement are identified and implemented", expected_evidence: ["SOP / Test Method", "Validation / verification report", "Request form / log book / record (hardcopy / softcopy)"], evidence_group_id: "evgrp-J1-J5" },
      { element_code: "J", item_number: "J5", sub_element_title: "Quality Control", checklist_item: "All complaints / feedbacks (from client / users) are documented, investigated and appropriate action are taken", expected_evidence: ["SOP / Test Method", "Validation / verification report", "Request form / log book / record (hardcopy / softcopy)"], evidence_group_id: "evgrp-J1-J5" },
   ];

   const elementIdByCode: Record<string, string> = {};

   for (const el of elements) {
      const created = await prisma.starChecklistElement.upsert({
         where: { element_code: el.element_code },
         update: { element_name: el.element_name, weightage: el.weightage, total_original_list: el.total_original_list },
         create: el,
      });
      elementIdByCode[el.element_code] = created.element_id;
   }

   for (const it of items) {
      const element_id = elementIdByCode[it.element_code];
      await prisma.starChecklistItem.upsert({
         where: { item_number: it.item_number },
         update: {
            element_id,
            sub_element_title: it.sub_element_title,
            checklist_item: it.checklist_item,
            expected_evidence: it.expected_evidence,
            evidence_group_id: it.evidence_group_id,
         },
         create: {
            element_id,
            item_number: it.item_number,
            sub_element_title: it.sub_element_title,
            checklist_item: it.checklist_item,
            expected_evidence: it.expected_evidence,
            evidence_group_id: it.evidence_group_id,
         },
      });
   }

   console.log(`Seeded ${elements.length} elements and ${items.length} checklist items.`);

   // ======================================
   // Seed Approval Workflows & Stages
   // ======================================


   const workflowDefinitions = [
      {
         code: 'STUDENT_UG',
         applicantRoles: ['UG_STUDENT'],
         stages: [1, 2, 3],
      },
      {
         code: 'STUDENT_PG',
         applicantRoles: ['PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT'],
         stages: [1, 2, 3],
      },
      {
         code: 'STAFF',
         applicantRoles: ['STAFF'],
         stages: [1, 2, 3],
      },
   ];

   for (const def of workflowDefinitions) {
      // 1. Upsert ApprovalWorkflow
      const workflow = await prisma.approvalWorkflow.upsert({
         where: { workflow_code: def.code },
         update: {},
         create: { workflow_code: def.code },
      });

      // 2. Upsert Applicant Roles Mapping
      for (const roleName of def.applicantRoles) {
         const role = await prisma.role.findUnique({
            where: { role_name: roleName },
         });

         if (role) {
            await prisma.approvalWorkflowApplicantRole.upsert({
               where: {
                  workflow_id_applicant_role_id: {
                     workflow_id: workflow.workflow_id,
                     applicant_role_id: role.role_id,
                  },
               },
               update: {},
               create: {
                  workflow_id: workflow.workflow_id,
                  applicant_role_id: role.role_id,
               },
            });
         }
      }

      // 3. Upsert 3 Stages for each workflow
      for (const stageOrder of def.stages) {
         await prisma.approvalStage.upsert({
            where: {
               workflow_id_stage_order: {
                  workflow_id: workflow.workflow_id,
                  stage_order: stageOrder,
               },
            },
            update: {},
            create: {
               workflow_id: workflow.workflow_id,
               stage_order: stageOrder,
            },
         });
      }
   }

   console.log('Approval workflows, applicant roles, and stages seeded successfully');
}

main()
   .catch((e) => {
      console.error(e);
      process.exit(1);
   })
   .finally(async () => {
      await prisma.$disconnect();
   });
