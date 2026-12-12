import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FIELD_LABEL_CLASS } from '../../../utils/formStyles';
import PersonSearch from '../../../components/PersonSearch';
import LoadingState from '../../../components/LoadingState';
import FormModal from '../../../components/FormModal';
import InlineError from '../../../components/InlineError';
import { LabInfoCard } from './LabInfoCard';
import { apiErrorMessage } from '../../../utils/apiMessage';
import { useErrorPopup } from '../../../hooks/useErrorPopup';
import { CheckCircle2, AlertCircle, AlertTriangle, ShieldCheck } from 'lucide-react';
import {
   getEligibleCrossPtjAuditors,
   assignVerificationAuditor,
   type EligibleAuditor,
   type VerificationAuditInfo,
} from '../../../services/star';

interface AssignAuditorModalProps {
   isOpen: boolean;
   onClose: () => void;
   labId: string;
   labName: string;
   facultyName: string;
   departmentName?: string;
   location?: string;
   currentAssignedAuditorId?: string | null;
   currentAssignedAuditor?: {
      user_id: string;
      full_name: string;
      email: string;
      faculty_name?: string;
      department_name?: string;
   } | null;
   onAssigned: (verificationAudit: VerificationAuditInfo | null) => void;
}

export const AssignAuditorModal: React.FC<AssignAuditorModalProps> = ({
   isOpen,
   onClose,
   labId,
   labName,
   facultyName,
   departmentName,
   location,
   currentAssignedAuditorId,
   currentAssignedAuditor,
   onAssigned,
}) => {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();

   const [loading, setLoading] = useState(true);
   const [submitting, setSubmitting] = useState(false);
   const [errorMsg, setErrorMsg] = useState('');
   const [reloadKey, setReloadKey] = useState(0);
   const [auditors, setAuditors] = useState<EligibleAuditor[]>([]);
   const [selectedAuditorId, setSelectedAuditorId] = useState<string>('');
   const [searchQuery, setSearchQuery] = useState('');
   const [isDropdownOpen, setIsDropdownOpen] = useState(false);
   const [answeredCount, setAnsweredCount] = useState<number>(0);
   const [isSubmitted, setIsSubmitted] = useState<boolean>(false);

   const inputRef = useRef<HTMLInputElement>(null);

   useEffect(() => {
      if (!isOpen || !labId) return;

      const loadAuditors = async () => {
         try {
            setLoading(true);
            setErrorMsg('');
            const res = await getEligibleCrossPtjAuditors(labId);
            setAuditors(res.data?.auditors || []);
            setAnsweredCount(res.data?.answered_count || 0);
            setIsSubmitted(Boolean(res.data?.is_submitted));
            if (currentAssignedAuditorId) {
               setSelectedAuditorId(currentAssignedAuditorId);
            } else {
               setSelectedAuditorId('');
            }
         } catch (err: any) {
            console.error('Failed to load eligible cross-PTj auditors:', err);
            setErrorMsg(
               apiErrorMessage(err, 'star.verification.load_eligible_auditors_failed')
            );
         } finally {
            setLoading(false);
         }
      };

      void loadAuditors();
   }, [isOpen, labId, currentAssignedAuditorId, reloadKey]);


   const filteredAuditors = useMemo(() => {
      if (!searchQuery.trim()) return auditors;
      const q = searchQuery.toLowerCase().trim();
      return auditors.filter(
         (a) =>
            a.full_name.toLowerCase().includes(q) ||
            a.email.toLowerCase().includes(q) ||
            a.faculty_name.toLowerCase().includes(q) ||
            (a.department_name && a.department_name.toLowerCase().includes(q))
      );
   }, [auditors, searchQuery]);

   const selectedAuditor = useMemo(() => {
      if (!selectedAuditorId) return null;
      const found = auditors.find((a) => a.user_id === selectedAuditorId);
      if (found) return found;
      if (currentAssignedAuditor && currentAssignedAuditor.user_id === selectedAuditorId) {
         return {
            user_id: currentAssignedAuditor.user_id,
            full_name: currentAssignedAuditor.full_name,
            email: currentAssignedAuditor.email,
            faculty_name: currentAssignedAuditor.faculty_name || '',
            department_name: currentAssignedAuditor.department_name || '',
         };
      }
      return null;
   }, [auditors, selectedAuditorId, currentAssignedAuditor]);

   const isChangingAuditor = Boolean(
      currentAssignedAuditorId &&
      selectedAuditorId &&
      selectedAuditorId !== currentAssignedAuditorId
   );
   const isUnassigning = Boolean(currentAssignedAuditorId && !selectedAuditorId);
   const willResetDraft = answeredCount > 0 && (isChangingAuditor || isUnassigning);
   const canSubmit = Boolean((selectedAuditorId || isUnassigning) && !isSubmitted);

   const handleSelectAuditor = (auditor: EligibleAuditor) => {
      setSelectedAuditorId(auditor.user_id);
      setSearchQuery('');
      setIsDropdownOpen(false);
      setErrorMsg('');
   };

   const handleClearAuditor = () => {
      setSelectedAuditorId('');
      setSearchQuery('');
      setIsDropdownOpen(true);
      setErrorMsg('');
      setTimeout(() => {
         inputRef.current?.focus();
      }, 50);
   };

   // The Assign button is disabled until an auditor is chosen and while verification is submitted (canSubmit)
   const handleSubmit = async () => {
      try {
         setSubmitting(true);
         setErrorMsg('');
         const res = await assignVerificationAuditor(labId, {
            auditor_user_id: selectedAuditorId ? selectedAuditorId : null,
         });
         onAssigned(res.data?.verification_audit ?? null);
         onClose();
      } catch (err: any) {
         console.error('Failed to assign auditor:', err);
         showActionError(err, 'common.save_failed', 'star.verification.assign_auditor_failed');
      } finally {
         setSubmitting(false);
      }
   };

   return (
      <FormModal
         open={isOpen}
         title={t('star.auditor.assign_auditor', 'Assign Auditor')}
         subtitle={t(
            'star.auditor.assign_auditor_modal_subtitle',
            'Appoint an auditor from a different faculty to conduct verification'
         )}
         size="2xl"
         className="min-h-[620px]"
         variant={isUnassigning ? 'danger' : 'primary'}
         submitLabel={
            isUnassigning
               ? t('star.auditor.unassign_auditor')
               : currentAssignedAuditorId
                  ? t('star.auditor.update_auditor')
                  : t('star.auditor.assign_auditor')
         }
         loading={submitting}
         submitDisabled={!canSubmit || loading}
         onSubmit={() => void handleSubmit()}
         onClose={onClose}
      >
         {/* Laboratory Info Section */}
         <div className="flex flex-col gap-2">
            <p className={FIELD_LABEL_CLASS}>
               {t('star.common.lab_being_verified', 'Lab Being Verified')}
            </p>
            <LabInfoCard
               labName={labName}
               facultyName={facultyName}
               departmentName={departmentName}
               location={location}
            />
         </div>

         {/* Submission Lock Notice */}
         {isSubmitted && (
            <div className="rounded-2xl border border-yellow/40 bg-light-yellow p-4 flex items-start gap-3 text-xs text-amber-900 font-medium">
               <AlertCircle size={18} className="text-yellow shrink-0 mt-0.5" />
               <p className="leading-relaxed">
                  {t(
                     'star.auditor.already_submitted_no_reassign',
                     'Verification has already been submitted to the Committee and cannot be re-assigned or unassigned.'
                  )}
               </p>
            </div>
         )}

         {/* Draft Reset Warning Notice when Auditor Changed/Unassigned */}
         {willResetDraft && !isSubmitted && (
            <div className="rounded-2xl border border-red/20 bg-light-red/40 p-3.5 flex items-start gap-2.5 text-xs leading-relaxed">
               <AlertTriangle size={16} className="text-red shrink-0 mt-0.5" />
               <p className="text-red font-medium leading-relaxed text-xs">
                  {isUnassigning
                     ? t(
                          'star.auditor.unassign_reset_warning',
                          'The current auditor has already started verification ({{count}} of 158 items answered). Unassigning will reset all in-progress draft responses.',
                          { count: answeredCount }
                       )
                     : t(
                          'star.auditor.reassign_reset_warning',
                          'The current auditor has already started verification ({{count}} of 158 items answered). Re-assigning will reset all in-progress draft responses so the new auditor can conduct a new verification.',
                          { count: answeredCount }
                       )}
               </p>
            </div>
         )}

         {/* Error Alert */}
         {errorPopup}
         {errorMsg && <InlineError message={errorMsg} onRetry={() => setReloadKey((k) => k + 1)} />}

         {/* Appointed Auditor Search & Selection */}
         <div className="flex flex-col gap-2">
            <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1`}>
               <span>{t('star.common.appointed_auditor', 'Appointed Auditor')}</span>
               <span className="text-red">*</span>
            </label>

            {loading ? (
               <LoadingState bare className="rounded-2xl border border-light-gray bg-field" />
            ) : auditors.length === 0 ? (
               <div className="rounded-2xl border border-yellow/30 bg-light-yellow/30 p-4 text-center">
                  <p className="text-xs font-bold text-primary">
                     {t('star.auditor.no_auditors_found', '⚠️ No eligible cross-faculty auditors found')}
                  </p>
                  <p className="text-xs text-secondary mt-1">
                     {t('star.auditor.no_auditors_desc', 'No lab administrators available from other faculties to serve as cross-faculty auditor.')}
                  </p>
               </div>
            ) : selectedAuditor ? (
               /* Confirmed Auditor Card (Exact same style as Academic Supervisor in apply credit form) */
               <div className="p-4 rounded-xl border border-light-green bg-light-green/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                     <div className="h-10 w-10 rounded-full bg-light-green text-green flex items-center justify-center shrink-0 border border-green/20 mt-0.5">
                        <CheckCircle2 size={20} className="text-green" />
                     </div>
                     <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-primary break-words leading-snug">
                           {selectedAuditor.full_name}
                        </div>
                        <div className="text-xs text-secondary mt-1 font-medium leading-relaxed break-words">
                           {selectedAuditor.faculty_name}
                           {selectedAuditor.department_name ? ` (${selectedAuditor.department_name})` : ''}
                        </div>
                        <div className="text-xs font-mono text-primary/80 mt-1 break-all">
                           {selectedAuditor.email}
                        </div>
                     </div>
                  </div>
                  <button
                     type="button"
                     onClick={handleClearAuditor}
                     className="text-xs font-bold text-secondary hover:text-red hover:bg-light-red/30 px-3 py-1.5 rounded-lg border border-light-gray transition cursor-pointer shrink-0 self-start sm:self-center"
                  >
                     {t('common.change', 'Change')}
                  </button>
               </div>
            ) : (
               /* Search Input & Dropdown */
               <PersonSearch
                  query={searchQuery}
                  onQueryChange={(query) => {
                     setSearchQuery(query);
                     if (errorMsg) setErrorMsg('');
                  }}
                  open={isDropdownOpen}
                  onOpenChange={setIsDropdownOpen}
                  options={filteredAuditors.map((auditor) => ({
                     key: auditor.user_id,
                     name: auditor.full_name,
                     details: auditor.department_name
                        ? `${auditor.faculty_name} • ${auditor.department_name}`
                        : auditor.faculty_name,
                     email: auditor.email,
                     data: auditor,
                  }))}
                  onSelect={handleSelectAuditor}
                  inputRef={inputRef}
                  placeholder={t(
                     'star.auditor.search_auditor_placeholder',
                     'Search auditor by name or email (e.g. Ahmad or ahmad@um.edu.my)...'
                  )}
                  emptyText={t('star.auditor.no_matching_auditor_found', 'No matching eligible auditor found')}
               />
            )}

            {/* Filter Note */}
            <p className="text-[11px] font-medium text-secondary/80 flex items-center gap-1.5 mt-1">
               <ShieldCheck size={13} className="text-teal shrink-0" />
               <span>
                  {t('star.auditor.filtered_automatically', 'Filtered automatically: Showing eligible lab administrators outside')}{' '}
                  <strong className="text-primary font-bold">{facultyName}</strong>.
               </span>
            </p>
         </div>
      </FormModal>
   );
};

export default AssignAuditorModal;
