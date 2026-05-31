-- CreateTable
CREATE TABLE "LabAdmin" (
    "lab_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "LabAdmin_pkey" PRIMARY KEY ("lab_id","user_id")
);

-- AddForeignKey
ALTER TABLE "LabAdmin" ADD CONSTRAINT "LabAdmin_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "Laboratory"("lab_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabAdmin" ADD CONSTRAINT "LabAdmin_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "InternalUser"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
