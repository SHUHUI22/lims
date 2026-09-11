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
    "ptj_code" TEXT NOT NULL,
    "approver_position_code" TEXT NOT NULL,
    "approver_user_id" TEXT NOT NULL,

    CONSTRAINT "ApprovalStageApprover_pkey" PRIMARY KEY ("stage_approver_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalWorkflow_workflow_code_key" ON "ApprovalWorkflow"("workflow_code");

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalStage_workflow_id_stage_order_key" ON "ApprovalStage"("workflow_id", "stage_order");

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
