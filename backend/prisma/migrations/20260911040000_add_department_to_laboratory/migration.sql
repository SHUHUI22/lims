-- Step 1: Add column department_id as nullable first
ALTER TABLE "Laboratory" ADD COLUMN "department_id" TEXT;

-- Step 2: Backfill existing laboratories with 'Department of Research Development'
UPDATE "Laboratory"
SET "department_id" = (
    SELECT "department_id" 
    FROM "Department" 
    WHERE "department_name" = 'Department of Research Development' 
    LIMIT 1
)
WHERE "department_id" IS NULL;

-- Step 3: Enforce NOT NULL constraint on department_id
ALTER TABLE "Laboratory" ALTER COLUMN "department_id" SET NOT NULL;

-- Step 4: Add foreign key constraint
ALTER TABLE "Laboratory" ADD CONSTRAINT "Laboratory_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("department_id") ON DELETE RESTRICT ON UPDATE CASCADE;
