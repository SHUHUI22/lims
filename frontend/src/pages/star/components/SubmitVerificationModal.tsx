import { useTranslation } from 'react-i18next';
import { Building2, Star } from 'lucide-react';
import ConfirmModal from '../../../components/ConfirmModal';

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

/** Confirmation before submitting the audit verification, with the lab and rating summary. */
export function SubmitVerificationModal({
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
}: SubmitVerificationModalProps) {
   const { t } = useTranslation();

   return (
      <ConfirmModal
         open={isOpen}
         size="wide"
         variant="primary"
         title={t('star.verification.submit_verification_title')}
         message={
            <div className="space-y-4 text-left py-1">
               <p className="text-center">{t('star.verification.confirm_submit_verification_question')}</p>

               <hr className="mt-4 mb-3 border-light-gray shrink-0" />

               {/* Laboratory Info Section */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('star.common.lab_being_verified')}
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
                     {t('star.verification.audit_summary')}
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                     {/* Self-Audit Rating */}
                     <div className="p-3 rounded-2xl bg-field border border-light-gray/80 flex flex-col justify-between">
                        <span className="text-[11px] font-semibold text-secondary">
                           {t('star.common.self_audit_rating')}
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
                           {t('star.common.auditor_verified_rating')}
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
                           {t('star.verification.differs_from_self_audit')}
                        </span>
                        <div className="flex items-center gap-1.5 mt-1.5">
                           <span className="text-lg font-black text-primary tabular-nums">
                              {discrepancyCount}
                           </span>
                           <span className="text-xs font-bold text-secondary">
                              {t('star.common.items')}
                           </span>
                        </div>
                     </div>
                  </div>
               </div>
            </div>
         }
         confirmLabel={t('star.verification.confirm_submit_verification_btn')}
         loading={isSubmitting}
         onConfirm={() => void onConfirm()}
         onCancel={onClose}
      />
   );
}

export default SubmitVerificationModal;
