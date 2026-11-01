-- Preserve whether an archived self-audit attempt was submitted or only drafted.
ALTER TABLE "StarAuditHistory"
ADD COLUMN "self_audit_submitted" BOOLEAN NOT NULL DEFAULT false;

-- Existing snapshots archived after reaching verification had a submitted self-audit.
UPDATE "StarAuditHistory"
SET "self_audit_submitted" = true
WHERE "reaudit_stage" IN ('VERIFICATION_AUDIT', 'COMMITTEE_ENDORSEMENT');
