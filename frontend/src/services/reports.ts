import api from './auth.api';

export interface ReportFilterOptionsResponse {
   user_scope: {
      role: string;
      fixed_faculty_id: string | null;
      fixed_lab_id: string | null;
      can_view_multiple_labs: boolean;
   };
   faculties: { faculty_id: string; faculty_name: string }[];
   laboratories: { lab_id: string; lab_name: string; faculty_id: string }[];
   equipments: { equipment_id: string; equipment_name: string; lab_id: string }[];
   audit_cycle_years?: number[];
}

export interface BookingRecordItem {
   booking_id: string;
   date: string;
   raw_date: string;
   time: string;
   laboratory: string;
   equipment: string;
   user: string;
   user_email: string;
   hours: number;
   cost: number;
   method: 'CREDIT' | 'PAYMENT_PROOF';
   status: string;
}

export interface BookingReportResponse {
   summary: {
      total_bookings: number;
      completed: number;
      completed_rate: number;
      no_show: number;
      no_show_rate: number;
   };
   charts: {
      bookings_per_month: { month: string; count: number }[];
      booking_status: { status: string; name: string; count: number; percentage: number }[];
      ranking: {
         type: 'LABORATORIES' | 'EQUIPMENT';
         title: string;
         data: { name: string; count: number }[];
      };
      monthly_revenue?: { month: string; credit: number; payment_proof: number; total: number }[];
      payment_methods?: { method: string; name: string; count: number; percentage: number }[];
   };
   records: BookingRecordItem[];
}

export const getReportFilters = (category = 'BOOKING') =>
   api.get<ReportFilterOptionsResponse>('/reports/filters', { params: { category } });

export const getBookingReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   equipment_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<BookingReportResponse>('/reports/booking', { params });

export interface EquipmentOverviewRecordItem {
   equipment_id: string;
   equipment_name: string;
   tag_number: string;
   laboratory: string;
   status: 'ACTIVE' | 'MAINTENANCE' | 'CALIBRATION' | 'IN_BREAKDOWN' | string;
   charging_type: 'TIME' | 'SAMPLE';
   charging_type_label: string;
   rate_internal: number;
   rate_external: number;
   total_bookings: number;
   total_hours: number;
}

export interface EquipmentOverviewReportResponse {
   charts: {
      charging_types: { type: string; name: string; count: number; percentage: number }[];
      equipment_status: { status: string; name: string; count: number; percentage: number }[];
      most_used: { name: string; hours: number; tag_number: string }[];
   };
   records: EquipmentOverviewRecordItem[];
}

export const getEquipmentOverviewReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   equipment_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<EquipmentOverviewReportResponse>('/reports/equipment/overview', { params });

export interface EquipmentUsageLogRecordItem {
   booking_id: string;
   date: string;
   raw_date: string;
   time: string;
   laboratory: string;
   equipment: string;
   user: string;
   user_email: string;
   hours: number;
}

export interface EquipmentUsageLogsReportResponse {
   summary: {
      total_utilization_hours: number;
      total_usage_sessions: number;
      total_users: number;
   };
   charts: {
      usage_hours_per_month: { month: string; hours: number }[];
      peak_usage_hours: { slot: string; count: number }[];
      usage_by_user_type: { type: string; name: string; count: number; percentage: number }[];
   };
   records: EquipmentUsageLogRecordItem[];
}

export const getEquipmentUsageLogsReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   equipment_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<EquipmentUsageLogsReportResponse>('/reports/equipment/usage-logs', { params });

export interface EquipmentMaintenanceHistoryRecordItem {
   maintenance_id: string;
   date: string;
   laboratory: string;
   equipment: string;
   type: 'PREVENTIVE' | 'CORRECTIVE' | string;
   performed_by: string;
   description: string;
   status: 'COMPLETED' | 'SCHEDULED' | string;
}

export interface EquipmentMaintenanceHistoryReportResponse {
   charts: {
      activities_by_month: { month: string; count: number }[];
      types_breakdown: { type: string; name: string; count: number; percentage: number }[];
      activities_by_equipment: { equipment_name: string; count: number }[];
   };
   records: EquipmentMaintenanceHistoryRecordItem[];
}

export const getEquipmentMaintenanceHistoryReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   equipment_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<EquipmentMaintenanceHistoryReportResponse>('/reports/equipment/maintenance-history', { params });

export interface EquipmentCalibrationHistoryRecordItem {
   calibration_id: string;
   date: string;
   laboratory: string;
   equipment: string;
   calibrated_by: string;
   certificate_no: string;
   next_calibration: string;
   diff_days: number;
   due_text: string;
   status: 'VALID' | 'DUE_SOON' | 'EXPIRED' | string;
   status_label: string;
   file_url?: string | null;
}

export interface NextCalibrationDueItem {
   equipment_id: string;
   equipment_name: string;
   laboratory: string;
   next_calibration: string;
   most_recent_calibration: string;
   diff_days: number;
   due_text: string;
   status: 'VALID' | 'DUE_SOON' | 'EXPIRED' | string;
   status_label: string;
}

export interface EquipmentCalibrationHistoryReportResponse {
   charts: {
      activities_by_month: { month: string; count: number }[];
      status_breakdown: { status: string; name: string; count: number; percentage: number }[];
      next_calibration_due: NextCalibrationDueItem[];
   };
   records: EquipmentCalibrationHistoryRecordItem[];
}

export const getEquipmentCalibrationHistoryReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   equipment_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<EquipmentCalibrationHistoryReportResponse>('/reports/equipment/calibration-history', { params });

export interface EquipmentBreakdownHistoryRecordItem {
   breakdown_id: string;
   date_reported: string;
   laboratory: string;
   equipment: string;
   issue: string;
   action_taken: string;
   resolved_date: string | null;
   days_to_resolve: number | null;
   status: 'RESOLVED' | 'ONGOING' | string;
   status_label: string;
}

export interface EquipmentBreakdownHistoryReportResponse {
   charts: {
      records_by_month: { month: string; count: number }[];
      breakdowns_by_equipment: { equipment: string; count: number }[];
      breakdown_status: { status: string; name: string; count: number; percentage: number }[];
      resolution_time: { range: string; count: number }[];
   };
   records: EquipmentBreakdownHistoryRecordItem[];
}

export const getEquipmentBreakdownHistoryReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   equipment_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<EquipmentBreakdownHistoryReportResponse>('/reports/equipment/breakdown-history', { params });

export interface UserCreditBalanceRecordItem {
   user_id: string;
   user_name: string;
   email: string;
   faculty: string;
   department: string;
   user_category: string;
   total_allocated: number;
   total_used: number;
   remaining_balance: number;
   valid_until: string | null;
   valid_until_display: string;
   status: 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'NO_ALLOCATION';
}

export interface CreditRevenueReportResponse {
   cards: {
      credit_granted: number;
      credit_consumed: number;
      payment_revenue: number;
   };
   charts: {
      monthly_revenue: {
         month: string;
         credit: number;
         payment_proof: number;
         total: number;
      }[];
      credit_granted_by_user_type?: {
         type: string;
         name: string;
         amount: number;
         percentage: number;
      }[];
      credit_usage_by_user_type: {
         type: string;
         name: string;
         amount: number;
         percentage: number;
      }[];
      credit_utilization_ratio: {
         key: string;
         name: string;
         amount: number;
         percentage: number;
      }[];
   };
   records: UserCreditBalanceRecordItem[];
}

export const getCreditRevenueReport = (params: {
   faculty_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<CreditRevenueReportResponse>('/reports/credit-revenue', { params });

export interface SurveyQuestionItem {
   question_id: string;
   section: string;
   description: string;
   display_order: number;
}

export interface SurveyRecordItem {
   survey_id: string;
   booking_id: string;
   laboratory: string;
   ratings: Record<string, number | null>;
   average_rating: number;
}

export interface SurveyReportResponse {
   cards: {
      total_responses: number;
      survey_response_rate: number;
      total_completed_bookings: number;
      highest_rated_category: {
         name: string;
         average_rating: number;
      };
      lowest_rated_category: {
         name: string;
         average_rating: number;
      };
   };
   charts: {
      satisfaction_rating_distribution: {
         category: string;
         section: string;
         very_poor: number;
         poor: number;
         satisfied: number;
         good: number;
         excellent: number;
         total: number;
      }[];
      average_rating_by_category: {
         category: string;
         section: string;
         average_rating: number;
      }[];
      monthly_satisfaction_trend: {
         month: string;
         average_rating: number;
         total_responses: number;
      }[];
   };
   questions: SurveyQuestionItem[];
   records: SurveyRecordItem[];
}

export const getSurveyReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   date_from: string;
   date_to: string;
}) => api.get<SurveyReportResponse>('/reports/survey', { params });

export interface StarAllLabsRecordItem {
   lab_id: string;
   lab_name: string;
   faculty_id: string;
   faculty_name: string;
   cycle_year: number;
   current_stage_status: string;
   proposed_rating: string;
   final_awarded_rating: string;
   award_date: string | null;
   valid_until: string | null;
}

export interface StarAllLabsReportResponse {
   view_mode: 'ALL_LABS';
   cycle_year: number;
   charts: {
      star_rating_distribution: { star: string; label: string; count: number; color?: string }[];
      star_status_breakdown: { status: string; label: string; count: number; color: string }[];
   };
   records: StarAllLabsRecordItem[];
}

export interface StarSingleLabReportResponse {
   view_mode: 'SINGLE_LAB';
   cycle_year: number;
   lab_profile: {
      lab_id: string;
      lab_name: string;
      faculty_name: string;
      department_name: string;
      location: string;
      cycle_year: number;
      current_status_badge: string;
      has_active_cycle?: boolean;
      proposed_star_rating: string;
      final_awarded_rating: string;
      valid_from: string | null;
      valid_until: string | null;
      previous_accreditation?: {
         cycle_year: number;
         awarded_rating: string;
         valid_from: string | null;
         valid_until: string | null;
         is_expired: boolean;
      } | null;
   };
   rating_history: {
      cycle_year: string;
      final_awarded_rating: number;
   }[];
   safety_compliance: {
      is_reached: boolean;
      submitted_at: string | null;
      items: {
         no: number;
         sc_code: string;
         sc_item: string;
         sc_item_en: string | null;
         is_violate: boolean | null;
         evaluation: string;
         evidence_url: string | null;
         remark: string | null;
         rtp_status: string | null;
      }[];
   };
   checklist_audit: {
      is_reached: boolean;
      self_audit_submitted_at: string | null;
      verification_submitted_at: string | null;
      auditor_name: string | null;
      auditor_email: string | null;
      items: {
         element_code: string;
         element_name: string;
         item_no: string;
         sub_element_title: string;
         checklist_item: string;
         lab_self_audit: string | null;
         self_audit_remark?: string | null;
         self_audit_evidence?: any;
         auditor_assessment: string | null;
         auditor_remark: string | null;
         auditor_evidence?: any;
         evidence_url: any;
         rtp_status: string | null;
      }[];
   };
   rtps: {
      is_reached: boolean;
      items: {
         rtp_id: string;
         ref_and_source: string;
         issue: string;
         corrective_action: string;
         assigned_pic: string;
         target_date: string | null;
         completed_date: string | null;
         fix_evidence: string | null;
         remark: string | null;
         status: string;
      }[];
   };
   audit_summary: {
      is_reached: boolean;
      elements: {
         element_code: string;
         element_name: string;
         weightage_display: string;
         self_audit: {
            total_original_list?: number | string;
            num_of_na?: number | string;
            total_after_na?: number | string;
            num_yes?: number | string;
            percentage_yes: string;
            rating: number | string;
            contribution_rating: string;
         };
         audit_verification: {
            total_original_list?: number | string;
            num_of_na?: number | string;
            total_after_na?: number | string;
            num_yes?: number | string;
            percentage_yes: string;
            rating: number | string;
            contribution_rating: string;
         };
      }[];
      final_self_star_rating: string;
      final_verified_star_rating: string;
   };
   committee_decision: {
      is_reached: boolean;
      decision: string | null;
      decision_label: string | null;
      proposed_star_rating: string;
      final_awarded_rating: string;
      valid_from: string | null;
      valid_until: string | null;
      meeting_date: string | null;
      meeting_minutes: string | null;
      recorded_by_name: string | null;
      recorded_by_email: string | null;
      recorded_at: string | null;
   };
}

export type StarReportResponse = StarAllLabsReportResponse | StarSingleLabReportResponse;

export const getStarReport = (params: {
   faculty_id?: string;
   lab_id?: string;
   cycle_year?: number;
}) => api.get<StarReportResponse>('/reports/star', { params });



