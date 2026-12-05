import React from 'react';
import { useTranslation } from 'react-i18next';
import { FileBarChart } from 'lucide-react';

export const ReportEmptyState: React.FC = () => {
   const { t } = useTranslation();
   return (
      <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
         <FileBarChart size={48} className="mb-2 opacity-40 text-primary" />
         <p className="text-lg font-bold text-secondary">{t('reports.common.empty_state_title')}</p>
         <p className="text-sm font-medium text-secondary mt-1">
            {t('reports.common.empty_state_desc')}
         </p>
      </div>
   );
};

export default ReportEmptyState;

