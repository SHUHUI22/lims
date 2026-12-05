import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Building2,
   RotateCcw,
   Loader2,
   AlertTriangle,
} from 'lucide-react';

interface RequestReauditModalProps {
   isOpen: boolean;
   onClose: () => void;
   onConfirm: (reason: string) => Promise<void>;
   isSubmitting: boolean;
   labName: string;
   facultyName?: string;
   departmentName?: string;
   location?: string;
   currentAttempt?: number;
   currentStage?: string;
}

export const RequestReauditModal: React.FC<RequestReauditModalProps> = ({
   isOpen,
   onClose,
   onConfirm,
   isSubmitting,
   labName,
   facultyName,
   departmentName,
   location,
}) => {
   const { t } = useTranslation();
   const [reason, setReason] = useState('');

   useEffect(() => {
      if (isOpen) {
         setReason('');
      }
   }, [isOpen]);

   if (!isOpen) return null;

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!reason.trim()) return;
      await onConfirm(reason.trim());
   };

   return (
      <div
         className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
         onClick={onClose}
      >
         <div
            className="w-full max-w-lg bg-white rounded-2xl p-6 shadow-2xl relative flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Top Warning Icon Badge */}
            <div className="h-16 w-16 bg-light-red text-red rounded-full flex items-center justify-center shrink-0 border border-red/20 shadow-xs">
               <RotateCcw size={32} />
            </div>

            {/* Modal Title */}
            <div className="text-center">
               <h3 className="text-xl font-bold text-primary">
                  {t('star.request_reaudit_modal_title', 'Request Re-Audit')}
               </h3>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex flex-col w-full flex-1 min-h-0 space-y-4">
               {/* Laboratory & Cycle Context Card (matching SubmitVerificationModal) */}
               <div className="rounded-2xl border border-light-gray bg-field/70 p-3.5 w-full">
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

               {/* Impact Warning Notice */}
               <div className="rounded-2xl border border-red/20 bg-light-red/40 p-3.5 flex items-start gap-2.5 text-xs leading-relaxed">
                  <AlertTriangle size={16} className="text-red shrink-0 mt-0.5" />
                  <p className="text-red font-medium leading-relaxed text-xs">
                     {t(
                        'star.reaudit_impact_desc',
                        'This will archive the current audit record and restart the audit process from Stage 1: Safety Compliance.'
                     )}
                  </p>
               </div>

               {/* Reason Textarea (Styled as in Add Survey Question modal) */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                     <span>{t('star.reaudit_reason_label', 'Reason for Re-Audit')}</span>
                     <span className="text-red">*</span>
                  </label>
                  <textarea
                     rows={3}
                     value={reason}
                     onChange={(e) => setReason(e.target.value)}
                     placeholder={t(
                        'star.reaudit_reason_placeholder',
                        'Specify the reason for requiring a re-audit...'
                     )}
                     required
                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                     autoFocus
                  />
               </div>

               {/* Modal Actions Footer */}
               <div className="flex gap-3 w-full pt-2 shrink-0">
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
                     disabled={isSubmitting || !reason.trim()}
                     className="flex-1 py-2.5 bg-red text-white hover:bg-red/90 font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                     {isSubmitting ? (
                        <>
                           <Loader2 size={16} className="animate-spin" />
                           <span>{t('common.submitting', 'Submitting...')}</span>
                        </>
                     ) : (
                        <span>{t('star.confirm_request_reaudit_btn', 'Request Re-Audit')}</span>
                     )}
                  </button>
               </div>
            </form>
         </div>
      </div>
   );
};

export default RequestReauditModal;
