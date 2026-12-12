import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FIELD_LABEL_CLASS, TEXTAREA_CLASS } from '../../../utils/formStyles';
import { AlertTriangle } from 'lucide-react';
import FormModal from '../../../components/FormModal';
import { LabInfoCard } from './LabInfoCard';

interface RequestReauditModalProps {
   isOpen: boolean;
   onClose: () => void;
   onConfirm: (reason: string) => Promise<void>;
   isSubmitting: boolean;
   labName: string;
   facultyName?: string;
   departmentName?: string;
   location?: string;
}

/** Asks for the reason before sending the lab back for a re-audit. */
export function RequestReauditModal({
   isOpen,
   onClose,
   onConfirm,
   isSubmitting,
   labName,
   facultyName,
   departmentName,
   location,
}: RequestReauditModalProps) {
   const { t } = useTranslation();
   const [reason, setReason] = useState('');

   useEffect(() => {
      if (isOpen) setReason('');
   }, [isOpen]);

   return (
      <FormModal
         open={isOpen}
         title={t('star.reaudit.request_reaudit_title')}
         variant="danger"
         submitLabel={t('star.reaudit.request_reaudit_btn')}
         loading={isSubmitting}
         onSubmit={() => void onConfirm(reason)}
         onClose={onClose}
      >
         <LabInfoCard
            labName={labName}
            facultyName={facultyName}
            departmentName={departmentName}
            location={location}
         />

         {/* Impact Warning Notice */}
         <div className="rounded-2xl border border-red/20 bg-light-red/40 p-3.5 flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-red shrink-0 mt-0.5" />
            <p className="text-red font-medium leading-relaxed text-xs">{t('star.reaudit.impact_desc')}</p>
         </div>

         <div className="flex flex-col gap-2">
            <label className={FIELD_LABEL_CLASS}>
               {t('star.reaudit.reason_label')} <span className="text-red">*</span>
            </label>
            <textarea
               rows={3}
               value={reason}
               onChange={(e) => setReason(e.target.value)}
               placeholder={t('star.reaudit.reason_placeholder')}
               required
               autoFocus
               className={TEXTAREA_CLASS}
            />
         </div>
      </FormModal>
   );
}

export default RequestReauditModal;
