import React, { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Building2,
   Search,
   Check,
   AlertCircle,
   Loader2,
   ShieldCheck,
   ChevronDown,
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
   onAssigned,
}) => {
   const { t } = useTranslation();

   const [loading, setLoading] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [errorMsg, setErrorMsg] = useState('');
   const [auditors, setAuditors] = useState<EligibleAuditor[]>([]);
   const [selectedAuditorId, setSelectedAuditorId] = useState<string>('');
   const [searchQuery, setSearchQuery] = useState('');
   const [isDropdownOpen, setIsDropdownOpen] = useState(false);

   useEffect(() => {
      if (!isOpen || !labId) return;

      const loadAuditors = async () => {
         try {
            setLoading(true);
            setErrorMsg('');
            const res = await getEligibleCrossPtjAuditors(labId);
            setAuditors(res.data?.auditors || []);
            if (currentAssignedAuditorId) {
               setSelectedAuditorId(currentAssignedAuditorId);
            } else {
               setSelectedAuditorId('');
            }
         } catch (err: any) {
            console.error('Failed to load eligible cross-PTj auditors:', err);
            setErrorMsg(
               err.response?.data?.message || 'Failed to load eligible cross-PTj auditors.'
            );
         } finally {
            setLoading(false);
         }
      };

      void loadAuditors();
   }, [isOpen, labId, currentAssignedAuditorId]);

   const filteredAuditors = useMemo(() => {
      if (!searchQuery.trim()) return auditors;
      const q = searchQuery.toLowerCase();
      return auditors.filter(
         (a) =>
            a.full_name.toLowerCase().includes(q) ||
            a.email.toLowerCase().includes(q) ||
            a.faculty_name.toLowerCase().includes(q)
      );
   }, [auditors, searchQuery]);

   const selectedAuditor = useMemo(() => {
      return auditors.find((a) => a.user_id === selectedAuditorId) || null;
   }, [auditors, selectedAuditorId]);

   const isUnassigning = Boolean(currentAssignedAuditorId && !selectedAuditorId);
   const canSubmit = Boolean(selectedAuditorId || isUnassigning);

   const handleSubmit = async () => {
      if (!selectedAuditorId && !currentAssignedAuditorId) {
         setErrorMsg(t('star_select_auditor_error', 'Please select an auditor to assign.'));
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
         setErrorMsg(
            err.response?.data?.message || 'Failed to assign cross-PTj auditor. Please try again.'
         );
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
            className="bg-white rounded-2xl w-full max-w-xl min-h-[500px] shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Modal Header */}
            <div className="p-5 border-b border-light-gray bg-field shrink-0">
               <h3 className="text-2xl font-semibold text-primary">
                  {t('star_assign_auditor_modal_title', 'Assign Auditor')}
               </h3>
               <p className="text-xs text-secondary mt-1">
                  {t(
                     'star_assign_auditor_modal_subtitle',
                     'Appoint an auditor from a different faculty to conduct verification'
                  )}
               </p>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
               {/* Laboratory Info Section */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary">
                     {t('star_lab_being_verified', 'Lab Being Verified')}
                  </label>
                  <div className="rounded-2xl border border-light-gray bg-field/70 p-4">
                     <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                           <Building2 size={17} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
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

               {/* Error Alert */}
               {errorMsg && (
                  <div className="rounded-2xl border border-red/20 bg-light-red/30 p-3.5 flex items-start gap-2.5 text-xs text-red">
                     <AlertCircle size={16} className="shrink-0 mt-0.5" />
                     <p className="font-semibold">{errorMsg}</p>
                  </div>
               )}

               {/* Auditor Selection Field */}
               <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                     <span>{t('star_select_appointed_auditor', 'Appointed Auditor')}</span>
                     <span className="text-red">*</span>
                  </label>

                  {loading ? (
                     <div className="rounded-2xl border border-light-gray bg-field p-8 flex flex-col items-center justify-center gap-2 text-secondary">
                        <Loader2 size={22} className="animate-spin text-teal" />
                        <span className="text-xs font-medium">
                           {t('star_loading_auditors', 'Loading eligible auditors...')}
                        </span>
                     </div>
                  ) : auditors.length === 0 ? (
                     <div className="rounded-2xl border border-yellow/30 bg-light-yellow/30 p-4 text-center">
                        <p className="text-xs font-bold text-primary">
                           {t('star_no_auditors_found', '⚠️ No eligible cross-faculty auditors found')}
                        </p>
                     </div>
                  ) : (
                     <div className="relative">
                        {/* Custom Select Trigger showing full profile with badge & email */}
                        <div
                           onClick={() => setIsDropdownOpen((prev) => !prev)}
                           className="w-full text-left rounded-2xl border border-light-gray bg-white px-4 py-3 text-xs flex items-center justify-between gap-2 hover:border-teal/50 focus:border-teal focus:ring-2 focus:ring-teal/20 transition cursor-pointer"
                        >
                           {selectedAuditor ? (
                              <div className="min-w-0 flex-1">
                                 <div className="flex items-center gap-2">
                                    <span className="font-bold text-primary truncate">
                                       {selectedAuditor.full_name}
                                    </span>
                                    <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal/10 text-teal border border-teal/20">
                                       {selectedAuditor.faculty_name}
                                    </span>
                                 </div>
                                 <p className="text-[11px] font-medium text-secondary truncate mt-0.5">
                                    Email: {selectedAuditor.email}
                                 </p>
                              </div>
                           ) : (
                              <span className="text-secondary/70 font-medium flex-1">
                                 {t('star_choose_auditor_placeholder', 'Choose an auditor')}
                              </span>
                           )}
                           <div className="flex items-center gap-1.5 shrink-0">
                              {selectedAuditor && (
                                 <button
                                    type="button"
                                    onClick={(e) => {
                                       e.stopPropagation();
                                       setSelectedAuditorId('');
                                       setErrorMsg('');
                                    }}
                                    className="p-1 rounded-full text-secondary hover:text-red hover:bg-light-red/40 transition cursor-pointer"
                                    title={t('star_deselect_auditor', 'Deselect Auditor')}
                                 >
                                    <X size={14} />
                                 </button>
                              )}
                              <ChevronDown
                                 size={16}
                                 className={`text-secondary transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
                              />
                           </div>
                        </div>

                        {/* Dropdown Menu */}
                        {isDropdownOpen && (
                           <div className="absolute top-full left-0 right-0 mt-2 z-20 rounded-2xl border border-light-gray bg-white shadow-xl overflow-hidden animate-dropdown-fade-in max-h-64 flex flex-col">
                              {/* Search Box */}
                              <div className="p-2.5 border-b border-light-gray bg-field">
                                 <div className="relative">
                                    <Search
                                       size={14}
                                       className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                                    />
                                    <input
                                       type="text"
                                       placeholder={t('search', 'Search...')}
                                       value={searchQuery}
                                       onChange={(e) => setSearchQuery(e.target.value)}
                                       className="w-full pl-8 pr-3 py-1.5 text-xs bg-white rounded-xl border border-light-gray focus:outline-none focus:border-teal"
                                       autoFocus
                                    />
                                 </div>
                              </div>

                              {/* Options List */}
                              <div className="overflow-y-auto flex-1 p-1 space-y-0.5">
                                 {filteredAuditors.map((auditor) => {
                                    const isSelected = auditor.user_id === selectedAuditorId;
                                    return (
                                       <div
                                          key={auditor.user_id}
                                          onClick={(e) => {
                                             e.preventDefault();
                                             e.stopPropagation();
                                             if (isSelected) {
                                                setSelectedAuditorId('');
                                             } else {
                                                setSelectedAuditorId(auditor.user_id);
                                             }
                                             setIsDropdownOpen(false);
                                             setErrorMsg('');
                                          }}
                                          className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs flex items-center justify-between transition cursor-pointer ${
                                             isSelected
                                                ? 'bg-teal/10 text-primary font-bold'
                                                : 'hover:bg-field text-secondary hover:text-primary'
                                          }`}
                                       >
                                          <div className="min-w-0 pr-2">
                                             <div className="flex items-center gap-2">
                                                <span className="font-bold text-primary truncate">
                                                   {auditor.full_name}
                                                </span>
                                                <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-field text-secondary border border-light-gray">
                                                   {auditor.faculty_name}
                                                </span>
                                             </div>
                                             <p className="text-[11px] font-medium text-secondary truncate mt-0.5">
                                                Email: {auditor.email}
                                             </p>
                                          </div>
                                          {isSelected && (
                                             <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal bg-white px-2 py-0.5 rounded-md border border-teal/20 shadow-2xs">
                                                <Check size={12} />
                                                <span>Selected</span>
                                             </span>
                                          )}
                                       </div>
                                    );
                                 })}
                                 {filteredAuditors.length === 0 && (
                                    <div className="p-4 text-center text-xs text-secondary font-medium">
                                       {t('no_results_found', 'No matching auditors found.')}
                                    </div>
                                 )}
                              </div>
                           </div>
                        )}
                     </div>
                  )}

                  {/* Filter Note */}
                  <p className="text-[11px] font-medium text-secondary/80 flex items-center gap-1.5 mt-1">
                     <ShieldCheck size={13} className="text-teal shrink-0" />
                     <span>
                        {t('star_filtered_automatically', 'Filtered automatically: Showing eligible auditors outside')}{' '}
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
                  {t('cancel', 'Cancel')}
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
                        <span>{isUnassigning ? t('star_unassigning', 'Unassigning...') : t('star_assigning', 'Assigning...')}</span>
                     </>
                  ) : isUnassigning ? (
                     <span>{t('star_unassign_auditor', 'Unassign Auditor')}</span>
                  ) : currentAssignedAuditorId ? (
                     <span>{t('star_update_auditor', 'Update Auditor')}</span>
                  ) : (
                     <span>{t('star_assign_auditor', 'Assign Auditor')}</span>
                  )}
               </button>
            </div>
         </div>
      </div>
   );
};

export default AssignAuditorModal;
