import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Building2,
   Star,
   CheckCircle2,
   XCircle,
   Loader2,
   AlertCircle,
} from 'lucide-react';

export type VerificationRecommendation = 'PROCEED_TO_COMMITTEE' | 'RETURN_TO_LAB';

interface SubmitVerificationModalProps {
   isOpen: boolean;
   onClose: () => void;
   onConfirm: (recommendation: VerificationRecommendation, returnReason?: string) => Promise<void>;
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
   const [recommendation, setRecommendation] = useState<VerificationRecommendation | null>(null);
   const [returnReason, setReturnReason] = useState<string>('');

   // Reset state whenever modal is opened
   useEffect(() => {
      if (isOpen) {
         setRecommendation(null);
         setReturnReason('');
      }
   }, [isOpen]);

   if (!isOpen) return null;

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!recommendation) return;
      if (recommendation === 'RETURN_TO_LAB' && !returnReason.trim()) return;

      await onConfirm(recommendation, recommendation === 'RETURN_TO_LAB' ? returnReason.trim() : undefined);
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
            {/* Circular Alert / Question Icon Badge at the top (matches ConfirmModal) */}
            <div className="h-16 w-16 bg-primary/10 text-primary rounded-full flex items-center justify-center shrink-0">
               <AlertCircle size={36} />
            </div>

            {/* Modal Title (matches ConfirmModal style) */}
            <h3 className="text-xl font-bold text-primary text-center">
               {t('star_submit_verification_title', 'Submit Audit Verification?')}
            </h3>

            {/* Modal Content & Form */}
            <form onSubmit={handleSubmit} className="flex flex-col w-full flex-1 min-h-0 overflow-hidden">
               <div className="space-y-4 overflow-y-auto pr-1 flex-1 text-left py-1">
                  {/* Laboratory Info Section */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary">
                        {t('star_lab_being_verified', 'Lab Being Verified')}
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

                  {/* 1. Informational Metrics Summary */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary">
                        {t('star_audit_summary', 'Audit Summary')}
                     </label>

                     <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {/* Self-Audit Rating */}
                        <div className="p-3 rounded-2xl bg-field border border-light-gray/80 flex flex-col justify-between">
                           <span className="text-[11px] font-semibold text-secondary">
                              {t('star_self_audit_rating', 'Self-Audit Rating')}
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
                              {t('star_proposed_star', 'Auditor-Verified Rating')}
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
                              {t('star_differs_from_self_audit', 'Differs from self-audit')}
                           </span>
                           <div className="flex items-center gap-1.5 mt-1.5">
                              <span className="text-lg font-black text-primary tabular-nums">
                                 {discrepancyCount}
                              </span>
                              <span className="text-xs font-bold text-secondary">
                                 {t('items', 'Items')}
                              </span>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* 2. Explicit Recommendation Selection */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                        <span>{t('star_your_recommendation', 'Your Recommendation')}</span>
                        <span className="text-red">*</span>
                     </label>

                     <div className="space-y-2.5">
                        {/* Option 1: Proceed to committee */}
                        <div
                           className={`p-3.5 rounded-2xl border-2 transition cursor-pointer ${
                              recommendation === 'PROCEED_TO_COMMITTEE'
                                 ? 'border-green bg-green/5 shadow-xs'
                                 : 'border-light-gray bg-white hover:bg-slate-50/70'
                           }`}
                           onClick={() => {
                              setRecommendation('PROCEED_TO_COMMITTEE');
                           }}
                        >
                           <div className="flex items-start gap-3">
                              <input
                                 type="radio"
                                 name="auditor_recommendation"
                                 value="PROCEED_TO_COMMITTEE"
                                 checked={recommendation === 'PROCEED_TO_COMMITTEE'}
                                 onChange={() => {
                                    setRecommendation('PROCEED_TO_COMMITTEE');
                                 }}
                                 required
                                 className="mt-1 h-4 w-4 text-green focus:ring-green shrink-0 cursor-pointer"
                              />
                              <div className="flex-1 space-y-1">
                                 <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-bold text-primary">
                                       {t('star_rec_proceed_title', 'Proceed to committee')}
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-light-green text-green border border-green/20">
                                       <CheckCircle2 size={10} />
                                       <span>{t('star_rec_verified_tag', 'Verified')}</span>
                                    </span>
                                 </div>
                                 <p className="text-xs text-secondary leading-relaxed">
                                    {t(
                                       'star_rec_proceed_desc',
                                       'The lab meets the requirements. RFaC compiles the report and forwards your proposed star to the committee for decision.'
                                    )}
                                 </p>
                              </div>
                           </div>
                        </div>

                        {/* Option 2: Re-audit required */}
                        <div
                           className={`p-3.5 rounded-2xl border-2 transition cursor-pointer flex flex-col gap-2.5 ${
                              recommendation === 'RETURN_TO_LAB'
                                 ? 'border-red bg-red/5 shadow-xs'
                                 : 'border-light-gray bg-white hover:bg-slate-50/70'
                           }`}
                           onClick={() => {
                              if (recommendation !== 'RETURN_TO_LAB') {
                                 setRecommendation('RETURN_TO_LAB');
                              }
                           }}
                        >
                           <div className="flex items-start gap-3">
                              <input
                                 type="radio"
                                 name="auditor_recommendation"
                                 value="RETURN_TO_LAB"
                                 checked={recommendation === 'RETURN_TO_LAB'}
                                 onChange={() => {
                                    setRecommendation('RETURN_TO_LAB');
                                 }}
                                 required
                                 className="mt-1 h-4 w-4 text-red focus:ring-red shrink-0 cursor-pointer"
                              />
                              <div className="flex-1 space-y-1">
                                 <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-bold text-primary">
                                       {t('star_rec_return_title', 'Re-audit required')}
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-light-red text-red border border-red/20">
                                       <XCircle size={10} />
                                       <span>{t('star_rec_failed_tag', 'Failed')}</span>
                                    </span>
                                 </div>
                                 <p className="text-xs text-secondary leading-relaxed">
                                    {t(
                                       'star_rec_return_desc',
                                       'The lab does not meet the requirements and must redo the SC check and self-audit.'
                                    )}
                                 </p>
                              </div>
                           </div>

                           {/* Reason field placed inside the radio container when selected */}
                           {recommendation === 'RETURN_TO_LAB' && (
                              <div
                                 className="pl-7 pt-1 animate-in fade-in slide-in-from-top-1 duration-150"
                                 onClick={(e) => e.stopPropagation()}
                              >
                                 <textarea
                                    rows={3}
                                    value={returnReason}
                                    onChange={(e) => setReturnReason(e.target.value)}
                                    placeholder={t(
                                       'star_return_reason_placeholder',
                                       'Reason for re-audit (required)'
                                    )}
                                    required
                                    className="w-full rounded-xl border border-light-gray focus:border-primary bg-white p-3 text-xs text-primary focus:outline-none transition resize-none"
                                    autoFocus
                                 />
                              </div>
                           )}
                        </div>
                     </div>
                  </div>
               </div>

               {/* Modal Actions Footer (matches ConfirmModal buttons) */}
               <div className="flex gap-3 w-full mt-4 pt-3 border-t border-light-gray shrink-0">
                  <button
                     type="button"
                     onClick={onClose}
                     disabled={isSubmitting}
                     className="flex-1 py-2.5 border border-light-gray text-secondary hover:text-primary hover:bg-light-gray font-bold rounded-xl text-sm cursor-pointer transition active:scale-95 disabled:opacity-50"
                  >
                     {t('cancel', 'Cancel')}
                  </button>
                  <button
                     type="submit"
                     disabled={isSubmitting}
                     className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center"
                  >
                     {isSubmitting ? (
                        <>
                           <Loader2 size={16} className="animate-spin mr-2" />
                           <span>{t('submitting', 'Submitting...')}</span>
                        </>
                     ) : (
                        <span>{t('star_confirm_submit_verification_btn', 'Yes, Submit Audit Verification')}</span>
                     )}
                  </button>
               </div>
            </form>
         </div>
      </div>
   );
};

export default SubmitVerificationModal;
