import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   ChevronLeft,
   ShieldAlert,
} from 'lucide-react';
import { getUser } from '../../services/auth.storage';
import RtpManagement from './components/RtpManagement';

export default function RtpReviewPage() {
   const { t } = useTranslation();
   const { labId } = useParams<{ labId: string }>();
   const [searchParams] = useSearchParams();
   const navigate = useNavigate();

   const sourceParam = searchParams.get('source');
   const yearParam = searchParams.get('year');
   const initialSource: 'ALL' | 'SAFETY_COMPLIANCE' | 'SELF_AUDIT' =
      sourceParam === 'SAFETY_COMPLIANCE' || sourceParam === 'SELF_AUDIT'
         ? sourceParam
         : 'ALL';

   const currentUser = getUser();
   const isRfacAuditor = currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'PTJ_ADMIN';

   const currentYear = new Date().getFullYear();
   const targetYear = yearParam ? parseInt(yearParam, 10) : currentYear;

   const returnToStarHub = () => {
      const params = new URLSearchParams();
      if (labId) params.set('lab_id', labId);
      if (yearParam) params.set('year', yearParam);
      const query = params.toString();
      navigate(query ? `/star?${query}` : '/star');
   };

   if (!labId) {
      return (
         <div className="w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-light-gray">
            <ShieldAlert className="mx-auto mb-3 text-red" size={48} />
            <h2 className="text-lg font-bold text-primary">{t('star.common.lab_not_found')}</h2>
            <button
               onClick={returnToStarHub}
               className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
               <ChevronLeft size={18} />
               <span>{t('star.common.back_to_star_hub')}</span>
            </button>
         </div>
      );
   }

   return (
      <div className="space-y-6">
         {/* Page Header */}
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={returnToStarHub}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('star.common.back_to_star_hub')}
               >
                  <ChevronLeft size={20} />
               </button>

               <div>
                  <h1 className="text-3xl font-bold text-primary">
                     {t('star.common.rtp_title', 'Corrective Action Plan (RTP)')}
                  </h1>
               </div>
            </div>
         </div>

         {/* Full-width Enterprise RTP Management Component */}
         <RtpManagement
            labId={labId}
            year={targetYear}
            isRfacAuditor={isRfacAuditor}
            initialSource={initialSource}
         />
      </div>
   );
}
