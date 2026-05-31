-- CreateTable
CREATE TABLE "EquipmentUsageLog" (
    "log_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "booking_ref" TEXT NOT NULL,
    "user_name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "duration" TEXT NOT NULL,

    CONSTRAINT "EquipmentUsageLog_pkey" PRIMARY KEY ("log_id")
);

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "maintenance_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL,
    "performed_by" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("maintenance_id")
);

-- CreateTable
CREATE TABLE "CalibrationRecord" (
    "calibration_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "calibrated_by" TEXT NOT NULL,
    "certificate_no" TEXT NOT NULL,
    "next_calibration" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "file_url" TEXT,

    CONSTRAINT "CalibrationRecord_pkey" PRIMARY KEY ("calibration_id")
);

-- CreateTable
CREATE TABLE "BreakdownRecord" (
    "breakdown_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date_reported" TIMESTAMP(3) NOT NULL,
    "issue" TEXT NOT NULL,
    "action_taken" TEXT,
    "resolved_date" TIMESTAMP(3),
    "status" TEXT NOT NULL,

    CONSTRAINT "BreakdownRecord_pkey" PRIMARY KEY ("breakdown_id")
);

-- AddForeignKey
ALTER TABLE "EquipmentUsageLog" ADD CONSTRAINT "EquipmentUsageLog_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalibrationRecord" ADD CONSTRAINT "CalibrationRecord_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreakdownRecord" ADD CONSTRAINT "BreakdownRecord_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;
