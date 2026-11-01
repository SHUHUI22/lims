-- Preserve whether an archived verification attempt was submitted or only drafted.
ALTER TABLE "StarAuditHistory"
ADD COLUMN "verification_submitted" BOOLEAN NOT NULL DEFAULT false;

-- Existing snapshots archived after verification submission had already moved
-- the cycle to Committee Decision.
UPDATE "StarAuditHistory"
SET "verification_submitted" = true
WHERE "reaudit_stage" = 'COMMITTEE_ENDORSEMENT';
