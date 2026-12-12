import { Building2 } from 'lucide-react';

interface LabInfoCardProps {
   labName: string;
   facultyName?: string;
   departmentName?: string;
   location?: string;
}

/** The lab name with its faculty, department and location, shown at the top of STAR action modals. */
export function LabInfoCard({ labName, facultyName, departmentName, location }: LabInfoCardProps) {
   const details = [facultyName, departmentName, location].filter(Boolean).join(' · ');

   return (
      <div className="rounded-2xl border border-light-gray bg-field/70 p-3.5 w-full">
         <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
               <Building2 size={17} />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
               <p className="text-sm font-bold text-primary truncate">{labName}</p>
               {details && <p className="text-xs text-secondary leading-relaxed">{details}</p>}
            </div>
         </div>
      </div>
   );
}

export default LabInfoCard;
