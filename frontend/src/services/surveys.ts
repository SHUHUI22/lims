import api from './auth.api';

export type SurveyQuestion = {
   question_id: string;
   section: string;
   description: string;
   display_order: number;
   is_active: boolean;
   created_at: string;
   updated_at: string;
   has_answers?: boolean;
};

export type SurveyResponse = {
   survey_id: string;
   booking_id: string;
   user_id: string;
   comment: string | null;
   submitted_at: string;
};

export const getActiveQuestions = () => {
   return api.get<SurveyQuestion[]>('/surveys/questions');
};

export const getQuestionsForAdmin = () => {
   return api.get<SurveyQuestion[]>('/surveys/questions/admin');
};

export const createQuestion = (data: { section: string; description: string; display_order?: number }) => {
   return api.post<SurveyQuestion>('/surveys/questions', data);
};

export const updateQuestion = (
   id: string,
   data: { section?: string; description?: string; display_order?: number }
) => {
   return api.patch<SurveyQuestion>(`/surveys/questions/${id}`, data);
};

export const toggleQuestionActive = (id: string) => {
   return api.delete<SurveyQuestion>(`/surveys/questions/${id}`);
};

export const submitSurvey = (data: {
   booking_id: string;
   comment: string | null;
   ratings: Record<string, number>;
}) => {
   return api.post<SurveyResponse>('/surveys/submit', data);
};
