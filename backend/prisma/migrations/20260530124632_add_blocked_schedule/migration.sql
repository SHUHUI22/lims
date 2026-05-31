-- CreateTable
CREATE TABLE "BlockedSchedule" (
    "block_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,

    CONSTRAINT "BlockedSchedule_pkey" PRIMARY KEY ("block_id")
);

-- AddForeignKey
ALTER TABLE "BlockedSchedule" ADD CONSTRAINT "BlockedSchedule_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;
