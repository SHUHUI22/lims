import api from './auth.api';

/** A person in charge (PIC) of an equipment. */
export type EquipmentPic = {
   user_id: string;
   full_name: string;
   email: string;
};

/** The PICs' names as one line, for tables and details: "Ali, Siti". */
export const picNames = (pics?: EquipmentPic[] | null) =>
   (pics ?? []).map((pic) => pic.full_name).join(', ');

export type EquipmentProcessingSlot = {
   slot_id?: string;
   start_time: string;
   end_time: string;
   max_sample_capacity: number;
};

export type EquipmentRow = {
   equipment_id: string;
   equipment_name: string;
   category: string;
   pics: EquipmentPic[];
   status: string;
   lab_id: string;
   lab_name: string;
   charging_type?: 'TIME' | 'SAMPLE';
   max_samples_per_day?: number | null;
   avg_duration_per_sample?: string | null;
   rate_sample_internal?: string | null;
   rate_sample_external?: string | null;
   processing_slots?: EquipmentProcessingSlot[];
};

export type EquipmentQrResponse = {
   code: string;
   equipment: {
      equipment_id: string;
      equipment_name: string;
      category: string;
      pics: EquipmentPic[];
      status: string;
      purchase_date: string | null;
      purchase_value: string | null;
      serial_number: string | null;
      image_url: string | null;
      qr_url: string | null;
      lab_id: string;
      lab_name: string;
   };
};

export type EquipmentDetailResponse = {
   code: string;
   equipment: {
      equipment_id: string;
      equipment_name: string;
      tag_number: string | null;
      category: string;
      pics: EquipmentPic[];
      status: string;
      purchase_date: string | null;
      purchase_value: string | null;
      serial_number: string | null;
      max_hours_slot: number | null;
      rate_hour_internal: string | null;
      rate_hour_external: string | null;
      charging_type?: 'TIME' | 'SAMPLE';
      max_samples_per_day?: number | null;
      avg_duration_per_sample?: string | null;
      rate_sample_internal?: string | null;
      rate_sample_external?: string | null;
      item_description: string | null;
      image_url: string | null;
      qr_url: string | null;
      lab_id: string;
      lab_name: string;
      lab_location: string | null;
      processing_slots?: EquipmentProcessingSlot[];
   };
};

export type CreateEquipmentPayload = {
   equipment_name: string;
   tag_number: string;
   category: string;
   lab_location: string;
   status?: 'ACTIVE' | 'MAINTENANCE' | 'CALIBRATION' | 'IN_BREAKDOWN';
   purchase_date?: string;
   purchase_value?: string;
   serial_number?: string;
   max_hours_slot?: string;
   rate_hour_internal?: string;
   rate_hour_external?: string;
   charging_type?: 'TIME' | 'SAMPLE';
   max_samples_per_day?: string;
   avg_duration_per_sample?: string;
   rate_sample_internal?: string;
   rate_sample_external?: string;
   // the PICs' user ids, comma separated
   pic_user_ids?: string;
   item_description?: string;
   image_file?: File | null;
   remove_image?: 'true';
   processing_slots?: string;
};

export const getEquipmentList = () => {
   return api.get<EquipmentRow[]>('/equipment-management');
};

export const getEquipmentById = (equipmentId: string) => {
   return api.get<EquipmentDetailResponse>(`/equipment-management/${equipmentId}`);
};

const buildEquipmentFormData = (data: CreateEquipmentPayload): FormData => {
   const formData = new FormData();

   Object.entries(data).forEach(([key, value]) => {
      if (value === undefined || value === null || key === 'image_file') return;
      formData.append(key, value as string);
   });

   if (data.image_file) {
      formData.append('image', data.image_file);
   }

   return formData;
};

export const createEquipment = (data: CreateEquipmentPayload) => {
   return api.post('/equipment-management', buildEquipmentFormData(data), {
      headers: { 'Content-Type': 'multipart/form-data' },
   });
};

export const updateEquipment = (equipmentId: string, data: CreateEquipmentPayload) => {
   return api.patch(`/equipment-management/${equipmentId}`, buildEquipmentFormData(data), {
      headers: { 'Content-Type': 'multipart/form-data' },
   });
};

export const deleteEquipment = (equipmentId: string) => {
   return api.delete(`/equipment-management/${equipmentId}`);
};

export const regenerateEquipmentQr = (equipmentId: string) => {
   return api.post<EquipmentQrResponse>(`/equipment-management/${equipmentId}/qr`);
};

export type UsageLog = {
   log_id: string;
   booking_ref: string;
   user_name: string;
   date: string;
   duration: string;
   status: string;
   actual_check_in_at?: string;
};

export type MaintenanceHistory = {
   maintenance_id: string;
   date: string;
   type: 'PREVENTIVE' | 'CORRECTIVE';
   performed_by: string;
   technician?: string;
   description: string;
   status: 'COMPLETED' | 'SCHEDULED';
};

export type CalibrationHistory = {
   calibration_id: string;
   date: string;
   calibrated_by: string;
   certificate_no: string;
   next_calibration: string;
   status: 'VALID' | 'EXPIRED';
   file_url: string | null;
};

export type BreakdownHistory = {
   breakdown_id: string;
   date_reported: string;
   issue: string;
   action_taken: string | null;
   resolved_date: string | null;
   status: 'RESOLVED' | 'PENDING';
};

export const getEquipmentUsageLogs = (equipmentId: string) => {
   return api.get<UsageLog[]>(`/equipment-management/${equipmentId}/usage-logs`);
};

export const getEquipmentMaintenanceHistory = (equipmentId: string) => {
   return api.get<MaintenanceHistory[]>(`/equipment-management/${equipmentId}/maintenance-history`);
};

export const createEquipmentMaintenance = (equipmentId: string, data: any) => {
   return api.post<MaintenanceHistory>(
      `/equipment-management/${equipmentId}/maintenance-history`,
      data
   );
};

export const updateEquipmentMaintenance = (equipmentId: string, id: string, data: any) => {
   return api.patch<MaintenanceHistory>(
      `/equipment-management/${equipmentId}/maintenance-history/${id}`,
      data
   );
};

export const deleteEquipmentMaintenance = (equipmentId: string, id: string) => {
   return api.delete(`/equipment-management/${equipmentId}/maintenance-history/${id}`);
};

export const getEquipmentCalibrationHistory = (equipmentId: string) => {
   return api.get<CalibrationHistory[]>(`/equipment-management/${equipmentId}/calibration-history`);
};

const buildCalibrationFormData = (data: any): FormData => {
   const formData = new FormData();
   Object.entries(data).forEach(([key, value]) => {
      if (value === undefined || key === 'file') return;
      if (value === null) {
         formData.append(key, '');
      } else {
         formData.append(key, value as string);
      }
   });
   if (data.file) {
      formData.append('file', data.file);
   }
   return formData;
};

export const createEquipmentCalibration = (equipmentId: string, data: any) => {
   return api.post<CalibrationHistory>(
      `/equipment-management/${equipmentId}/calibration-history`,
      buildCalibrationFormData(data),
      { headers: { 'Content-Type': 'multipart/form-data' } }
   );
};

export const updateEquipmentCalibration = (equipmentId: string, id: string, data: any) => {
   return api.patch<CalibrationHistory>(
      `/equipment-management/${equipmentId}/calibration-history/${id}`,
      buildCalibrationFormData(data),
      { headers: { 'Content-Type': 'multipart/form-data' } }
   );
};

export const deleteEquipmentCalibration = (equipmentId: string, id: string) => {
   return api.delete(`/equipment-management/${equipmentId}/calibration-history/${id}`);
};

export const getEquipmentBreakdownHistory = (equipmentId: string) => {
   return api.get<BreakdownHistory[]>(`/equipment-management/${equipmentId}/breakdown-history`);
};

export const createEquipmentBreakdown = (equipmentId: string, data: any) => {
   return api.post<BreakdownHistory>(
      `/equipment-management/${equipmentId}/breakdown-history`,
      data
   );
};

export const updateEquipmentBreakdown = (equipmentId: string, id: string, data: any) => {
   return api.patch<BreakdownHistory>(
      `/equipment-management/${equipmentId}/breakdown-history/${id}`,
      data
   );
};

export const deleteEquipmentBreakdown = (equipmentId: string, id: string) => {
   return api.delete(`/equipment-management/${equipmentId}/breakdown-history/${id}`);
};

export type BlockedSchedule = {
   block_id: string;
   equipment_id: string;
   start_time: string;
   end_time: string;
   reason: string | null;
};

export const getEquipmentBlockedSchedules = (equipmentId: string) => {
   return api.get<BlockedSchedule[]>(`/equipment-management/${equipmentId}/blocked-schedules`);
};

export const createEquipmentBlockedSchedule = (equipmentId: string, data: any) => {
   return api.post<BlockedSchedule>(`/equipment-management/${equipmentId}/blocked-schedules`, data);
};

export const updateEquipmentBlockedSchedule = (equipmentId: string, id: string, data: any) => {
   return api.patch<BlockedSchedule>(
      `/equipment-management/${equipmentId}/blocked-schedules/${id}`,
      data
   );
};

export const deleteEquipmentBlockedSchedule = (equipmentId: string, id: string) => {
   return api.delete(`/equipment-management/${equipmentId}/blocked-schedules/${id}`);
};
