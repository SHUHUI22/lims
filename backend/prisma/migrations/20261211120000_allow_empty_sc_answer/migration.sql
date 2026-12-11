-- An SC answer can be cleared while its verified Corrective Action Plan is kept:
-- the response row stays with an empty answer instead of being deleted.
ALTER TABLE "StarSafetyComplianceResponse" ALTER COLUMN "is_violate" DROP NOT NULL;
