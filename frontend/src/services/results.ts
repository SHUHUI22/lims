import api from './auth.api';

export type ResultClassification = 'NON_ISO' | 'ISO' | 'INDUSTRIAL';

export type ResultRow = {
   result_id: string;
   booking_id: string;
   uploaded_by: string;
   classification: ResultClassification;
   file_url: string | null;
   remark: string | null;
   submitted_at: string;
   uploader?: {
      full_name: string;
      email: string;
   };
   survey_response?: any;
};

export const getAdminCompletedBookings = () => {
   return api.get<any[]>('/results/admin');
};

export const uploadResult = (formData: FormData) => {
   return api.post('/results/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
   });
};

export const deleteResult = (resultId: string) => {
   return api.delete(`/results/${resultId}`);
};

export const downloadResult = (bookingId: string) => {
   return api.get<{ survey_required: boolean; result?: ResultRow }>(`/results/download/${bookingId}`);
};
