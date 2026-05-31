-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'CALIBRATION', 'IN_BREAKDOWN');

-- CreateTable
CREATE TABLE "Laboratory" (
    "lab_id" SERIAL NOT NULL,
    "faculty_id" INTEGER NOT NULL,
    "lab_name" TEXT NOT NULL,
    "location" TEXT NOT NULL,

    CONSTRAINT "Laboratory_pkey" PRIMARY KEY ("lab_id")
);

-- CreateTable
CREATE TABLE "Equipment" (
    "equipment_id" SERIAL NOT NULL,
    "lab_id" INTEGER NOT NULL,
    "tag_number" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "equipment_name" TEXT NOT NULL,
    "status" "EquipmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "image_url" TEXT,
    "qr_url" TEXT,
    "description" TEXT,
    "rate_per_hour_internal" DECIMAL(10,2),
    "rate_per_hour_external" DECIMAL(10,2),
    "max_hours_per_booking" INTEGER,
    "pic_name" TEXT,
    "pic_email" TEXT,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("equipment_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Equipment_tag_number_key" ON "Equipment"("tag_number");

-- AddForeignKey
ALTER TABLE "Laboratory" ADD CONSTRAINT "Laboratory_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "Laboratory"("lab_id") ON DELETE RESTRICT ON UPDATE CASCADE;
