-- Remove the obsolete auditor outcome from archived audit attempts.
ALTER TABLE "StarAuditHistory" DROP COLUMN "outcome";
DROP TYPE "AuditOutcome";
