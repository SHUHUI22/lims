-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'CALIBRATION', 'IN_BREAKDOWN');

-- CreateEnum
CREATE TYPE "ChargingType" AS ENUM ('TIME', 'SAMPLE');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'NO_SHOW', 'COMPLETED');

-- CreateEnum
CREATE TYPE "BookingMethod" AS ENUM ('CREDIT', 'PAYMENT_PROOF');

-- CreateEnum
CREATE TYPE "CreditApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "StageReviewStatus" AS ENUM ('WAITING', 'PENDING', 'APPROVED', 'REJECTED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "CreditTransactionType" AS ENUM ('TOP_UP', 'DEDUCTION', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CreditValidityType" AS ENUM ('SEMESTER', 'ACADEMIC_YEAR', 'STUDY_PERIOD');

-- CreateEnum
CREATE TYPE "AcademicPeriodType" AS ENUM ('SEMESTER', 'ACADEMIC_YEAR');

-- CreateEnum
CREATE TYPE "AcademicPeriodStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'PASSED');

-- CreateEnum
CREATE TYPE "ResultClassification" AS ENUM ('NON_ISO', 'ISO', 'INDUSTRIAL');

-- CreateEnum
CREATE TYPE "AuditStage" AS ENUM ('SAFETY_COMPLIANCE', 'SELF_AUDIT', 'VERIFICATION_AUDIT', 'COMMITTEE_DECISION');

-- CreateEnum
CREATE TYPE "StarRtpStatus" AS ENUM ('OPEN', 'COMPLETED', 'VERIFIED');

-- CreateEnum
CREATE TYPE "StarAuditStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED');

-- CreateEnum
CREATE TYPE "CommitteeDecisionOutcome" AS ENUM ('AWARD_AS_PROPOSED', 'CHANGE_STAR_RATING');

-- CreateTable
CREATE TABLE "Role" (
    "role_id" SERIAL NOT NULL,
    "role_name" TEXT NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "User" (
    "user_id" TEXT NOT NULL,
    "role_id" INTEGER NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "contact_number" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "Faculty" (
    "faculty_id" TEXT NOT NULL,
    "faculty_name" TEXT NOT NULL,

    CONSTRAINT "Faculty_pkey" PRIMARY KEY ("faculty_id")
);

-- CreateTable
CREATE TABLE "Department" (
    "department_id" TEXT NOT NULL,
    "department_name" TEXT NOT NULL,
    "faculty_id" TEXT,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("department_id")
);

-- CreateTable
CREATE TABLE "InternalUser" (
    "user_id" TEXT NOT NULL,
    "department_id" TEXT,
    "faculty_id" TEXT,
    "matric_or_staff_id" TEXT NOT NULL,
    "position" TEXT,

    CONSTRAINT "InternalUser_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "ExternalUser" (
    "user_id" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,

    CONSTRAINT "ExternalUser_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "Laboratory" (
    "lab_id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "lab_name" TEXT NOT NULL,
    "location" TEXT NOT NULL,

    CONSTRAINT "Laboratory_pkey" PRIMARY KEY ("lab_id")
);

-- CreateTable
CREATE TABLE "Equipment" (
    "equipment_id" TEXT NOT NULL,
    "lab_id" TEXT NOT NULL,
    "tag_number" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "equipment_name" TEXT NOT NULL,
    "status" "EquipmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "purchase_date" TIMESTAMP(3),
    "purchase_value" DECIMAL(10,2),
    "serial_number" TEXT,
    "image_url" TEXT,
    "qr_url" TEXT,
    "qr_token" TEXT,
    "description" TEXT,
    "rate_per_hour_internal" DECIMAL(10,2),
    "rate_per_hour_external" DECIMAL(10,2),
    "max_hours_per_booking" INTEGER,
    "charging_type" "ChargingType" NOT NULL DEFAULT 'TIME',
    "max_samples_per_day" INTEGER,
    "avg_duration_per_sample" DECIMAL(10,2),
    "rate_per_sample_internal" DECIMAL(10,2),
    "rate_per_sample_external" DECIMAL(10,2),

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("equipment_id")
);

-- CreateTable
CREATE TABLE "EquipmentPic" (
    "equipment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "EquipmentPic_pkey" PRIMARY KEY ("equipment_id","user_id")
);

-- CreateTable
CREATE TABLE "EquipmentUsageLog" (
    "log_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "booking_ref" TEXT NOT NULL,
    "user_name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "duration" TEXT NOT NULL,
    "actual_check_in_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EquipmentUsageLog_pkey" PRIMARY KEY ("log_id")
);

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "maintenance_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL,
    "performed_by" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("maintenance_id")
);

-- CreateTable
CREATE TABLE "CalibrationRecord" (
    "calibration_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "calibrated_by" TEXT NOT NULL,
    "certificate_no" TEXT NOT NULL,
    "next_calibration" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "file_url" TEXT,

    CONSTRAINT "CalibrationRecord_pkey" PRIMARY KEY ("calibration_id")
);

-- CreateTable
CREATE TABLE "BreakdownRecord" (
    "breakdown_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date_reported" TIMESTAMP(3) NOT NULL,
    "issue" TEXT NOT NULL,
    "action_taken" TEXT,
    "resolved_date" TIMESTAMP(3),
    "status" TEXT NOT NULL,

    CONSTRAINT "BreakdownRecord_pkey" PRIMARY KEY ("breakdown_id")
);

-- CreateTable
CREATE TABLE "BlockedSchedule" (
    "block_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,

    CONSTRAINT "BlockedSchedule_pkey" PRIMARY KEY ("block_id")
);

-- CreateTable
CREATE TABLE "LabAdmin" (
    "lab_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "LabAdmin_pkey" PRIMARY KEY ("lab_id","user_id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "booking_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "cost" DECIMAL(10,2) NOT NULL,
    "booking_method" "BookingMethod" NOT NULL,
    "payment_proof_url" TEXT,
    "supporting_document_url" TEXT,
    "project_title" TEXT NOT NULL,
    "supervisor" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "submitted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMPTZ,
    "rejected_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "expired_at" TIMESTAMPTZ,
    "remark" TEXT,
    "num_samples" INTEGER,
    "processing_slot_id" TEXT,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("booking_id")
);

-- CreateTable
CREATE TABLE "EquipmentProcessingSlot" (
    "slot_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "max_sample_capacity" INTEGER NOT NULL,

    CONSTRAINT "EquipmentProcessingSlot_pkey" PRIMARY KEY ("slot_id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "notification_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "message_code" TEXT,
    "message_params" JSONB,
    "type" TEXT NOT NULL DEFAULT 'BOOKING',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("notification_id")
);

-- CreateTable
CREATE TABLE "CreditRule" (
    "config_id" TEXT NOT NULL,
    "user_category" TEXT NOT NULL,
    "max_credit_limit" DECIMAL(10,2) NOT NULL,
    "validity_type" "CreditValidityType" NOT NULL,
    "max_application" INTEGER NOT NULL,
    "max_lifetime_grants" INTEGER,

    CONSTRAINT "CreditRule_pkey" PRIMARY KEY ("config_id")
);

-- CreateTable
CREATE TABLE "AcademicPeriod" (
    "period_id" TEXT NOT NULL,
    "period_name" TEXT NOT NULL,
    "period_type" "AcademicPeriodType" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "AcademicPeriodStatus" NOT NULL,

    CONSTRAINT "AcademicPeriod_pkey" PRIMARY KEY ("period_id")
);

-- CreateTable
CREATE TABLE "CreditBalance" (
    "credit_balance_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "balance" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_approved" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "total_used" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "valid_from" DATE,
    "valid_until" DATE,
    "last_updated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditBalance_pkey" PRIMARY KEY ("credit_balance_id")
);

-- CreateTable
CREATE TABLE "CreditApplication" (
    "credit_application_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "credit_rule_id" TEXT,
    "academic_period_id" TEXT,
    "project_title" TEXT NOT NULL,
    "requested_amount" DECIMAL(10,2) NOT NULL,
    "approved_amount" DECIMAL(10,2),
    "rule_limit_at_submission" DECIMAL(10,2),
    "justification" TEXT NOT NULL,
    "supervisor_name" TEXT,
    "supervisor_email" TEXT,
    "status" "CreditApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalized_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreditApplication_pkey" PRIMARY KEY ("credit_application_id")
);

-- CreateTable
CREATE TABLE "CreditApplicationStageReview" (
    "review_id" TEXT NOT NULL,
    "credit_application_id" TEXT NOT NULL,
    "stage_id" TEXT,
    "stage_order" INTEGER NOT NULL,
    "assigned_approver_id" TEXT,
    "status" "StageReviewStatus" NOT NULL DEFAULT 'WAITING',
    "remarks" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreditApplicationStageReview_pkey" PRIMARY KEY ("review_id")
);

-- CreateTable
CREATE TABLE "CreditTransaction" (
    "transaction_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "transaction_type" "CreditTransactionType" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "balance_before" DECIMAL(10,2) NOT NULL,
    "balance_after" DECIMAL(10,2) NOT NULL,
    "credit_application_id" TEXT,
    "booking_id" TEXT,
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditTransaction_pkey" PRIMARY KEY ("transaction_id")
);

-- CreateTable
CREATE TABLE "Result" (
    "result_id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "classification" "ResultClassification" NOT NULL,
    "file_url" TEXT,
    "remark" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Result_pkey" PRIMARY KEY ("result_id")
);

-- CreateTable
CREATE TABLE "SurveyQuestion" (
    "question_id" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "display_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurveyQuestion_pkey" PRIMARY KEY ("question_id")
);

-- CreateTable
CREATE TABLE "SurveyResponse" (
    "survey_id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "comment" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurveyResponse_pkey" PRIMARY KEY ("survey_id")
);

-- CreateTable
CREATE TABLE "SurveyAnswer" (
    "answer_id" TEXT NOT NULL,
    "survey_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "question_text_snapshot" TEXT,

    CONSTRAINT "SurveyAnswer_pkey" PRIMARY KEY ("answer_id")
);

-- CreateTable
CREATE TABLE "ApprovalWorkflow" (
    "workflow_id" TEXT NOT NULL,
    "workflow_code" TEXT NOT NULL,

    CONSTRAINT "ApprovalWorkflow_pkey" PRIMARY KEY ("workflow_id")
);

-- CreateTable
CREATE TABLE "ApprovalWorkflowApplicantRole" (
    "workflow_id" TEXT NOT NULL,
    "applicant_role_id" INTEGER NOT NULL,

    CONSTRAINT "ApprovalWorkflowApplicantRole_pkey" PRIMARY KEY ("workflow_id","applicant_role_id")
);

-- CreateTable
CREATE TABLE "ApprovalStage" (
    "stage_id" TEXT NOT NULL,
    "workflow_id" TEXT NOT NULL,
    "stage_order" INTEGER NOT NULL,

    CONSTRAINT "ApprovalStage_pkey" PRIMARY KEY ("stage_id")
);

-- CreateTable
CREATE TABLE "ApprovalStageApprover" (
    "stage_approver_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "faculty_name" TEXT NOT NULL,
    "department_name" TEXT,
    "approver_position_code" TEXT NOT NULL,
    "approver_user_id" TEXT NOT NULL,

    CONSTRAINT "ApprovalStageApprover_pkey" PRIMARY KEY ("stage_approver_id")
);

-- CreateTable
CREATE TABLE "LabAuditCycle" (
    "audit_cycle_id" TEXT NOT NULL,
    "lab_id" TEXT NOT NULL,
    "cycle_year" INTEGER NOT NULL,
    "current_stage" "AuditStage" NOT NULL DEFAULT 'SAFETY_COMPLIANCE',
    "current_attempt" INTEGER NOT NULL DEFAULT 1,
    "is_sc_pass" BOOLEAN NOT NULL DEFAULT false,
    "sc_submitted_at" TIMESTAMP(3),
    "sc_passed_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "reaudit_reason" TEXT,
    "reaudit_requested_by" TEXT,
    "reaudit_requested_at" TIMESTAMP(3),
    "reaudit_stage" "AuditStage",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabAuditCycle_pkey" PRIMARY KEY ("audit_cycle_id")
);

-- CreateTable
CREATE TABLE "StarSafetyComplianceItem" (
    "sc_id" TEXT NOT NULL,
    "sc_code" TEXT NOT NULL,
    "sc_item" TEXT NOT NULL,
    "sc_item_en" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarSafetyComplianceItem_pkey" PRIMARY KEY ("sc_id")
);

-- CreateTable
CREATE TABLE "StarSafetyComplianceResponse" (
    "sc_response_id" TEXT NOT NULL,
    "audit_cycle_id" TEXT NOT NULL,
    "sc_item_id" TEXT NOT NULL,
    "is_violate" BOOLEAN DEFAULT false,
    "evidence_url" TEXT,
    "remark" TEXT,
    "submitted_by" TEXT,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarSafetyComplianceResponse_pkey" PRIMARY KEY ("sc_response_id")
);

-- CreateTable
CREATE TABLE "StarChecklistElement" (
    "element_id" TEXT NOT NULL,
    "element_code" TEXT NOT NULL,
    "element_name" TEXT NOT NULL,
    "weightage" DECIMAL(4,2) NOT NULL,
    "total_original_list" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarChecklistElement_pkey" PRIMARY KEY ("element_id")
);

-- CreateTable
CREATE TABLE "StarChecklistItem" (
    "checklist_item_id" TEXT NOT NULL,
    "element_id" TEXT NOT NULL,
    "item_number" TEXT NOT NULL,
    "sub_element_title" TEXT NOT NULL,
    "checklist_item" TEXT NOT NULL,
    "expected_evidence" JSONB,
    "evidence_group_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarChecklistItem_pkey" PRIMARY KEY ("checklist_item_id")
);

-- CreateTable
CREATE TABLE "StarAudit" (
    "audit_id" TEXT NOT NULL,
    "audit_cycle_id" TEXT NOT NULL,
    "stage" "AuditStage" NOT NULL DEFAULT 'SELF_AUDIT',
    "assigned_auditor_id" TEXT,
    "assigned_auditor_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3),
    "status" "StarAuditStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarAudit_pkey" PRIMARY KEY ("audit_id")
);

-- CreateTable
CREATE TABLE "StarAuditResponse" (
    "audit_response_id" TEXT NOT NULL,
    "audit_id" TEXT NOT NULL,
    "checklist_item_id" TEXT NOT NULL,
    "audit_response" TEXT,
    "audit_evidence_url" JSONB,
    "remark" TEXT,
    "answered_by" TEXT,
    "answered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarAuditResponse_pkey" PRIMARY KEY ("audit_response_id")
);

-- CreateTable
CREATE TABLE "StarElementScore" (
    "element_score_id" TEXT NOT NULL,
    "audit_id" TEXT NOT NULL,
    "element_id" TEXT NOT NULL,
    "num_of_na" INTEGER NOT NULL DEFAULT 0,
    "total_list_after_deduct_na" INTEGER NOT NULL DEFAULT 0,
    "num_yes_only" INTEGER NOT NULL DEFAULT 0,
    "percentage_yes" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "rating" INTEGER NOT NULL DEFAULT 0,
    "contribution_rating" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarElementScore_pkey" PRIMARY KEY ("element_score_id")
);

-- CreateTable
CREATE TABLE "StarRtp" (
    "rtp_id" TEXT NOT NULL,
    "audit_cycle_id" TEXT NOT NULL,
    "sc_response_id" TEXT,
    "audit_response_id" TEXT,
    "issue_description" TEXT,
    "corrective_action" TEXT,
    "responsible_user_id" TEXT,
    "target_date" TIMESTAMP(3),
    "completion_date" TIMESTAMP(3),
    "fix_evidence_url" TEXT,
    "completion_remark" TEXT,
    "status" "StarRtpStatus" NOT NULL DEFAULT 'OPEN',
    "revision_remark" TEXT,
    "revision_requested_at" TIMESTAMP(3),
    "revision_requested_by" TEXT,
    "verified_by" TEXT,
    "verified_at" TIMESTAMP(3),
    "verification_remark" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StarRtp_pkey" PRIMARY KEY ("rtp_id")
);

-- CreateTable
CREATE TABLE "StarAuditHistory" (
    "history_id" TEXT NOT NULL,
    "audit_cycle_id" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "reaudit_reason" TEXT,
    "reaudit_stage" "AuditStage",
    "reaudit_requested_at" TIMESTAMP(3),
    "self_audit_submitted" BOOLEAN NOT NULL DEFAULT false,
    "verification_submitted" BOOLEAN NOT NULL DEFAULT false,
    "star_rating" DECIMAL(4,2),
    "sc_snapshot" JSONB NOT NULL,
    "self_audit_snapshot" JSONB NOT NULL,
    "verification_snapshot" JSONB,
    "scores_snapshot" JSONB,
    "rtps_snapshot" JSONB,
    "submitted_by" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StarAuditHistory_pkey" PRIMARY KEY ("history_id")
);

-- CreateTable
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

    CONSTRAINT "StarCommitteeDecision_pkey" PRIMARY KEY ("decision_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_role_name_key" ON "Role"("role_name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Faculty_faculty_name_key" ON "Faculty"("faculty_name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_department_name_key" ON "Department"("department_name");

-- CreateIndex
CREATE UNIQUE INDEX "InternalUser_matric_or_staff_id_key" ON "InternalUser"("matric_or_staff_id");

-- CreateIndex
CREATE INDEX "EquipmentPic_user_id_idx" ON "EquipmentPic"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "CreditRule_user_category_key" ON "CreditRule"("user_category");

-- CreateIndex
CREATE UNIQUE INDEX "CreditBalance_user_id_key" ON "CreditBalance"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "CreditApplicationStageReview_credit_application_id_stage_or_key" ON "CreditApplicationStageReview"("credit_application_id", "stage_order");

-- CreateIndex
CREATE UNIQUE INDEX "Result_booking_id_key" ON "Result"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "SurveyResponse_booking_id_key" ON "SurveyResponse"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalWorkflow_workflow_code_key" ON "ApprovalWorkflow"("workflow_code");

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalStage_workflow_id_stage_order_key" ON "ApprovalStage"("workflow_id", "stage_order");

-- CreateIndex
CREATE UNIQUE INDEX "LabAuditCycle_lab_id_cycle_year_key" ON "LabAuditCycle"("lab_id", "cycle_year");

-- CreateIndex
CREATE UNIQUE INDEX "StarSafetyComplianceItem_sc_code_key" ON "StarSafetyComplianceItem"("sc_code");

-- CreateIndex
CREATE UNIQUE INDEX "StarSafetyComplianceResponse_audit_cycle_id_sc_item_id_key" ON "StarSafetyComplianceResponse"("audit_cycle_id", "sc_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "StarChecklistElement_element_code_key" ON "StarChecklistElement"("element_code");

-- CreateIndex
CREATE UNIQUE INDEX "StarChecklistItem_item_number_key" ON "StarChecklistItem"("item_number");

-- CreateIndex
CREATE UNIQUE INDEX "StarAudit_audit_cycle_id_stage_key" ON "StarAudit"("audit_cycle_id", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "StarAuditResponse_audit_id_checklist_item_id_key" ON "StarAuditResponse"("audit_id", "checklist_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "StarElementScore_audit_id_element_id_key" ON "StarElementScore"("audit_id", "element_id");

-- CreateIndex
CREATE UNIQUE INDEX "StarRtp_sc_response_id_key" ON "StarRtp"("sc_response_id");

-- CreateIndex
CREATE UNIQUE INDEX "StarRtp_audit_response_id_key" ON "StarRtp"("audit_response_id");

-- CreateIndex
CREATE INDEX "StarAuditHistory_audit_cycle_id_attempt_idx" ON "StarAuditHistory"("audit_cycle_id", "attempt");

-- CreateIndex
CREATE UNIQUE INDEX "StarAuditHistory_audit_cycle_id_attempt_key" ON "StarAuditHistory"("audit_cycle_id", "attempt");

-- CreateIndex
CREATE INDEX "StarCommitteeDecision_valid_until_idx" ON "StarCommitteeDecision"("valid_until");

-- CreateIndex
CREATE UNIQUE INDEX "StarCommitteeDecision_audit_cycle_id_key" ON "StarCommitteeDecision"("audit_cycle_id");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalUser" ADD CONSTRAINT "InternalUser_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("department_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalUser" ADD CONSTRAINT "InternalUser_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InternalUser" ADD CONSTRAINT "InternalUser_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalUser" ADD CONSTRAINT "ExternalUser_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Laboratory" ADD CONSTRAINT "Laboratory_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "Faculty"("faculty_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Laboratory" ADD CONSTRAINT "Laboratory_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("department_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "Laboratory"("lab_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentPic" ADD CONSTRAINT "EquipmentPic_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentPic" ADD CONSTRAINT "EquipmentPic_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentUsageLog" ADD CONSTRAINT "EquipmentUsageLog_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalibrationRecord" ADD CONSTRAINT "CalibrationRecord_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreakdownRecord" ADD CONSTRAINT "BreakdownRecord_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlockedSchedule" ADD CONSTRAINT "BlockedSchedule_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabAdmin" ADD CONSTRAINT "LabAdmin_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "Laboratory"("lab_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabAdmin" ADD CONSTRAINT "LabAdmin_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "InternalUser"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_processing_slot_id_fkey" FOREIGN KEY ("processing_slot_id") REFERENCES "EquipmentProcessingSlot"("slot_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentProcessingSlot" ADD CONSTRAINT "EquipmentProcessingSlot_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "Equipment"("equipment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditBalance" ADD CONSTRAINT "CreditBalance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplication" ADD CONSTRAINT "CreditApplication_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplication" ADD CONSTRAINT "CreditApplication_credit_rule_id_fkey" FOREIGN KEY ("credit_rule_id") REFERENCES "CreditRule"("config_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplication" ADD CONSTRAINT "CreditApplication_academic_period_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "AcademicPeriod"("period_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplicationStageReview" ADD CONSTRAINT "CreditApplicationStageReview_credit_application_id_fkey" FOREIGN KEY ("credit_application_id") REFERENCES "CreditApplication"("credit_application_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplicationStageReview" ADD CONSTRAINT "CreditApplicationStageReview_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "ApprovalStage"("stage_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditApplicationStageReview" ADD CONSTRAINT "CreditApplicationStageReview_assigned_approver_id_fkey" FOREIGN KEY ("assigned_approver_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_credit_application_id_fkey" FOREIGN KEY ("credit_application_id") REFERENCES "CreditApplication"("credit_application_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "Booking"("booking_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Result" ADD CONSTRAINT "Result_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "Booking"("booking_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Result" ADD CONSTRAINT "Result_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "Booking"("booking_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyAnswer" ADD CONSTRAINT "SurveyAnswer_survey_id_fkey" FOREIGN KEY ("survey_id") REFERENCES "SurveyResponse"("survey_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyAnswer" ADD CONSTRAINT "SurveyAnswer_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "SurveyQuestion"("question_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalWorkflowApplicantRole" ADD CONSTRAINT "ApprovalWorkflowApplicantRole_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "ApprovalWorkflow"("workflow_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalWorkflowApplicantRole" ADD CONSTRAINT "ApprovalWorkflowApplicantRole_applicant_role_id_fkey" FOREIGN KEY ("applicant_role_id") REFERENCES "Role"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStage" ADD CONSTRAINT "ApprovalStage_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "ApprovalWorkflow"("workflow_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStageApprover" ADD CONSTRAINT "ApprovalStageApprover_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "ApprovalStage"("stage_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStageApprover" ADD CONSTRAINT "ApprovalStageApprover_approver_user_id_fkey" FOREIGN KEY ("approver_user_id") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabAuditCycle" ADD CONSTRAINT "LabAuditCycle_lab_id_fkey" FOREIGN KEY ("lab_id") REFERENCES "Laboratory"("lab_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabAuditCycle" ADD CONSTRAINT "LabAuditCycle_reaudit_requested_by_fkey" FOREIGN KEY ("reaudit_requested_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarSafetyComplianceResponse" ADD CONSTRAINT "StarSafetyComplianceResponse_audit_cycle_id_fkey" FOREIGN KEY ("audit_cycle_id") REFERENCES "LabAuditCycle"("audit_cycle_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarSafetyComplianceResponse" ADD CONSTRAINT "StarSafetyComplianceResponse_sc_item_id_fkey" FOREIGN KEY ("sc_item_id") REFERENCES "StarSafetyComplianceItem"("sc_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarSafetyComplianceResponse" ADD CONSTRAINT "StarSafetyComplianceResponse_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarChecklistItem" ADD CONSTRAINT "StarChecklistItem_element_id_fkey" FOREIGN KEY ("element_id") REFERENCES "StarChecklistElement"("element_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAudit" ADD CONSTRAINT "StarAudit_audit_cycle_id_fkey" FOREIGN KEY ("audit_cycle_id") REFERENCES "LabAuditCycle"("audit_cycle_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAudit" ADD CONSTRAINT "StarAudit_assigned_auditor_id_fkey" FOREIGN KEY ("assigned_auditor_id") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAuditResponse" ADD CONSTRAINT "StarAuditResponse_audit_id_fkey" FOREIGN KEY ("audit_id") REFERENCES "StarAudit"("audit_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAuditResponse" ADD CONSTRAINT "StarAuditResponse_checklist_item_id_fkey" FOREIGN KEY ("checklist_item_id") REFERENCES "StarChecklistItem"("checklist_item_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAuditResponse" ADD CONSTRAINT "StarAuditResponse_answered_by_fkey" FOREIGN KEY ("answered_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarElementScore" ADD CONSTRAINT "StarElementScore_audit_id_fkey" FOREIGN KEY ("audit_id") REFERENCES "StarAudit"("audit_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarElementScore" ADD CONSTRAINT "StarElementScore_element_id_fkey" FOREIGN KEY ("element_id") REFERENCES "StarChecklistElement"("element_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarRtp" ADD CONSTRAINT "StarRtp_audit_cycle_id_fkey" FOREIGN KEY ("audit_cycle_id") REFERENCES "LabAuditCycle"("audit_cycle_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarRtp" ADD CONSTRAINT "StarRtp_sc_response_id_fkey" FOREIGN KEY ("sc_response_id") REFERENCES "StarSafetyComplianceResponse"("sc_response_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarRtp" ADD CONSTRAINT "StarRtp_audit_response_id_fkey" FOREIGN KEY ("audit_response_id") REFERENCES "StarAuditResponse"("audit_response_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarRtp" ADD CONSTRAINT "StarRtp_responsible_user_id_fkey" FOREIGN KEY ("responsible_user_id") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarRtp" ADD CONSTRAINT "StarRtp_revision_requested_by_fkey" FOREIGN KEY ("revision_requested_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarRtp" ADD CONSTRAINT "StarRtp_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAuditHistory" ADD CONSTRAINT "StarAuditHistory_audit_cycle_id_fkey" FOREIGN KEY ("audit_cycle_id") REFERENCES "LabAuditCycle"("audit_cycle_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarAuditHistory" ADD CONSTRAINT "StarAuditHistory_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "User"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarCommitteeDecision" ADD CONSTRAINT "StarCommitteeDecision_audit_cycle_id_fkey" FOREIGN KEY ("audit_cycle_id") REFERENCES "LabAuditCycle"("audit_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarCommitteeDecision" ADD CONSTRAINT "StarCommitteeDecision_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

