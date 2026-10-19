import api from './auth.api';

export type StageReviewStatus = 'WAITING' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SKIPPED';
export type ApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface StageReview {
   review_id: string;
   stage_order: number;
   status: StageReviewStatus;
   remarks?: string | null;
   decided_at?: string | null;
   decidedAt?: string | null;
   assigned_approver?: {
      user_id: string;
      full_name: string;
      email: string;
   } | null;
   approver_name?: string | null;
}

export interface CreditApplication {
   id: string;
   credit_application_id: string;
   dateTime: string;
   submitted_at: string;
   finalized_at?: string | null;
   projectTitle: string;
   requestedAmount: number;
   approvedAmount?: number | null;
   ruleLimitAtSubmission?: number | null;
   rule_limit_at_submission?: number | null;
   justification: string;
   supervisorName?: string | null;
   supervisorEmail?: string | null;
   supervisor?: string | null;
   status: ApplicationStatus;
   user?: {
      user_id: string;
      full_name: string;
      email: string;
      contact_number?: string | null;
      role?: { role_name: string };
      internal_user?: {
         matric_or_staff_id?: string;
         position?: string | null;
         faculty?: { faculty_name: string };
         department?: { department_name: string };
      };
   };
   academic_period_id?: string;
   academic_period?: {
      period_id: string;
      period_name: string;
      period_type: string;
      start_date?: string;
      end_date?: string;
      status: string;
   };
   credit_rule?: {
      config_id: string;
      user_category: string;
      max_credit_limit: number | string;
      validity_type: string;
      max_application: number;
   } | null;
   stageReviews: StageReview[];
}

export interface CreateCreditApplicationPayload {
   project_title: string;
   requested_amount: number;
   justification: string;
   supervisor_name?: string;
   supervisor_email?: string;
}

export interface ReviewCreditApplicationPayload {
   decision: 'APPROVED' | 'REJECTED';
   approved_amount?: number;
   remarks?: string;
}

export interface PendingApprovalItem {
   review_id: string;
   stage_order: number;
   status: StageReviewStatus;
   application: CreditApplication;
}

export const createCreditApplication = (payload: CreateCreditApplicationPayload) => {
   return api.post<CreditApplication>('/credit-applications', payload);
};

export const getMyCreditApplications = () => {
   return api.get<CreditApplication[]>('/credit-applications/my-applications');
};

export const getPendingCreditApprovals = () => {
   return api.get<PendingApprovalItem[]>('/credit-applications/pending-approvals');
};

export const getMyCreditDecisions = () => {
   return api.get<CreditApplication[]>('/credit-applications/my-decisions');
};

export const getAllCreditApplications = () => {
   return api.get<CreditApplication[]>('/credit-applications/all');
};

export const reviewCreditApplication = (
   applicationId: string,
   payload: ReviewCreditApplicationPayload
) => {
   return api.post<CreditApplication>(`/credit-applications/${applicationId}/review`, payload);
};

export interface CreditTransactionItem {
   transaction_id: string;
   id: string;
   dateTime: string;
   type: 'TOP_UP' | 'DEDUCTION' | 'EXPIRED';
   amount: number;
   balance_before: number;
   balance_after: number;
   balance: number;
   description: string;
   details?: string;
   credit_application_id?: string | null;
   applicationId?: string | null;
   booking_id?: string | null;
   bookingId?: string | null;
   equipmentName?: string | null;
}

export const getMyCreditTransactions = () => {
   return api.get<CreditTransactionItem[]>('/credit-applications/my-transactions');
};

