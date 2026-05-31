/*
  Warnings:

  - The primary key for the `Department` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `Equipment` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `Faculty` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - The primary key for the `Laboratory` table will be changed. If it partially fails, the table could be left without primary key constraint.

*/
-- DropForeignKey
ALTER TABLE "Department" DROP CONSTRAINT "Department_faculty_id_fkey";

-- DropForeignKey
ALTER TABLE "Equipment" DROP CONSTRAINT "Equipment_lab_id_fkey";

-- DropForeignKey
ALTER TABLE "InternalUser" DROP CONSTRAINT "InternalUser_department_id_fkey";

-- DropForeignKey
ALTER TABLE "InternalUser" DROP CONSTRAINT "InternalUser_faculty_id_fkey";

-- DropForeignKey
ALTER TABLE "Laboratory" DROP CONSTRAINT "Laboratory_faculty_id_fkey";

-- AlterTable
ALTER TABLE "Department" DROP CONSTRAINT "Department_pkey",
ALTER COLUMN "department_id" DROP DEFAULT,
ALTER COLUMN "department_id" SET DATA TYPE TEXT,
ALTER COLUMN "faculty_id" SET DATA TYPE TEXT,
ADD CONSTRAINT "Department_pkey" PRIMARY KEY ("department_id");
DROP SEQUENCE "Department_department_id_seq";

-- AlterTable
ALTER TABLE "Equipment" DROP CONSTRAINT "Equipment_pkey",
ALTER COLUMN "equipment_id" DROP DEFAULT,
ALTER COLUMN "equipment_id" SET DATA TYPE TEXT,
ALTER COLUMN "lab_id" SET DATA TYPE TEXT,
ADD CONSTRAINT "Equipment_pkey" PRIMARY KEY ("equipment_id");
DROP SEQUENCE "Equipment_equipment_id_seq";

-- AlterTable
ALTER TABLE "Faculty" DROP CONSTRAINT "Faculty_pkey",
ALTER COLUMN "faculty_id" DROP DEFAULT,
ALTER COLUMN "faculty_id" SET DATA TYPE TEXT,
ADD CONSTRAINT "Faculty_pkey" PRIMARY KEY ("faculty_id");
DROP SEQUENCE "Faculty_faculty_id_seq";

-- AlterTable
ALTER TABLE "InternalUser" ALTER COLUMN "department_id" SET DATA TYPE TEXT,
ALTER COLUMN "faculty_id" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "Laboratory" DROP CONSTRAINT "Laboratory_pkey",
ALTER COLUMN "lab_id" DROP DEFAULT,
ALTER COLUMN "lab_id" SET DATA TYPE TEXT,
ALTER COLUMN "faculty_id" SET DATA TYPE TEXT,
ADD CONSTRAINT "Laboratory_pkey" PRIMARY KEY ("lab_id");
DROP SEQUENCE "Laboratory_lab_id_seq";

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalUser" ADD CONSTRAINT "InternalUser_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("department_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalUser" ADD CONSTRAINT "InternalUser_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Laboratory" ADD CONSTRAINT "Laboratory_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "Laboratory"("lab_id") ON DELETE RESTRICT ON UPDATE CASCADE;
