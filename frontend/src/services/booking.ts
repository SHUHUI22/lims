import api from './auth.api';
import type { EquipmentRow } from './equipment.management';

export type BookingStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED' | 'NO_SHOW';
export type BookingMethod = 'CREDIT' | 'PAYMENT_PROOF';

export type BookingRow = {
   booking_id: string;
   user_id: string;
   equipment_id: string;
   date: string;
   start_time: string;
   end_time: string;
   cost: string;
   booking_method: BookingMethod;
   payment_proof_url: string | null;
   supporting_document_url: string | null;
   project_title: string;
   supervisor: string;
   status: BookingStatus;
   submitted_at: string;
   approved_at: string | null;
   rejected_at: string | null;
   cancelled_at: string | null;
   expired_at: string | null;
   remark: string | null;
   num_samples: number | null;
   processing_slot_id: string | null;
   equipment: EquipmentRow & {
      max_hours_slot: number | null;
      rate_hour_internal: string | null;
      rate_hour_external: string | null;
      charging_type: 'TIME' | 'SAMPLE' | null;
      max_samples_per_day: number | null;
      avg_duration_per_sample: string | null;
      rate_sample_internal: string | null;
      rate_sample_external: string | null;
      item_description: string | null;
      image_url: string | null;
      lab_location: string | null;
      pic_email?: string | null;
      processing_slots?: Array<{
         slot_id: string;
         start_time: string;
         end_time: string;
         max_sample_capacity: number;
      }>;
      lab?: {
         lab_id: string;
         lab_name: string;
         location: string;
      };
   };
   user?: {
      full_name: string;
      email: string;
      contact_number: string | null;
      role: {
         role_name: string;
      };
   };
 };

export type CreditDetails = {
   credit_balance: number;
   remaining_credit: number;
   pending_hold: number;
   available_credit: number;
   is_expired?: boolean;
   expired_amount?: number;
   valid_until?: string | null;
};

export type AvailabilityResponse = {
   charging_type?: 'TIME' | 'SAMPLE' | null;
   slots?: Array<{ slot_id: string; start_time: string; end_time: string; max_sample_capacity: number }>;
   bookings: Array<{ date?: string; start_time: string; end_time: string; status: string; num_samples?: number | null; processing_slot_id?: string | null }>;
   blockedSchedules: Array<{ start_time: string; end_time: string; reason: string | null }>;
};

export const getEquipmentForBooking = () => {
   return api.get<any[]>('/equipment-booking/equipment');
};

export const getCredits = () => {
   return api.get<CreditDetails>('/equipment-booking/credits');
};

export const getEquipmentAvailability = (equipmentId: string, startDate: string, endDate: string) => {
   return api.get<AvailabilityResponse>(`/equipment-booking/${equipmentId}/availability`, {
      params: { start_date: startDate, end_date: endDate },
   });
};

export const createBooking = (formData: FormData) => {
   return api.post('/equipment-booking', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
   });
};

export const modifyBooking = (bookingId: string, formData: FormData) => {
   return api.patch(`/equipment-booking/${bookingId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
   });
};

export const cancelBooking = (bookingId: string) => {
   return api.post(`/equipment-booking/${bookingId}/cancel`);
};

export const getMyHistory = () => {
   return api.get<BookingRow[]>('/equipment-booking/my-history');
};

export const getAdminApplications = () => {
   return api.get<BookingRow[]>('/equipment-booking/admin/applications');
};

export const decideBooking = (bookingId: string, action: 'APPROVE' | 'REJECT', remark?: string) => {
   return api.post(`/equipment-booking/${bookingId}/decide`, { action, remark });
};

export const deleteBooking = (bookingId: string) => {
   return api.delete(`/equipment-booking/${bookingId}`);
};

export const checkInEquipment = (equipmentId: string, token?: string) => {
   const url = token ? `/equipment-booking/${equipmentId}/check-in?token=${token}` : `/equipment-booking/${equipmentId}/check-in`;
   return api.post(url);
};

export const getCheckInStatus = (equipmentId: string, token?: string) => {
   const url = token ? `/equipment-booking/${equipmentId}/check-in-status?token=${token}` : `/equipment-booking/${equipmentId}/check-in-status`;
   return api.get<any>(url);
};

export const getBookingDetails = (bookingId: string) => {
   return api.get<BookingRow>(`/equipment-booking/${bookingId}`);
};

export type SupportingDocumentItem = {
   file_url: string;
   original_name: string;
};

export const parseSupportingDocItems = (raw?: string | null): SupportingDocumentItem[] => {
   if (!raw) return [];
   try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
         return parsed
            .map((item) => {
               if (typeof item === 'string') {
                  const name = decodeURIComponent(item.split('/').pop() || 'Document');
                  return { file_url: item, original_name: name };
               }
               if (item && typeof item === 'object') {
                  const url = item.file_url || item.url;
                  if (!url) return null;
                  const name = item.original_name || item.name || decodeURIComponent(url.split('/').pop() || 'Document');
                  return { file_url: url, original_name: name };
               }
               return null;
            })
            .filter((item): item is SupportingDocumentItem => item !== null && !!item.file_url);
      }
      if (parsed && typeof parsed === 'object') {
         const url = parsed.file_url || parsed.url;
         if (url) {
            const name = parsed.original_name || parsed.name || decodeURIComponent(url.split('/').pop() || 'Document');
            return [{ file_url: url, original_name: name }];
         }
      }
   } catch {}
   const trimmed = raw.trim();
   if (!trimmed) return [];
   return [{ file_url: trimmed, original_name: decodeURIComponent(trimmed.split('/').pop() || 'Document') }];
};

export const parseSupportingDocUrls = (raw?: string | null): string[] => {
   return parseSupportingDocItems(raw).map((item) => item.file_url);
};

export const parsePaymentProof = (raw?: string | null): { file_url: string; original_name: string } | null => {
   if (!raw) return null;
   try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
         const url = parsed.file_url || parsed.url;
         if (url) {
            const name = parsed.original_name || parsed.name || decodeURIComponent(url.split('/').pop() || 'Receipt');
            return { file_url: url, original_name: name };
         }
      }
   } catch {}
   const trimmed = raw.trim();
   if (!trimmed) return null;
   return { file_url: trimmed, original_name: decodeURIComponent(trimmed.split('/').pop() || 'Receipt') };
};

