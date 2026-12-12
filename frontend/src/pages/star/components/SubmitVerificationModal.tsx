import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import ConfirmModal from '../../../components/ConfirmModal';
import { LabInfoCard } from './LabInfoCard';
import { FIELD_LABEL_CLASS } from '../../../utils/formStyles';

interface SubmitVerificationModalProps {
   isOpen: boolean;
   onClose: () => void;
   onConfirm: () => void;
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

               <hr className="border-light-gray" />

               {/* Laboratory Info Section */}
               <div className="flex flex-col gap-2">
                  <p className={FIELD_LABEL_CLASS}>
                     {t('star.common.lab_being_verified')}
                  </p>
                  <LabInfoCard
                     labName={labName}
                     facultyName={facultyName}
                     departmentName={departmentName}
                     location={location}
                  />
               </div>

               {/* Informational Metrics Summary */}
               <div className="flex flex-col gap-2">
                  <p className={FIELD_LABEL_CLASS}>
                     {t('star.verification.audit_summary')}
                  </p>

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
         onConfirm={onConfirm}
         onCancel={onClose}
      />
   );
}

export default SubmitVerificationModal;
