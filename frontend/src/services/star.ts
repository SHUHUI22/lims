import api, { resolveAssetUrl } from './auth.api';

export { resolveAssetUrl };

export interface ParsedEvidenceFile {
   url: string;
   name: string;
}

export function parseEvidenceFile(raw: any): ParsedEvidenceFile | null {
   if (!raw) return null;
   if (typeof raw === 'object') {
      const url = raw.file_url || raw.url;
      if (!url) return null;
      const name = raw.original_name || raw.name || url.split('/').pop() || 'Evidence';
      return { url, name };
   }
   if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
         try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object') {
               const url = parsed.file_url || parsed.url;
               if (url) {
                  const name = parsed.original_name || parsed.name || url.split('/').pop() || 'Evidence';
                  return { url, name };
               }
            }
         } catch {
            // ignore JSON parse error, treat as raw url string
         }
      }
      return { url: trimmed, name: trimmed.split('/').pop() || 'Evidence' };
   }
   return null;
}

export type StarRtpStatus = 'OPEN' | 'COMPLETED' | 'VERIFIED';
export type AuditStage = 'SAFETY_COMPLIANCE' | 'SELF_AUDIT' | 'VERIFICATION_AUDIT' | 'COMMITTEE_DECISION';

export interface StarAvailableCycle {
   cycle_year: number;
   completed_at?: string | null;
   current_stage?: AuditStage | string;
   committee_decision?: {
      awarded_star?: number | string | null;
      decision?: string | null;
      valid_from?: string | null;
      valid_until?: string | null;
   } | null;
}

export interface LabInfo {
   lab_id: string;
   lab_name: string;
   location: string;
   faculty: string;
   department: string;
   faculty_name?: string;
   department_name?: string;
   cycle_year: number;
   current_stage: AuditStage;
   is_sc_pass: boolean;
   completed_at?: string | null;
   committee_decision?: StarCommitteeDecision | null;
   sc_submitted_at?: string | null;
   sc_passed_at?: string | null;
   is_sc_submitted?: boolean;
   audit_cycle_id?: string | null;
   is_self_audit_submitted?: boolean;
   is_verification_submitted?: boolean;
   assigned_auditor_id?: string | null;
   current_attempt?: number;
   reaudit_reason?: string | null;
   reaudit_requested_at?: string | null;
   reaudit_stage?: AuditStage | null;
   reaudit_requested_by?: string | null;
   reaudit_requester_name?: string | null;
   available_cycles?: StarAvailableCycle[];
}

export interface UserSummary {
   user_id: string;
   full_name: string;
   email: string;
}

export interface StarRtp {
   rtp_id: string;
   audit_cycle_id: string;
   source?: 'SAFETY_COMPLIANCE' | 'SELF_AUDIT';
   is_flagged_by_rfac?: boolean;
   sc_response_id?: string | null;
   audit_response_id?: string | null;
   statement_code?: string;
   statement_text?: string;
   statement_text_en?: string | null;
   violation_remark?: string | null;
   issue_description?: string | null;
   corrective_action?: string | null;
   responsible_user_id?: string | null;
   responsible_user_name?: string;
   responsible_user?: UserSummary | null;
   target_date?: string | null;
   completion_date?: string | null;
   fix_evidence_url?: string | null;
   completion_remark?: string | null;
   status: StarRtpStatus;
   revision_remark?: string | null;
   revision_requested_at?: string | null;
   revision_requested_by?: string | null;
   revision_requester_name?: string;
   revision_requester?: UserSummary | null;
   verified_by?: string | null;
   verified_by_name?: string;
   verified_by_email?: string;
   verifier?: UserSummary | null;
   verified_at?: string | null;
   verification_remark?: string | null;
   created_at?: string;
   updated_at?: string;
   sc_response?: {
      sc_response_id: string;
      remark?: string | null;
      sc_item?: {
         sc_id: string;
         sc_code: string;
         sc_item: string;
         sc_item_en?: string | null;
      };
      submitter?: UserSummary | null;
   } | null;
}

export interface StarScResponse {
   sc_response_id: string;
   audit_cycle_id: string;
   sc_item_id: string;
   is_violate: boolean;
   evidence_url?: string | null;
   remark?: string | null;
   submitted_by?: string | null;
   submitted_at?: string | null;
   is_flagged_by_rfac?: boolean;
   rtp?: StarRtp | null;
}

export interface StarScItem {
   sc_id: string;
   sc_code: string;
   sc_item: string;
   sc_item_en?: string | null;
   response?: StarScResponse | null;
}

export interface SafetyComplianceOverviewResponse {
   cycle: {
      audit_cycle_id: string;
      cycle_year: number;
      current_stage: AuditStage;
      current_attempt?: number;
      is_sc_pass: boolean;
      sc_submitted_at?: string | null;
      sc_passed_at?: string | null;
      is_sc_submitted?: boolean;
      reaudit_reason?: string | null;
      reaudit_requested_at?: string | null;
      reaudit_stage?: AuditStage | null;
      reaudit_requested_by?: string | null;
      reaudit_requester_name?: string | null;
      started_at?: string | null;
      completed_at?: string | null;
      committee_decision?: StarCommitteeDecision | null;
   };
   available_cycles?: Array<{
      cycle_year: number;
      completed_at?: string | null;
      current_stage: AuditStage;
      committee_decision?: {
         awarded_star: number | string;
         decision: string;
         valid_from?: string | null;
         valid_until?: string | null;
      } | null;
   }>;
   lab: {
      lab_id: string;
      lab_name: string;
      location: string;
      faculty_name: string;
      department_name: string;
   };
   stats: {
      total_items: number;
      violation_count: number;
      compliant_count: number;
      unanswered_count: number;
      is_sc_pass: boolean;
      is_sc_submitted?: boolean;
      rtp_summary: {
         total: number;
         open: number;
         completed: number;
         verified: number;
      };
   };
   items: StarScItem[];
   self_audit?: {
      audit_id: string;
      stage: string;
      status: string;
      submitted_at?: string | null;
      is_submitted: boolean;
   } | null;
   verification_audit?: VerificationAuditInfo | null;
}

export type CommitteeDecisionOutcome = 'AWARD_AS_PROPOSED' | 'CHANGE_STAR_RATING';

export interface StarCommitteeDecision {
   decision_id: string;
   audit_cycle_id: string;
   decision: CommitteeDecisionOutcome;
   proposed_star: number;
   awarded_star: number;
   meeting_date: string;
   meeting_minutes?: string | null;
   remarks?: string | null;
   valid_from: string;
   valid_until: string;
   recorded_by: string;
   recorded_at: string;
   recorder?: UserSummary | null;
}

export interface LabStaffMember {
   user_id: string;
   full_name: string;
   email: string;
   staff_id?: string;
   role?: string;
}

export interface GetCycleRtpsResponse {
   cycle: {
      audit_cycle_id: string;
      cycle_year: number;
      current_stage: AuditStage;
      is_sc_pass: boolean;
   };
   summary: {
      total: number;
      open: number;
      completed: number;
      verified: number;
      sc_count?: number;
      self_audit_count?: number;
   };
   rtps: StarRtp[];
}

export interface SafetyComplianceResponseItemDto {
   sc_item_id: string;
   is_violate: boolean | null;
   evidence_url?: string | null;
   remark?: string | null;
}

export interface SaveSafetyComplianceDraftPayload {
   lab_id: string;
   cycle_year?: number;
   responses: SafetyComplianceResponseItemDto[];
}

export interface SubmitSafetyCompliancePayload {
   lab_id: string;
   cycle_year?: number;
   responses: SafetyComplianceResponseItemDto[];
}

// API functions
export const getUserLabs = (year?: number) => {
   return api.get<LabInfo[]>('/star/labs', {
      params: year ? { year } : undefined,
   });
};

export const getSafetyComplianceOverview = (labId: string, year?: number) => {
   return api.get<SafetyComplianceOverviewResponse>(`/star/safety-compliance/${labId}`, {
      params: year ? { year } : undefined,
   });
};

export const saveSafetyComplianceDraft = (payload: SaveSafetyComplianceDraftPayload) => {
   return api.post<SafetyComplianceOverviewResponse>('/star/safety-compliance/draft', payload);
};

export const submitSafetyCompliance = (payload: SubmitSafetyCompliancePayload) => {
   return api.post<{
      success: boolean;
      is_sc_pass: boolean;
      violation_count: number;
      overview: SafetyComplianceOverviewResponse;
   }>('/star/safety-compliance/submit', payload);
};

export const getLabStaff = (labId: string) => {
   return api.get<LabStaffMember[]>(`/star/labs/${labId}/staff`);
};

export const getCycleRtps = (
   labId: string,
   year?: number,
   source?: 'ALL' | 'SAFETY_COMPLIANCE' | 'SELF_AUDIT',
   status?: 'ALL' | 'OPEN' | 'COMPLETED' | 'VERIFIED'
) => {
   return api.get<GetCycleRtpsResponse>(`/star/labs/${labId}/rtps`, {
      params: {
         year,
         source: source && source !== 'ALL' ? source : undefined,
         status: status && status !== 'ALL' ? status : undefined,
      },
   });
};

export const saveRtpPlan = (
   rtpId: string,
   payload: {
      issue_description?: string;
      corrective_action?: string;
      responsible_user_id?: string;
      target_date?: string;
   }
) => {
   return api.put<{ success: boolean; rtp: StarRtp }>(`/star/rtp/${rtpId}/plan`, payload);
};

export const completeRtp = (
   rtpId: string,
   payload: {
      completion_date: string;
      fix_evidence_url?: string | null;
      completion_remark?: string | null;
   }
) => {
   return api.put<{ success: boolean; rtp: StarRtp }>(`/star/rtp/${rtpId}/complete`, payload);
};

export const verifyRtp = (
   rtpId: string,
   payload: {
      verification_remark?: string;
   }
) => {
   return api.put<{ success: boolean; rtp: StarRtp }>(`/star/rtp/${rtpId}/verify`, payload);
};

export const requestRtpRevision = (
   rtpId: string,
   payload: {
      revision_remark: string;
   }
) => {
   return api.put<{ success: boolean; rtp: StarRtp }>(`/star/rtp/${rtpId}/request-revision`, payload);
};

export interface PastCycleRecord {
   cycle_id: string;
   cycle_year: number;
   stage: AuditStage;
   is_sc_pass: boolean;
   completed_at?: string | null;
   star_rating: number;
   star_tier: string;
   overall_score?: number;
   total_rtps?: number;
   verified_rtps?: number;
   lead_auditor?: string;
}

export interface LabCycleHistoryResponse {
   lab_id: string;
   current_year: number;
   past_cycles: PastCycleRecord[];
   latest_past_achievement?: PastCycleRecord | null;
}

export const getLabCycleHistory = (labId: string) => {
   return api.get<LabCycleHistoryResponse>(`/star/labs/${labId}/history`);
};

export const uploadEvidenceFile = async (
   file: File,
   type: 'self-audit' | 'verification' | 'sc' | 'rtp' | 'committee' = 'self-audit'
) => {
   const formData = new FormData();
   formData.append('file', file);
   const res = await api.post<{ file_url: string; original_name: string }>(
      '/star/upload-evidence',
      formData,
      {
         params: { type },
         headers: {
            'Content-Type': 'multipart/form-data',
         },
      }
   );
   return res.data;
};

export const recordCommitteeDecision = (payload: {
   lab_id: string;
   cycle_year?: number;
   decision: CommitteeDecisionOutcome;
   awarded_star?: number;
   meeting_date: string;
   meeting_minutes?: string | null;
   remarks?: string | null;
}) => {
   return api.post<{ success: boolean; decision: StarCommitteeDecision }>(
      '/star/admin/committee-decision',
      payload
   );
};

export const deleteEvidenceFile = async (fileUrl: string) => {
   const res = await api.delete<{ success: boolean }>('/star/evidence', {
      params: { fileUrl },
   });
   return res.data;
};

export interface LabMonitoringRow {
   lab_id: string;
   lab_name: string;
   location: string;
   faculty_id: string;
   faculty_name: string;
   department_id?: string | null;
   department_name?: string;
   audit_cycle_id?: string | null;
   cycle_year: number;
   current_stage: AuditStage;
   is_sc_pass: boolean;
   completed_at?: string | null;
   committee_decision?: StarCommitteeDecision | null;
   sc_passed_at?: string | null;
   sc_stats: {
      total_answered: number;
      violations_count: number;
      clean_pass: boolean;
      resolved_via_rtp: boolean;
   };
   self_audit_stats?: {
      has_audit: boolean;
      status: string;
      is_submitted: boolean;
      submitted_at?: string | null;
      assigned_auditor_id?: string | null;
   };
   verification_stats?: {
      has_audit: boolean;
      status: string;
      is_verified: boolean;
      assigned_auditor_id?: string | null;
   };
   rtp_stats: {
      total: number;
      open: number;
      completed: number;
      verified: number;
      needs_verification: boolean;
   };
   latest_past_achievement?: {
      cycle_year: number;
      star_rating: number;
      star_tier: string;
   } | null;
   expired_past_achievement?: {
      cycle_year: number;
      star_rating: number;
      star_tier: string;
      valid_until?: string | null;
   } | null;
}

export interface MonitoringSummaryStats {
   total_labs: number;
   sc_passed_count: number;
   sc_pass_rate: number;
   verification_queue_count: number;
   rtp_summary: {
      total: number;
      open: number;
      completed: number;
      verified: number;
   };
   stage_breakdown: {
      stage_1_safety_compliance: number;
      stage_2_self_audit: number;
      stage_3_verification_audit: number;
      stage_4_committee_endorsement: number;
   };
   stage_details?: {
      stage_1: {
         total: number;
         compliant: number;
         in_progress: number;
      };
      stage_2: {
         total: number;
         submitted: number;
         in_progress: number;
      };
      stage_3: {
         total: number;
         verified: number;
         pending: number;
      };
      stage_4: {
         total: number;
         pending: number;
         endorsed: number;
      };
   };
   star_distribution?: {
      six_star: number;
      five_star: number;
      four_star: number;
      three_star: number;
      two_star: number;
      one_star: number;
      in_progress: number;
   };
}

export interface StarMonitoringOverviewResponse {
   cycle_year: number;
   summary: MonitoringSummaryStats;
   faculties: Array<{ faculty_id: string; faculty_name: string }>;
   labs: LabMonitoringRow[];
}

export const getStarMonitoringOverview = (year?: number) => {
   return api.get<StarMonitoringOverviewResponse>('/star/monitoring-overview', {
      params: year ? { year } : undefined,
   });
};

// ==========================================
// Stage 02: 10-Element Self-Audit Interfaces
// ==========================================

export interface StarChecklistItemInfo {
   checklist_item_id: string;
   element_id: string;
   item_number: string;
   sub_element_title: string;
   checklist_item: string;
   expected_evidence?: string[] | null;
   evidence_group_id?: string | null;
}

export interface StarElement {
   element_id: string;
   element_code: string;
   element_name: string;
   weightage: number;
   total_original_list: number;
   checklist_items: StarChecklistItemInfo[];
}

export interface SelfAuditResponseItem {
   audit_response_id?: string;
   checklist_item_id: string;
   audit_response?: 'YES' | 'NO' | 'N/A' | null;
   audit_evidence_url?: Array<{ file_url: string; original_name: string }> | null;
   remark?: string | null;
   answered_by?: string | null;
   answered_at?: string | null;
   rtp?: StarRtp | null;
}

export interface StarElementScoreInfo {
   element_score_id?: string;
   element_id: string;
   element_code: string;
   element_name: string;
   weightage: number;
   total_original_list?: number;
   num_of_na: number;
   total_list_after_deduct_na: number;
   num_yes_only: number;
   percentage_yes: number;
   rating: number; // 1 to 6
   contribution_rating: number; // Rating * weightage
}

export interface SelfAuditOverviewResponse {
   lab: {
      lab_id: string;
      lab_name: string;
      location: string;
      faculty_name: string;
      department_name: string;
   };
   cycle: {
      audit_cycle_id: string;
      cycle_year: number;
      current_stage: AuditStage;
      current_attempt?: number;
      is_sc_pass: boolean;
      sc_passed_at?: string | null;
      reaudit_reason?: string | null;
      reaudit_requested_at?: string | null;
      reaudit_stage?: AuditStage | null;
      reaudit_requested_by?: string | null;
      reaudit_requester_name?: string | null;
      started_at?: string | null;
      completed_at?: string | null;
   };
   audit: {
      audit_id: string;
      stage: AuditStage;
      status: 'IN_PROGRESS' | 'SUBMITTED';
      submitted_at?: string | null;
      assigned_auditor_id?: string | null;
   };
   elements: StarElement[];
   responses: Record<string, SelfAuditResponseItem>;
   element_scores: StarElementScoreInfo[];
   verification_audit?: VerificationAuditInfo | null;
   summary: {
      total_items: number;
      answered_count: number;
      unanswered_count: number;
      yes_count: number;
      no_count: number;
      na_count: number;
      progress_percent: number;
      is_all_answered: boolean;
      is_submitted: boolean;
      total_contribution: number;
      star_rating: number;
      star_tier: string;
      element_progress: Record<string, { total: number; answered: number; is_complete: boolean }>;
   };
}

export const getSelfAuditOverview = (labId: string, year?: number) => {
   return api.get<SelfAuditOverviewResponse>(`/star/self-audit/${labId}`, {
      params: year ? { year } : undefined,
   });
};

export const saveSelfAuditDraft = (payload: {
   lab_id: string;
   cycle_year?: number;
   responses: Array<{
      checklist_item_id: string;
      audit_response?: 'YES' | 'NO' | 'N/A' | null;
      audit_evidence_url?: any;
      remark?: string | null;
   }>;
}) => {
   return api.post<SelfAuditOverviewResponse>('/star/self-audit/draft', payload);
};

export const submitSelfAudit = (payload: {
   lab_id: string;
   cycle_year?: number;
   responses: Array<{
      checklist_item_id: string;
      audit_response?: 'YES' | 'NO' | 'N/A' | null;
      audit_evidence_url?: any;
      remark?: string | null;
   }>;
}) => {
   return api.post<{ success: boolean; message: string; overview: SelfAuditOverviewResponse }>(
      '/star/self-audit/submit',
      payload
   );
};

// ==========================================
// Stage 03: Verification Audit Interfaces & API
// ==========================================

export interface VerificationAuditAuditor {
   user_id: string;
   full_name: string;
   email: string;
   faculty_name?: string;
   department_name?: string;
}

export interface VerificationAuditInfo {
   audit_id: string;
   stage: AuditStage;
   status: 'IN_PROGRESS' | 'SUBMITTED';
   submitted_at?: string | null;
   assigned_auditor_id?: string | null;
   assigned_auditor_at?: string | null;
   assigned_auditor?: VerificationAuditAuditor | null;
}

export interface EligibleAuditor {
   user_id: string;
   full_name: string;
   email: string;
   staff_id: string;
   role_name: string;
   faculty_id: string;
   faculty_name: string;
   department_name: string;
}

export interface EligibleAuditorsResponse {
   lab: {
      lab_id: string;
      lab_name: string;
      faculty_id: string;
      faculty_name: string;
      department_name: string;
   };
   auditors: EligibleAuditor[];
   current_assigned_auditor_id?: string | null;
   answered_count?: number;
   is_submitted?: boolean;
}

export const getEligibleCrossPtjAuditors = (labId: string) => {
   return api.get<EligibleAuditorsResponse>(`/star/labs/${labId}/eligible-auditors`);
};

export const assignVerificationAuditor = (
   labId: string,
   payload: { auditor_user_id?: string | null }
) => {
   return api.post<{
      success: boolean;
      message: string;
      verification_audit: VerificationAuditInfo | null;
   }>(`/star/labs/${labId}/assign-auditor`, payload);
};

export interface AssignedAuditItem {
   audit_id: string;
   stage: AuditStage;
   status: string;
   verification_status?: 'PENDING' | 'VERIFIED' | 'RE_AUDIT';
   assigned_auditor_at: string;
   submitted_at?: string | null;
   cycle_year: number;
   current_stage: string;
   current_attempt?: number;
   has_unverified_rtps?: boolean;
   unverified_rtp_count?: number;
   is_self_audit_submitted?: boolean;
   is_verification_ready?: boolean;
   is_reaudit_in_progress?: boolean;
   lab: {
      lab_id: string;
      lab_name: string;
      location?: string;
      faculty_name?: string;
      department_name?: string;
   };
}

export const getMyAssignedAudits = () => {
   return api.get<AssignedAuditItem[]>('/star/my-assigned-audits');
};

export interface VerificationAuditItem {
   checklist_item_id: string;
   element_id: string;
   item_number: string;
   sub_element_title: string;
   checklist_item: string;
   expected_evidence?: any;
   evidence_group_id?: string | null;
   self_response?: SelfAuditResponseItem | null;
   verification_response?: SelfAuditResponseItem | null;
}

export interface VerificationAuditElement {
   element_id: string;
   element_code: string;
   element_name: string;
   weightage: number;
   total_items: number;
   items: VerificationAuditItem[];
}

export interface VerificationAuditOverviewResponse {
   lab: {
      lab_id: string;
      lab_name: string;
      location?: string;
      faculty_name?: string;
      department_name?: string;
   };
   available_cycles?: StarAvailableCycle[];
   cycle: {
      audit_cycle_id: string;
      cycle_year: number;
      current_stage: AuditStage;
      current_attempt?: number;
      is_sc_pass: boolean;
      sc_passed_at?: string | null;
      reaudit_reason?: string | null;
      reaudit_requested_at?: string | null;
      reaudit_stage?: AuditStage | null;
      reaudit_requested_by?: string | null;
      reaudit_requester_name?: string | null;
      started_at?: string | null;
      completed_at?: string | null;
   };
   self_audit: {
      audit_id?: string | null;
      stage: AuditStage;
      status: string;
      submitted_at?: string | null;
      responses: Record<string, SelfAuditResponseItem>;
      scores: StarElementScoreInfo[];
      star_rating: number;
   };
   verification_audit: {
      audit_id: string;
      stage: AuditStage;
      status: string;
      submitted_at?: string | null;
      assigned_auditor_id?: string | null;
      assigned_auditor_at?: string | null;
      assigned_auditor?: VerificationAuditAuditor | null;
      responses: Record<string, SelfAuditResponseItem>;
      scores: StarElementScoreInfo[];
      star_rating: number;
   };
   elements: VerificationAuditElement[];
   summary: {
      total_items: number;
      answered_count: number;
      unanswered_count: number;
      yes_count: number;
      no_count: number;
      na_count: number;
      discrepancy_count: number;
      is_all_answered: boolean;
      is_submitted: boolean;
      star_rating: number;
      self_audit_star_rating: number;
   };
   is_appointed_auditor: boolean;
   has_unverified_rtps?: boolean;
   unverified_rtp_count?: number;
}

export const getVerificationAuditOverview = (labId: string, year?: number) => {
   return api.get<VerificationAuditOverviewResponse>(
      `/star/verification-audit/${labId}`,
      year ? { params: { year } } : undefined
   );
};

export const saveVerificationAuditDraft = (data: {
   lab_id: string;
   cycle_year?: number;
   responses: {
      checklist_item_id: string;
      audit_response?: 'YES' | 'NO' | 'N/A' | null;
      audit_evidence_url?: any;
      remark?: string | null;
   }[];
}) => {
   return api.post<VerificationAuditOverviewResponse>('/star/verification-audit/draft', data);
};

export const submitVerificationAudit = (data: {
   lab_id: string;
   cycle_year?: number;
   responses: {
      checklist_item_id: string;
      audit_response?: 'YES' | 'NO' | 'N/A' | null;
      audit_evidence_url?: any;
      remark?: string | null;
   }[];
}) => {
   return api.post<{
      success: boolean;
      message: string;
      overview: VerificationAuditOverviewResponse;
   }>('/star/verification-audit/submit', data);
};

export const requestReaudit = (data: {
   lab_id: string;
   cycle_year?: number;
   reaudit_reason: string;
}) => {
   return api.post<{
      success: boolean;
      message: string;
      reaudit_reason: string;
      new_attempt: number;
   }>('/star/admin/request-reaudit', data);
};

export interface StarAuditHistoryItem {
   history_id: string;
   audit_cycle_id: string;
   attempt: number;
   reaudit_reason?: string | null;
   reaudit_stage?: AuditStage | null;
   reaudit_requested_at?: string | null;
   self_audit_submitted?: boolean;
   verification_submitted?: boolean;
   star_rating?: number | null;
   sc_snapshot: any;
   self_audit_snapshot: any;
   verification_snapshot?: any;
   scores_snapshot?: any;
   rtps_snapshot?: any;
   submitted_by?: string | null;
   submitter?: { user_id: string; full_name: string; email: string } | null;
   submitted_at: string;
   created_at: string;
}

export interface GetAuditHistoryResponse {
   current_attempt: number;
   snapshots: StarAuditHistoryItem[];
}

export const getAuditHistory = (labId: string, year?: number) => {
   return api.get<GetAuditHistoryResponse>(`/star/audit/history/${labId}`, {
      params: year ? { year } : undefined,
   });
};

export const initiateAuditCycle = (labId: string, year?: number) => {
   return api.post(`/star/labs/${labId}/initiate-cycle`, { year });
};
