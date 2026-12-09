import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

type StarHubBannerProps = {
   /** Shown to the right of the title, e.g. the lab selector and rating card. */
   actions?: ReactNode;
   /** Shown under the title row, e.g. the selected lab's details. */
   children?: ReactNode;
};

/** The blue "UM Lab STAR" banner at the top of the STAR hub. */
export default function StarHubBanner({ actions, children }: StarHubBannerProps) {
   const { t } = useTranslation();

   return (
      <div className="bg-gradient-to-r from-primary to-selected py-5 px-6 md:px-8 rounded-2xl shadow-sm border border-primary text-white flex flex-col relative overflow-hidden">
         <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-80 h-80 bg-white/5 rounded-full blur-3xl pointer-events-none" />
         <div className="absolute bottom-0 left-1/3 transform -translate-y-6 w-64 h-64 bg-selected/20 rounded-full blur-2xl pointer-events-none" />

         {/* Top row: Module Title & actions */}
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1.5 flex-1 min-w-0">
               <h1 className="text-3xl md:text-[32px] font-extrabold text-yellow tracking-tight leading-tight">
                  {t('star.common.module_title', 'UM Lab STAR')}
               </h1>
               <p className="text-white/85 font-medium text-xs md:text-sm leading-relaxed max-w-2xl">
                  {t(
                     'star.common.module_subtitle',
                     'Driving safety compliance, operational governance, and performance starring across laboratories'
                  )}
               </p>
            </div>

            {actions && (
               <div className="flex flex-wrap items-center gap-3 shrink-0 self-start md:self-center">{actions}</div>
            )}
         </div>

         {children}
      </div>
   );
}
