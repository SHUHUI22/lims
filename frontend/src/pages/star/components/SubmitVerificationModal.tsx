import React from 'react';
import { useTranslation } from 'react-i18next';
import {
   Building2,
   Star,
   Loader2,
   AlertCircle,
} from 'lucide-react';

interface SubmitVerificationModalProps {
   isOpen: boolean;
   onClose: () => void;
   onConfirm: () => Promise<void>;
   isSubmitting: boolean;
   labName: string;
   facultyName?: string;
   departmentName?: string;
   location?: string;
   selfAuditStar: number;
   proposedStar: number;
   discrepancyCount: number;
}

export const SubmitVerificationModal: React.FC<SubmitVerificationModalProps> = ({
   isOpen,
   onClose,
   onConfirm,
   isSubmitting,
   labName,
   facultyName,
   departmentName,
   location,
   selfAuditStar,
   proposedStar,
   discrepancyCount,
}) => {
   const { t } = useTranslation();

   if (!isOpen) return null;

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      await onConfirm();
   };

   return (
      <div
         className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
         onClick={onClose}
      >
         <div
            className="w-full max-w-xl bg-white rounded-2xl p-6 shadow-2xl relative flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Circular Alert / Question Icon Badge at the top */}
            <div className="h-16 w-16 bg-primary/10 text-primary rounded-full flex items-center justify-center shrink-0">
               <AlertCircle size={36} />
            </div>

            {/* Modal Title */}
            <h3 className="text-xl font-bold text-primary text-center">
               {t('star.verification.submit_verification_title', 'Submit Audit Verification?')}
            </h3>

            {/* Modal Content & Form */}
            <form onSubmit={handleSubmit} className="flex flex-col w-full flex-1 min-h-0 overflow-hidden">
               <div className="space-y-4 overflow-y-auto pr-1 flex-1 text-left py-1">
                  <div className="text-center text-sm text-secondary font-medium px-2">
                     <p>
                        {t(
                           'star.verification.confirm_submit_verification_question',
                           'Are you sure you want to submit your audit verification findings?'
                        )}
                     </p>
                  </div>

                  <div className="flex gap-3 w-full mt-4 pt-3 border-t border-light-gray shrink-0"></div>

                  {/* Laboratory Info Section */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary">
                        {t('star.common.lab_being_verified', 'Lab Being Verified')}
                     </label>
                     <div className="rounded-2xl border border-light-gray bg-field/70 p-3.5">
                        <div className="flex items-start gap-3">
                           <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                              <Building2 size={17} />
                           </div>
                           <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-sm font-bold text-primary truncate">
                                 {labName}
                              </p>
                              {(facultyName || departmentName || location) && (
                                 <p className="text-xs text-secondary leading-relaxed">
                                    {[facultyName, departmentName, location].filter(Boolean).join(' · ')}
                                 </p>
                              )}
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Informational Metrics Summary */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary">
                        {t('star.verification.audit_summary', 'Audit Summary')}
                     </label>

                     <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {/* Self-Audit Rating */}
                        <div className="p-3 rounded-2xl bg-field border border-light-gray/80 flex flex-col justify-between">
                           <span className="text-[11px] font-semibold text-secondary">
                              {t('star.common.self_audit_rating', 'Self-Audit Rating')}
                           </span>
                           <div className="flex items-center gap-1.5 mt-1.5">
                              <Star size={16} className="text-yellow fill-yellow shrink-0" />
                              <span className="text-lg font-black text-primary tabular-nums">
                                 {selfAuditStar.toFixed(2)}
                              </span>
                           </div>
                        </div>

                        {/* Auditor-Verified Rating */}
                        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex flex-col justify-between">
                           <span className="text-[11px] font-bold text-amber-900">
                              {t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}
                           </span>
                           <div className="flex items-center gap-1.5 mt-1.5">
                              <Star size={16} className="text-yellow fill-yellow shrink-0" />
                              <span className="text-lg font-black text-amber-950 tabular-nums">
                                 {proposedStar.toFixed(2)}
                              </span>
                           </div>
                        </div>

                        {/* Discrepancies / Differs from self-audit */}
                        <div className="p-3 rounded-2xl bg-field border border-light-gray/80 flex flex-col justify-between">
                           <span className="text-[11px] font-semibold text-secondary">
                              {t('star.verification.differs_from_self_audit', 'Differs from self-audit')}
                           </span>
                           <div className="flex items-center gap-1.5 mt-1.5">
                              <span className="text-lg font-black text-primary tabular-nums">
                                 {discrepancyCount}
                              </span>
                              <span className="text-xs font-bold text-secondary">
                                 {t('star.common.items', 'Items')}
                              </span>
                           </div>
                        </div>
                     </div>
                  </div>

               </div>

               <div className="flex gap-3 w-full mt-4 pt-3 border-t border-light-gray shrink-0"></div>

               {/* Modal Actions Footer */}
               <div className="flex gap-3 w-full mt-4 shrink-0">
                  <button
                     type="button"
                     onClick={onClose}
                     disabled={isSubmitting}
                     className="flex-1 py-2.5 border border-light-gray text-secondary hover:text-primary hover:bg-light-gray font-bold rounded-xl text-sm cursor-pointer transition active:scale-95 disabled:opacity-50"
                  >
                     {t('common.cancel', 'Cancel')}
                  </button>
                  <button
                     type="submit"
                     disabled={isSubmitting}
                     className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center"
                  >
                     {isSubmitting ? (
                        <>
                           <Loader2 size={16} className="animate-spin mr-2" />
                           <span>{t('common.submitting', 'Submitting...')}</span>
                        </>
                     ) : (
                        <span>{t('star.verification.confirm_submit_verification_btn', 'Yes, Submit Audit Verification')}</span>
                     )}
                  </button>
               </div>
            </form>
         </div>
      </div>
   );
};

export default SubmitVerificationModal;
