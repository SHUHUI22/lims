-- AlterTable
ALTER TABLE "Equipment" ADD COLUMN     "purchase_date" TIMESTAMP(3),
ADD COLUMN     "purchase_value" DECIMAL(10,2),
ADD COLUMN     "serial_number" TEXT;
