CREATE TYPE "CommitteeDecisionOutcome" AS ENUM ('AWARD_AS_PROPOSED', 'CHANGE_STAR_RATING');

CREATE TABLE "StarCommitteeDecision" (
    "decision_id" TEXT NOT NULL,
    "audit_cycle_id" TEXT NOT NULL,
    "decision" "CommitteeDecisionOutcome" NOT NULL,
    "proposed_star" DECIMAL(4,2) NOT NULL,
    "awarded_star" DECIMAL(4,2) NOT NULL,
    "meeting_date" DATE NOT NULL,
    "meeting_minutes" TEXT,
    "remarks" TEXT,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE NOT NULL,
    "recorded_by" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StarCommitteeDecision_pkey" PRIMARY KEY ("decision_id"),
    CONSTRAINT "StarCommitteeDecision_audit_cycle_id_key" UNIQUE ("audit_cycle_id"),
    CONSTRAINT "StarCommitteeDecision_audit_cycle_id_fkey" FOREIGN KEY ("audit_cycle_id") REFERENCES "LabAuditCycle" ("audit_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "StarCommitteeDecision_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "User" ("user_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "StarCommitteeDecision_valid_until_idx" ON "StarCommitteeDecision"("valid_until");
