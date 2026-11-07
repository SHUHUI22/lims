import React from 'react';
import { FileBarChart } from 'lucide-react';

export const ReportEmptyState: React.FC = () => {
   return (
      <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
         <FileBarChart size={48} className="mb-2 opacity-40 text-primary" />
         <p className="text-lg font-bold text-secondary">No report generated yet</p>
         <p className="text-sm font-medium text-secondary mt-1">
            Set your filters and click &ldquo;View Report&rdquo; to generate a report.
         </p>
      </div>
   );
};

export default ReportEmptyState;

