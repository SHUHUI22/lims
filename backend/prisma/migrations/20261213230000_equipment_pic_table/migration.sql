-- Equipment PICs (persons in charge) become links to users instead of text.
-- Before: Equipment.pic_name / pic_email held comma lists of names and emails, so a renamed
-- user kept their old name on the equipment and access was checked with "email contains".

-- 1. One row per PIC of an equipment
CREATE TABLE "EquipmentPic" (
    "equipment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "EquipmentPic_pkey" PRIMARY KEY ("equipment_id","user_id")
);

CREATE INDEX "EquipmentPic_user_id_idx" ON "EquipmentPic"("user_id");

ALTER TABLE "EquipmentPic" ADD CONSTRAINT "EquipmentPic_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EquipmentPic" ADD CONSTRAINT "EquipmentPic_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. Carry the existing PICs over, matched by email (names can be out of date)
INSERT INTO "EquipmentPic" ("equipment_id", "user_id")
SELECT DISTINCT e."equipment_id", u."user_id"
FROM "Equipment" e
CROSS JOIN LATERAL unnest(string_to_array(e."pic_email", ',')) AS pic(email)
JOIN "User" u ON lower(u."email") = lower(trim(pic.email))
WHERE e."pic_email" IS NOT NULL
ON CONFLICT DO NOTHING;

-- 3. The old text columns are no longer used
ALTER TABLE "Equipment" DROP COLUMN "pic_name",
DROP COLUMN "pic_email";
