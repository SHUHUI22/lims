import api from './auth.api';

export type CreditRule = {
   config_id: string;
   user_category: string;
   max_credit_limit: number | string;
   validity_type: 'semester' | 'academic_year' | 'study_period';
   max_application: number;
   max_lifetime_grants: number | null;
};

export type CreateCreditRulePayload = {
   user_category: string;
   max_credit_limit: number;
   validity_type: 'semester' | 'academic_year' | 'study_period';
   max_application: number;
   max_lifetime_grants?: number | null;
};

export type AcademicPeriod = {
   period_id: string;
   period_name: string;
   period_type: 'SEMESTER' | 'ACADEMIC_YEAR';
   start_date: string;
   end_date: string;
   status: 'UPCOMING' | 'ACTIVE' | 'PASSED';
};

export type CreateAcademicPeriodPayload = {
   period_name: string;
   period_type: 'SEMESTER' | 'ACADEMIC_YEAR';
   start_date: string;
   end_date: string;
   status: 'UPCOMING' | 'ACTIVE' | 'PASSED';
};

export const getCreditRules = () => {
   return api.get<CreditRule[]>('/credit-configuration/rules');
};

export const createCreditRule = (data: CreateCreditRulePayload) => {
   return api.post<CreditRule>('/credit-configuration/rules', data);
};

export const updateCreditRule = (configId: string, data: Partial<CreateCreditRulePayload>) => {
   return api.patch<CreditRule>(`/credit-configuration/rules/${configId}`, data);
};

export const deleteCreditRule = (configId: string) => {
   return api.delete(`/credit-configuration/rules/${configId}`);
};

export const getAcademicPeriods = () => {
   return api.get<AcademicPeriod[]>('/credit-configuration/periods');
};

export const createAcademicPeriod = (data: CreateAcademicPeriodPayload) => {
   return api.post<AcademicPeriod>('/credit-configuration/periods', data);
};

export const updateAcademicPeriod = (periodId: string, data: Partial<CreateAcademicPeriodPayload>) => {
   return api.patch<AcademicPeriod>(`/credit-configuration/periods/${periodId}`, data);
};

export const deleteAcademicPeriod = (periodId: string) => {
   return api.delete(`/credit-configuration/periods/${periodId}`);
};

export const activateAcademicPeriod = (periodId: string) => {
   return api.post<AcademicPeriod>(`/credit-configuration/periods/${periodId}/activate`);
};
