import api from './auth.api';

export type ChartDataset = {
   labels: string[];
   data: number[];
};

export type UserDistributionDataset = {
   total: number;
   breakdown: {
      undergraduate: number;
      postgraduateCoursework: number;
      postgraduateResearch: number;
      staff: number;
      external: number;
   };
};

export type DashboardStats = {
   metrics: {
      totalLabs: number;
      pendingCreditApplications: number;
      pendingBookings: number;
      pendingResultUploads: number;
      labName: string;
      location: string;
   };
   charts: {
      equipmentUsage: {
         weekly: ChartDataset;
         monthly: ChartDataset;
      };
      revenueGeneration: {
         weekly: {
            credit: ChartDataset;
            revenue: ChartDataset;
            payment_proof?: ChartDataset;
         };
         monthly: {
            credit: ChartDataset;
            revenue: ChartDataset;
            payment_proof?: ChartDataset;
         };
      };
      userTypeDistribution: {
         weekly: UserDistributionDataset;
         monthly: UserDistributionDataset;
      };
      equipmentHealth: {
         active: number;
         maintenance: number;
         calibration: number;
         breakdown: number;
      };
   };
};

export const getAdminStats = (labId?: string) => {
   return api.get<DashboardStats>('/dashboard/admin', {
      params: { labId },
   });
};
