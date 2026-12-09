import api from './auth.api';

export type ApproverUser = {
   user_id: string;
   full_name: string;
   email: string;
   contact_number?: string | null;
   is_active?: boolean;
   role?: {
      role_id: number;
      role_name: string;
   };
};

export type StageApprover = {
   stage_approver_id: string;
   stage_id: string;
   faculty_name: string;
   department_name?: string | null;
   approver_position_code: string;
   approver_user: ApproverUser;
};

export type ApprovalStage = {
   stage_id: string;
   workflow_id: string;
   stage_order: number;
   approvers: StageApprover[];
};

export type ApprovalWorkflow = {
   workflow_id: string;
   workflow_code: string; // 'STUDENT_UG' | 'STUDENT_PG' | 'STAFF'
   applicant_roles: Array<{
      applicant_role_id: number;
      role_name: string;
   }>;
   stages: ApprovalStage[];
};

export type SetStageApproverPayload = {
   faculty_name: string;
   department_name?: string | null;
   approver_position_code: string;
   email: string;
   full_name: string;
   /** true when changing an existing entry (the server then allows the same person in that slot) */
   is_edit?: boolean;
};

export const getApprovalWorkflows = () => {
   return api.get<ApprovalWorkflow[]>('/approval-workflows');
};

export const getApprovalWorkflowById = (workflowId: string) => {
   return api.get<ApprovalWorkflow>(`/approval-workflows/${workflowId}`);
};

export const setStageApprover = (stageId: string, payload: SetStageApproverPayload) => {
   return api.put<StageApprover>(`/approval-workflows/stages/${stageId}/approver`, payload);
};

export const deleteStageApprover = (stageId: string, facultyName?: string, stageApproverId?: string) => {
   return api.delete(`/approval-workflows/stages/${stageId}/approver`, {
      params: { faculty_name: facultyName, stage_approver_id: stageApproverId },
   });
};
