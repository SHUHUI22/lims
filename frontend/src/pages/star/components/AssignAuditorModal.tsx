import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '../../../utils/apiMessage';
import { useErrorPopup } from '../../../hooks/useErrorPopup';
import {
   Building2,
   Search,
   CheckCircle2,
   AlertCircle,
   AlertTriangle,
   Loader2,
   ShieldCheck,
   X,
} from 'lucide-react';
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

   const [loading, setLoading] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [errorMsg, setErrorMsg] = useState('');
   const [auditors, setAuditors] = useState<EligibleAuditor[]>([]);
   const [selectedAuditorId, setSelectedAuditorId] = useState<string>('');
   const [searchQuery, setSearchQuery] = useState('');
   const [isDropdownOpen, setIsDropdownOpen] = useState(false);
   const [answeredCount, setAnsweredCount] = useState<number>(0);
   const [isSubmitted, setIsSubmitted] = useState<boolean>(false);

   const auditorDropdownRef = useRef<HTMLDivElement>(null);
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
   }, [isOpen, labId, currentAssignedAuditorId]);

   // Close dropdown when clicking outside
   useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
         if (
            auditorDropdownRef.current &&
            !auditorDropdownRef.current.contains(event.target as Node)
         ) {
            setIsDropdownOpen(false);
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
   }, []);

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

   const handleSubmit = async () => {
      if (!selectedAuditorId && !currentAssignedAuditorId) {
         setErrorMsg(t('star.auditor.select_auditor_error', 'Please select an auditor to assign.'));
         return;
      }
      if (isSubmitted) {
         setErrorMsg(
            t(
               'star.auditor.already_submitted_no_reassign',
               'Verification has already been submitted to the Committee and cannot be re-assigned or unassigned.'
            )
         );
         return;
      }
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

   if (!isOpen) return null;

   return (
      <div
         className="fixed inset-0 z-[100] flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
         onClick={onClose}
      >
         <div
            className="bg-white rounded-2xl w-full max-w-2xl min-h-[620px] shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Modal Header */}
            <div className="p-5 border-b border-light-gray bg-field shrink-0">
               <h3 className="text-2xl font-semibold text-primary">
                  {t('star.auditor.assign_auditor', 'Assign Auditor')}
               </h3>
               <p className="text-xs text-secondary mt-1">
                  {t(
                     'star.auditor.assign_auditor_modal_subtitle',
                     'Appoint an auditor from a different faculty to conduct verification'
                  )}
               </p>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 min-h-[460px]">
               {/* Laboratory Info Section */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('star.common.lab_being_verified', 'Lab Being Verified')}
                  </label>
                  <div className="rounded-2xl border border-light-gray bg-field/70 p-4">
                     <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                           <Building2 size={17} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                           <p className="text-sm font-bold text-primary break-words leading-snug">
                              {labName}
                           </p>
                           {(facultyName || departmentName || location) && (
                              <p className="text-xs text-secondary leading-relaxed break-words">
                                 {[facultyName, departmentName, location].filter(Boolean).join(' · ')}
                              </p>
                           )}
                        </div>
                     </div>
                  </div>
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
               {errorMsg && (
                  <div className="rounded-2xl border border-red/20 bg-light-red/30 p-3.5 flex items-start gap-2.5 text-xs text-red">
                     <AlertCircle size={16} className="shrink-0 mt-0.5" />
                     <p className="font-semibold">{errorMsg}</p>
                  </div>
               )}

               {/* Appointed Auditor Search & Selection */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                     <span>{t('star.common.appointed_auditor', 'Appointed Auditor')}</span>
                     <span className="text-red">*</span>
                  </label>

                  {loading ? (
                     <div className="rounded-2xl border border-light-gray bg-field p-8 flex flex-col items-center justify-center gap-2 text-secondary">
                        <Loader2 size={22} className="animate-spin text-teal" />
                        <span className="text-xs font-medium">
                           {t('star.auditor.loading_auditors', 'Loading eligible auditors...')}
                        </span>
                     </div>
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
                     <div className="p-4 rounded-xl border border-light-green bg-light-green/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-150">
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
                     /* Search Input & Dropdown (Exact same style as Academic Supervisor in apply credit form) */
                     <div ref={auditorDropdownRef} className="relative">
                        <div className="relative">
                           <Search
                              size={18}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                           />
                           <input
                              ref={inputRef}
                              type="text"
                              value={searchQuery}
                              onChange={(e) => {
                                 setSearchQuery(e.target.value);
                                 setIsDropdownOpen(true);
                                 if (errorMsg) setErrorMsg('');
                              }}
                              onFocus={() => {
                                 setIsDropdownOpen(true);
                              }}
                              placeholder={t(
                                 'star.auditor.search_auditor_placeholder',
                                 'Search auditor by name or email (e.g. Ahmad or ahmad@um.edu.my)...'
                              )}
                              className="w-full rounded-xl border border-light-gray bg-white pl-10 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                           {searchQuery && (
                              <button
                                 type="button"
                                 onClick={() => {
                                    setSearchQuery('');
                                    inputRef.current?.focus();
                                 }}
                                 className="absolute right-3.5 top-1/2 -translate-y-1/2 text-secondary hover:text-primary transition cursor-pointer"
                              >
                                 <X size={16} />
                              </button>
                           )}
                        </div>

                        {/* Dropdown Results */}
                        {isDropdownOpen && (
                           <div className="absolute z-20 mt-1.5 w-full bg-white rounded-xl border border-light-gray shadow-xl max-h-64 overflow-y-auto divide-y divide-light-gray animate-in fade-in duration-100">
                              {filteredAuditors.length > 0 ? (
                                 filteredAuditors.map((auditor) => (
                                    <button
                                       key={auditor.user_id}
                                       type="button"
                                       onClick={() => handleSelectAuditor(auditor)}
                                       className="w-full text-left p-3 hover:bg-slate-50 transition flex items-center justify-between gap-3 group cursor-pointer"
                                    >
                                       <div className="min-w-0 flex-1">
                                          <div className="text-sm font-bold text-primary group-hover:text-selected transition-colors break-words leading-snug">
                                             {auditor.full_name}
                                          </div>
                                          <div className="text-xs text-secondary mt-1 font-medium leading-relaxed break-words">
                                             {auditor.faculty_name}
                                             {auditor.department_name ? ` • ${auditor.department_name}` : ''}
                                          </div>
                                          <div className="text-xs font-mono text-primary/70 mt-1 break-all">
                                             {auditor.email}
                                          </div>
                                       </div>
                                       <span className="text-xs font-semibold text-primary group-hover:text-selected opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                          {t('common.select', 'Select')} &rarr;
                                       </span>
                                    </button>
                                 ))
                              ) : (
                                 <div className="p-4 text-center text-xs text-secondary font-medium">
                                    {t('star.auditor.no_matching_auditor_found', 'No matching eligible auditor found')}
                                 </div>
                              )}
                           </div>
                        )}
                     </div>
                  )}

                  {/* Filter Note */}
                  <p className="text-[11px] font-medium text-secondary/80 flex items-center gap-1.5 mt-1">
                     <ShieldCheck size={13} className="text-teal shrink-0" />
                     <span>
                        {t('star.auditor.filtered_automatically', 'Filtered automatically: Showing eligible lab administrators outside')}{' '}
                        <strong className="text-primary font-bold">{facultyName || 'target Faculty'}</strong>.
                     </span>
                  </p>
               </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-white">
               <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
               >
                  {t('common.cancel', 'Cancel')}
               </button>
               <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || !canSubmit || loading}
                  className={`px-4 py-2 text-white text-sm font-bold rounded-lg transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer shadow-xs ${
                     isUnassigning
                        ? 'bg-red hover:bg-red-max'
                        : 'bg-primary hover:bg-selected'
                  }`}
               >
                  {submitting ? (
                     <>
                        <Loader2 size={16} className="animate-spin mr-2" />
                        <span>{isUnassigning ? t('star.auditor.unassigning', 'Unassigning...') : t('star.auditor.assigning', 'Assigning...')}</span>
                     </>
                  ) : isUnassigning ? (
                     <span>{t('star.auditor.unassign_auditor', 'Unassign Auditor')}</span>
                  ) : currentAssignedAuditorId ? (
                     <span>{t('star.auditor.update_auditor', 'Update Auditor')}</span>
                  ) : (
                     <span>{t('star.auditor.assign_auditor', 'Assign Auditor')}</span>
                  )}
               </button>
            </div>
         </div>
      </div>
   );
};

export default AssignAuditorModal;
