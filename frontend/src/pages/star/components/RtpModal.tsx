import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
   AlertCircle,
   AlertTriangle,
   CheckCircle2,
   ExternalLink,
   Loader2,
   Paperclip,
   Search,
   ShieldCheck,
   Upload,
   X,
} from 'lucide-react';
import {
   type StarRtp,
   type LabStaffMember,
   getLabStaff,
   saveRtpPlan,
   completeRtp,
   uploadEvidenceFile,
   deleteEvidenceFile,
   verifyRtp,
   requestRtpRevision,
   resolveAssetUrl,
   parseEvidenceFile,
} from '../../../services/star';
import { formatDate as formatLocalizedDate } from '../../../utils/dateUtils';
import { useErrorPopup } from '../../../hooks/useErrorPopup';
import InlineError from '../../../components/InlineError';
import { getApiErrorText, type ErrorText } from '../../../utils/apiMessage';

interface RtpModalProps {
   isOpen: boolean;
   onClose: () => void;
   rtp: StarRtp | null;
   labId: string;
   statementCode?: string;
   statementText?: string;
   onRtpUpdated?: (updatedRtp: StarRtp) => void;
   isRfacReviewer?: boolean;
   readOnly?: boolean;
}

const formatAuditTimestamp = (dateStr?: string | null) => {
   if (!dateStr) return '';
   const d = new Date(dateStr);
   if (isNaN(d.getTime())) return '';
   let hours = d.getHours();
   const minutes = d.getMinutes().toString().padStart(2, '0');
   const ampm = hours >= 12 ? 'PM' : 'AM';
   hours = hours % 12 || 12;
   return `${formatLocalizedDate(d)}, ${hours}:${minutes} ${ampm}`;
};

export default function RtpModal({
   isOpen,
   onClose,
   rtp,
   labId,
   statementCode,
   statementText,
   onRtpUpdated,
   isRfacReviewer = false,
   readOnly = false,
}: RtpModalProps) {
   const { t, i18n } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();

   const [staffList, setStaffList] = useState<LabStaffMember[]>([]);
   const [loadingStaff, setLoadingStaff] = useState(false);
   const [staffError, setStaffError] = useState<ErrorText | null>(null);
   const [staffReloadKey, setStaffReloadKey] = useState(0);

   // Plan fields
   const [issueDesc, setIssueDesc] = useState('');
   const [correctiveAction, setCorrectiveAction] = useState('');
   const [responsibleUserId, setResponsibleUserId] = useState('');
   const [targetDate, setTargetDate] = useState('');

   // Completion fields
   const [completionDate, setCompletionDate] = useState('');
   const [fixEvidenceUrl, setFixEvidenceUrl] = useState('');
   const [fixEvidenceName, setFixEvidenceName] = useState('');
   const [completionRemark, setCompletionRemark] = useState('');

   // Verification fields
   const [verificationRemark, setVerificationRemark] = useState('');

   // State
   const [savingPlan, setSavingPlan] = useState(false);
   const [submittingFix, setSubmittingFix] = useState(false);
   const [verifying, setVerifying] = useState(false);
   const [requestingRevision, setRequestingRevision] = useState(false);
   const [rfacAction, setRfacAction] = useState<'verify' | 'revision' | null>(null);
   const [uploadingFix, setUploadingFix] = useState(false);
   const [errorMsg, setErrorMsg] = useState('');
   const [successMsg, setSuccessMsg] = useState('');

   const fixFileInputRef = useRef<HTMLInputElement | null>(null);
   const picDropdownRef = useRef<HTMLDivElement | null>(null);
   const picInputRef = useRef<HTMLInputElement | null>(null);

   const [picSearchQuery, setPicSearchQuery] = useState('');
   const [isPicDropdownOpen, setIsPicDropdownOpen] = useState(false);

   // Close PIC search dropdown when clicking outside
   useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
         if (
            picDropdownRef.current &&
            !picDropdownRef.current.contains(event.target as Node)
         ) {
            setIsPicDropdownOpen(false);
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
   }, []);

   // Load staff list
   useEffect(() => {
      if (isOpen && labId) {
         setLoadingStaff(true);
         setStaffError(null);
         getLabStaff(labId)
            .then((res) => setStaffList(res.data))
            .catch((err) => {
               console.error('Failed to load lab staff:', err);
               setStaffError(getApiErrorText(err, 'star.rtp.load_staff_failed'));
            })
            .finally(() => setLoadingStaff(false));
      }
   }, [isOpen, labId, staffReloadKey]);

   // Sync local state with current rtp
   useEffect(() => {
      if (rtp) {
         setIssueDesc(rtp.issue_description || '');
         setCorrectiveAction(rtp.corrective_action || '');
         setResponsibleUserId(rtp.responsible_user_id || '');
         setTargetDate(rtp.target_date ? rtp.target_date.split('T')[0] : '');

         setCompletionDate(rtp.completion_date ? rtp.completion_date.split('T')[0] : '');
         const parsedFix = parseEvidenceFile(rtp.fix_evidence_url);
         setFixEvidenceUrl(parsedFix?.url || '');
         setFixEvidenceName(parsedFix?.name || '');
         setCompletionRemark(rtp.completion_remark || '');
         setVerificationRemark(rtp.status === 'VERIFIED' ? rtp.verification_remark || '' : '');
         setErrorMsg('');
         setSuccessMsg('');
         setPicSearchQuery('');
         setIsPicDropdownOpen(false);
      }
   }, [rtp, isOpen]);

   if (!isOpen || !rtp) return null;

   const isVerified = rtp.status === 'VERIFIED';
   const isCompleted = rtp.status === 'COMPLETED';
   const isPlanSaved = Boolean(
      rtp.issue_description &&
      rtp.corrective_action &&
      rtp.responsible_user_id &&
      rtp.target_date
   );

   const currentUserId = localStorage.getItem('user_id') || '';

   // Selected PIC helper
   const selectedStaff =
      staffList.find((s) => s.user_id === responsibleUserId) ||
      (rtp.responsible_user &&
      (rtp.responsible_user.user_id === responsibleUserId ||
         rtp.responsible_user_id === responsibleUserId)
         ? {
              user_id: rtp.responsible_user.user_id,
              full_name: rtp.responsible_user.full_name,
              email: rtp.responsible_user.email,
           }
         : responsibleUserId && rtp.responsible_user_name
         ? {
              user_id: responsibleUserId,
              full_name: rtp.responsible_user_name,
              email: rtp.responsible_user?.email || '',
           }
         : null);

   // Filtered PIC list by name or email
   const filteredStaffList = staffList.filter((staff) => {
      if (!picSearchQuery.trim()) return true;
      const q = picSearchQuery.toLowerCase().trim();
      return (
         staff.full_name.toLowerCase().includes(q) ||
         staff.email.toLowerCase().includes(q)
      );
   });

   // Handle assigning to current user
   const handleAssignToMe = () => {
      const me = staffList.find((s) => s.user_id === currentUserId) || staffList[0];
      if (me) {
         setResponsibleUserId(me.user_id);
         setPicSearchQuery('');
         setIsPicDropdownOpen(false);
      }
   };

   // Handle Save Plan
   const handleSavePlan = async () => {
      if (!responsibleUserId) {
         setErrorMsg(
            t(
               'star.rtp.pic_required',
               'Please assign a PIC (Responsible Person) before saving the plan.'
            )
         );
         return;
      }
      try {
         setSavingPlan(true);
         setErrorMsg('');
         setSuccessMsg('');
         const res = await saveRtpPlan(rtp.rtp_id, {
            issue_description: issueDesc,
            corrective_action: correctiveAction,
            responsible_user_id: responsibleUserId || undefined,
            target_date: targetDate || undefined,
         });
         setSuccessMsg(t('star.rtp.plan_saved', 'Corrective action plan saved successfully.'));
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
         setTimeout(() => setSuccessMsg(''), 3000);
      } catch (err: any) {
         console.error('Failed to save RTP plan:', err);
         showActionError(err, 'common.save_failed', 'star.rtp.save_plan_failed');
      } finally {
         setSavingPlan(false);
      }
   };

   // Handle Fix File Upload
   const handleFixFileUpload = async (file: File) => {
      try {
         setUploadingFix(true);
         setErrorMsg('');
         const res = await uploadEvidenceFile(file, 'rtp');
         setFixEvidenceUrl(res.file_url);
         setFixEvidenceName(res.original_name);
      } catch (err: any) {
         console.error('Failed to upload fix evidence:', err);
         showActionError(err, 'common.upload_failed', 'star.rtp.upload_evidence_failed');
      } finally {
         setUploadingFix(false);
      }
   };

   // Handle Submit Completion
   const handleSubmitCompletion = async () => {
      if (!fixEvidenceUrl) {
         setErrorMsg(
            t(
               'star.rtp.proof_required',
               'Proof of fix document is required before submitting corrective action.'
            )
         );
         return;
      }
      try {
         setSubmittingFix(true);
         setErrorMsg('');
         setSuccessMsg('');
         const fixPayload = fixEvidenceUrl
            ? (fixEvidenceName ? JSON.stringify({ file_url: fixEvidenceUrl, original_name: fixEvidenceName }) : fixEvidenceUrl)
            : null;
         const res = await completeRtp(rtp.rtp_id, {
            completion_date: completionDate,
            fix_evidence_url: fixPayload,
            completion_remark: completionRemark ? completionRemark : null,
         });
         setSuccessMsg(
            t(
               'star.rtp.completed_success',
               'Corrective action submitted and marked as COMPLETED.'
            )
         );
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
         setTimeout(() => setSuccessMsg(''), 4000);
      } catch (err: any) {
         console.error('Failed to submit RTP completion:', err);
         showActionError(err, 'common.submit_failed', 'star.rtp.complete_failed');
      } finally {
         setSubmittingFix(false);
      }
   };

   // Handle RFaC Verification
   const handleVerify = async () => {
      try {
         setVerifying(true);
         setErrorMsg('');
         setSuccessMsg('');
         const res = await verifyRtp(rtp.rtp_id, {
            verification_remark: verificationRemark.trim(),
         });
         setSuccessMsg(t('star.rtp.verified_success', 'RTP verified successfully.'));
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
         setTimeout(() => setSuccessMsg(''), 4000);
      } catch (err: any) {
         console.error('Failed to verify RTP:', err);
         showActionError(err, 'common.update_failed', 'star.rtp.verify_failed');
      } finally {
         setVerifying(false);
      }
   };

   // Handle RFaC Request Revision
   const handleRequestRevision = async () => {
      try {
         setRequestingRevision(true);
         setErrorMsg('');
         setSuccessMsg('');
         const res = await requestRtpRevision(rtp.rtp_id, {
            revision_remark: verificationRemark.trim(),
         });
         setSuccessMsg(
            t(
               'star.rtp.revision_requested_success',
               'Revision requested from laboratory successfully.'
            )
         );
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
         setTimeout(() => setSuccessMsg(''), 4000);
      } catch (err: any) {
         console.error('Failed to request revision:', err);
         showActionError(err, 'common.request_failed', 'star.rtp.request_revision_failed');
      } finally {
         setRequestingRevision(false);
      }
   };

   // Handle Form Submit for Section 3 (RFaC Verification / Revision)
   const handleRfacSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (rfacAction === 'revision') {
         void handleRequestRevision();
      } else if (rfacAction === 'verify') {
         void handleVerify();
      }
   };

   // Resolved statement text
   const resolvedCode = statementCode || rtp.statement_code || 'SC';
   const isBm = i18n.language === 'ms' || i18n.language === 'bm' || i18n.language?.startsWith('ms');
   const resolvedStatement =
      statementText ||
      (isBm
         ? rtp.statement_text || rtp.statement_text_en
         : rtp.statement_text_en || rtp.statement_text) ||
      'Violated compliance criterion';

   return (
      <div
         className="fixed inset-0 z-[100] flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
         onClick={onClose}
      >
         <div
            className="bg-white rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Modal Header */}
            <div className="p-5 border-b border-light-gray bg-field shrink-0">
               <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-2xl font-semibold text-primary">
                     {t('star.common.rtp_title', 'Corrective Action Plan (RTP)')}
                  </h3>
                  {isVerified ? (
                     <span className="inline-flex items-center justify-center font-bold text-green bg-light-green px-3 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                        {t('star.common.status_verified', 'Verified')}
                     </span>
                  ) : isCompleted ? (
                     <span className="inline-flex items-center justify-center font-bold text-purple bg-light-purple px-3 py-1.5 leading-none rounded-full text-xs border border-purple/20 whitespace-nowrap">
                        {t('common.submitted', 'Submitted')}
                     </span>
                  ) : (
                     <span className="inline-flex items-center justify-center font-bold text-orange bg-light-orange px-3 py-1.5 leading-none rounded-full text-xs border border-orange/20 whitespace-nowrap">
                        {t('star.rtp.status_open', 'Open')}
                     </span>
                  )}
               </div>
               <p className="text-xs text-secondary mt-1">
                  {t('star.rtp.modal_desc', 'Fill in how each failed item will be fixed and resolved.')}
               </p>
            </div>

            {/* Scrollable Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 min-h-0 thin-scrollbar">
               {/* Success / Error Messages */}
               {successMsg && (
                  <div className="flex items-center gap-2 p-3 bg-light-green border border-green text-green text-sm font-semibold rounded-xl animate-in fade-in">
                     <CheckCircle2 size={18} />
                     <span>{successMsg}</span>
                  </div>
               )}
               {errorMsg && (
                  <div className="flex items-center gap-2 p-3 bg-red/10 border border-red/20 text-red text-sm font-semibold rounded-xl animate-shake">
                     <AlertCircle size={18} />
                     <span>{errorMsg}</span>
                  </div>
               )}
               {errorPopup}

               {/* Auditor Revision Request Feedback Callout */}
               {rtp.status === 'OPEN' && (rtp.revision_remark || rtp.verification_remark) && (
                  <div className="p-4 bg-light-orange/60 border border-orange/40 rounded-xl space-y-2">
                     <div className="flex items-center gap-2 text-xs font-bold text-orange">
                        <AlertTriangle size={16} className="text-orange shrink-0" />
                        <span>{t('star.rtp.revision_feedback_title', 'RFaC Revision Request')}</span>
                        {(rtp.revision_requested_at || rtp.verified_at) && (
                           <span className="text-[11px] font-medium text-secondary">
                              • {formatAuditTimestamp(rtp.revision_requested_at || rtp.verified_at)}
                              {rtp.revision_requester_name ? ` by ${rtp.revision_requester_name}` : ''}
                           </span>
                        )}
                     </div>
                     <p className="text-xs text-primary font-semibold bg-white p-2.5 rounded-lg border border-orange/20 shadow-2xs">
                        "{rtp.revision_remark || rtp.verification_remark}"
                     </p>
                     <p className="text-[11px] text-secondary leading-snug">
                        {t(
                           'star.rtp.revision_feedback_desc',
                           'A revision is requested on this corrective action. Please review the feedback, rectify the issue, and re-submit.'
                        )}
                     </p>
                  </div>
               )}

               {/* Violated Compliance Criterion Box */}
               <div className="p-4 bg-slate-50 border border-light-gray rounded-xl space-y-2">
                  <div className="flex items-center gap-2">
                     <span className="font-mono text-xs font-bold text-red-max bg-light-red px-2.5 py-0.5 rounded-md border border-red/20">
                        #{resolvedCode}
                     </span>
                  </div>
                  <p className="text-sm font-medium text-primary leading-relaxed">
                     {resolvedStatement}
                  </p>
                   {(() => {
                      const rawRemark = rtp.violation_remark || (rtp as any).remark || (rtp as any).sc_response?.remark;
                      const clean = typeof rawRemark === 'string' ? rawRemark.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim() : '';
                      if (!clean) return null;
                      return (
                         <div className="pt-2 border-t border-light-gray text-xs text-secondary">
                            <span className="font-semibold text-primary">
                               {t('common.remark', 'Remark')}:
                            </span>{' '}
                            {clean}
                         </div>
                      );
                   })()}
               </div>

               {/* Section 1: Phase 1 - Corrective Action Plan (PIC) */}
               <form
                  onSubmit={(e) => {
                     e.preventDefault();
                     void handleSavePlan();
                  }}
                  className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4"
               >
                  <div className="border-b border-light-gray pb-2.5">
                     <h4 className="text-sm font-bold text-primary">
                        {t('star.rtp.plan_heading', '1. Corrective Action Plan')}
                     </h4>
                  </div>

                  {/* Issue Description */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                        <span>{t('common.issue', 'Issue')}</span>
                        {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                     </label>
                     <textarea
                        rows={4}
                        required={!isVerified && !isRfacReviewer}
                        disabled={isVerified || isRfacReviewer}
                        value={issueDesc}
                        onChange={(e) => setIssueDesc(e.target.value)}
                        placeholder={t(
                           'star.rtp.issue_placeholder',
                           'Describe the root cause...'
                        )}
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none thin-scrollbar overflow-y-auto disabled:bg-field disabled:cursor-default disabled:opacity-100 disabled:text-primary"
                     />
                  </div>

                  {/* Proposed Corrective Action */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                        <span>{t('star.rtp.corrective_action', 'Corrective Action')}</span>
                        {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                     </label>
                     <textarea
                        rows={4}
                        required={!isVerified && !isRfacReviewer}
                        disabled={isVerified || isRfacReviewer}
                        value={correctiveAction}
                        onChange={(e) => setCorrectiveAction(e.target.value)}
                        placeholder={t(
                           'star.rtp.action_placeholder',
                           'Describe how you will fix this...'
                        )}
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none thin-scrollbar overflow-y-auto disabled:bg-field disabled:cursor-default disabled:opacity-100 disabled:text-primary"
                     />
                  </div>

                  {/* Responsible Person */}
                  <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between min-h-[20px]">
                           <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                              <span>{t('common.assigned_pic', 'Assigned PIC')}</span>
                              {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                           </label>
                           {!isVerified && !isRfacReviewer && (
                              <button
                                 type="button"
                                 onClick={handleAssignToMe}
                                 className="text-xs font-bold text-primary hover:underline cursor-pointer"
                              >
                                 {t('star.rtp.assign_to_me', 'Assign to Me')}
                              </button>
                           )}
                        </div>
                        {isVerified || isRfacReviewer || readOnly ? (
                           /* Read-Only State: matches disabled date input bg-field and h-11 */
                           <div className="w-full rounded-xl border border-light-gray bg-field px-4 h-11 flex items-center text-primary text-sm font-medium truncate">
                              {selectedStaff ? (
                                 <div className="flex items-center gap-1.5 min-w-0 truncate">
                                    <span className="font-semibold text-primary truncate">
                                       {selectedStaff.full_name}
                                    </span>{' '}
                                    {selectedStaff.email && (
                                       <span className="text-secondary text-xs font-normal">
                                          ({selectedStaff.email})
                                       </span>
                                    )}
                                 </div>
                              ) : (
                                 <span className="text-secondary">-</span>
                              )}
                           </div>
                        ) : selectedStaff && !isPicDropdownOpen ? (
                           /* Confirmed Selected PIC: exactly h-11 dimension, shows name & email only */
                           <div className="w-full rounded-xl border border-light-gray bg-white px-3.5 h-11 flex items-center justify-between gap-2 shadow-xs transition">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                 <CheckCircle2 size={16} className="text-green shrink-0" />
                                 <div className="flex items-center gap-1.5 min-w-0 truncate text-sm">
                                    <span className="font-semibold text-primary truncate">
                                       {selectedStaff.full_name}
                                    </span>{' '}
                                    {selectedStaff.email && (
                                       <span className="text-secondary text-xs font-normal">
                                          ({selectedStaff.email})
                                       </span>
                                    )}
                                 </div>
                              </div>
                              <button
                                 type="button"
                                 onClick={() => {
                                    setIsPicDropdownOpen(true);
                                    setPicSearchQuery('');
                                    setTimeout(() => picInputRef.current?.focus(), 50);
                                 }}
                                 className="text-xs font-semibold text-secondary hover:text-primary hover:bg-slate-100 px-2.5 py-1 rounded-lg border border-light-gray transition cursor-pointer shrink-0"
                              >
                                 {t('common.change', 'Change')}
                              </button>
                           </div>
                        ) : (
                           /* Search Input & Dropdown: exactly h-11 dimension, searchable by name/email */
                           <div ref={picDropdownRef} className="relative">
                              <div className="relative">
                                 <Search
                                    size={16}
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                                 />
                                 <input
                                    ref={picInputRef}
                                    type="text"
                                    value={picSearchQuery}
                                    onChange={(e) => {
                                       setPicSearchQuery(e.target.value);
                                       if (!isPicDropdownOpen) setIsPicDropdownOpen(true);
                                    }}
                                    onFocus={() => {
                                       setIsPicDropdownOpen(true);
                                    }}
                                    placeholder={
                                       loadingStaff
                                          ? t('common.loading_details') || 'Loading staff...'
                                          : t(
                                               'star.rtp.search_pic_placeholder',
                                               'Search PIC by name or email...'
                                            )
                                    }
                                    className="w-full rounded-xl border border-light-gray bg-white pl-9.5 pr-8 h-11 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                                 />
                                 {picSearchQuery && (
                                    <button
                                       type="button"
                                       onClick={() => setPicSearchQuery('')}
                                       className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary cursor-pointer p-0.5"
                                    >
                                       <X size={14} />
                                    </button>
                                 )}
                              </div>

                              {staffError && (
                                 <InlineError
                                    message={staffError}
                                    onRetry={() => setStaffReloadKey((k) => k + 1)}
                                    className="mt-2"
                                 />
                              )}

                              {/* Hidden input for HTML5 required form validation */}
                              <input
                                 type="text"
                                 tabIndex={-1}
                                 className="sr-only"
                                 required={!isVerified && !isRfacReviewer}
                                 value={responsibleUserId}
                                 onChange={() => {}}
                              />

                              {/* Dropdown Results */}
                              {isPicDropdownOpen && (
                                 <div className="absolute z-30 mt-1.5 w-full bg-white rounded-xl border border-light-gray shadow-xl max-h-56 overflow-y-auto divide-y divide-light-gray thin-scrollbar animate-in fade-in duration-100">
                                    {filteredStaffList.length > 0 ? (
                                       filteredStaffList.map((staff) => (
                                          <button
                                             key={staff.user_id}
                                             type="button"
                                             onClick={() => {
                                                setResponsibleUserId(staff.user_id);
                                                setPicSearchQuery('');
                                                setIsPicDropdownOpen(false);
                                             }}
                                             className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition flex items-center justify-between gap-3 group cursor-pointer"
                                          >
                                             <div className="min-w-0 flex-1">
                                                <div className="text-sm font-semibold text-primary group-hover:text-selected transition-colors truncate">
                                                   {staff.full_name}
                                                </div>
                                                <div className="text-xs text-secondary truncate mt-0.5 font-medium font-mono">
                                                   {staff.email}
                                                </div>
                                             </div>
                                             <span className="text-xs font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                {t('common.select', 'Select')} &rarr;
                                             </span>
                                          </button>
                                       ))
                                    ) : !loadingStaff && !staffError ? (
                                       <div className="p-3.5 text-center text-xs text-secondary font-medium">
                                          {t('star.rtp.no_staff_found', 'No matching lab admin found')}
                                       </div>
                                    ) : null}
                                 </div>
                              )}
                           </div>
                        )}
                     </div>

                     {/* Target Completion Date */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-secondary flex items-center gap-1 min-h-[20px]">
                           <span>{t('star.rtp.target_date', 'Target Completion Date')}</span>
                           {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                        </label>
                        <input
                           type="date"
                           required={!isVerified && !isRfacReviewer}
                           disabled={isVerified || isRfacReviewer}
                           value={targetDate}
                           onChange={(e) => setTargetDate(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 h-11 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer disabled:bg-field disabled:cursor-default disabled:opacity-100 disabled:text-primary"
                        />
                     </div>

                  {/* Save Plan Button */}
                  {!isVerified && !isRfacReviewer && !readOnly && (
                     <div className="flex justify-end pt-1">
                        <button
                           type="submit"
                           disabled={savingPlan}
                           className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-selected active:scale-95 cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
                        >
                           {savingPlan && <Loader2 size={16} className="animate-spin" />}
                           <span>{t('star.rtp.save_plan_btn', 'Save Plan')}</span>
                        </button>
                     </div>
                  )}
               </form>

               {/* Section 2: Phase 2 - Fix Execution & Proof Evidence (PIC) */}
               <form
                  onSubmit={(e) => {
                     e.preventDefault();
                     if (!isPlanSaved) {
                        setErrorMsg(
                           t(
                              'star.rtp.complete_plan_first_hint',
                              'Please complete and save Section 1 (Corrective Action Plan) before submitting execution details.'
                           )
                        );
                        return;
                     }
                     if (!fixEvidenceUrl) {
                        setErrorMsg(
                           t(
                              'star.rtp.proof_required',
                              'Proof of fix document is required before submitting corrective action.'
                           )
                        );
                        return;
                     }
                     void handleSubmitCompletion();
                  }}
                  className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4"
               >
                  <div className="border-b border-light-gray pb-2.5">
                     <h4 className="text-sm font-bold text-primary">
                        {t('star.rtp.execution_heading', '2. Execution & Fix Proof')}
                     </h4>
                  </div>

                  {/* Notice when Section 1 is not yet saved */}
                  {!isPlanSaved && !isVerified && !isRfacReviewer && (
                     <div className="flex items-start gap-2.5 p-3.5 bg-light-yellow/30 border border-yellow/30 rounded-xl text-xs leading-relaxed text-amber-900">
                        <AlertTriangle size={16} className="text-yellow shrink-0 mt-0.5" />
                        <p className="font-medium leading-relaxed text-xs text-amber-900">
                           {t(
                              'star.rtp.complete_plan_first_hint',
                              'Please complete and save Section 1 (Corrective Action Plan) before submitting execution details.'
                           )}
                        </p>
                     </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     {/* Actual Completion Date */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-secondary flex items-center gap-1 min-h-[20px]">
                           <span>{t('star.rtp.actual_completion_date', 'Actual Completion Date')}</span>
                           {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                        </label>
                        <input
                           type="date"
                           required={!isVerified && !isRfacReviewer && isPlanSaved}
                           disabled={isVerified || isRfacReviewer || !isPlanSaved}
                           value={completionDate}
                           onChange={(e) => setCompletionDate(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 h-11 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer disabled:bg-field disabled:cursor-default disabled:opacity-100 disabled:text-primary"
                        />
                     </div>

                     {/* Fix Proof File Upload */}
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-secondary flex items-center gap-1 min-h-[20px]">
                           <span>{t('star.rtp.fix_evidence', 'Proof of Fix')}</span>
                           {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                        </label>

                        <input
                           type="file"
                           ref={fixFileInputRef}
                           className="hidden"
                           onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleFixFileUpload(file);
                           }}
                        />

                        {isVerified || isRfacReviewer ? (
                           /* Read-Only / Verified State: matches disabled date input bg-field and height */
                           fixEvidenceUrl ? (
                              <div className="w-full flex items-center justify-between gap-2 rounded-xl border border-light-gray bg-field px-4 h-11 text-xs text-primary transition">
                                 <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                    <Paperclip size={14} className="shrink-0 text-primary" />
                                    <a
                                       href={resolveAssetUrl(fixEvidenceUrl)}
                                       target="_blank"
                                       rel="noreferrer"
                                       className="font-semibold truncate hover:underline hover:text-primary text-xs block min-w-0 flex-1 text-primary"
                                       title={fixEvidenceName || t('star.rtp.view_proof', 'View Proof Document')}
                                    >
                                       {fixEvidenceName || t('star.rtp.view_proof', 'View Proof Document')}
                                    </a>
                                 </div>
                                 <a
                                    href={resolveAssetUrl(fixEvidenceUrl)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-secondary/60 hover:text-primary transition p-1 rounded hover:bg-slate-200/60 cursor-pointer shrink-0"
                                    title={t('common.open_file_new_tab')}
                                 >
                                    <ExternalLink size={14} />
                                 </a>
                              </div>
                           ) : (
                              <div className="w-full flex items-center justify-center h-11 px-4 rounded-xl bg-field border border-light-gray text-xs text-secondary/60 italic">
                                 {t('star.rtp.no_evidence_attached', 'No evidence attached')}
                              </div>
                           )
                        ) : fixEvidenceUrl ? (
                           /* Editable State with File Attached: Single row 44px card with filename & remove button (matches date field height exactly) */
                           <div className="w-full flex items-center justify-between gap-2 rounded-xl border border-primary/30 hover:border-primary/60 bg-white px-3.5 h-11 text-xs text-primary transition shadow-2xs">
                              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                 <Paperclip size={14} className="shrink-0 text-primary" />
                                 <a
                                    href={resolveAssetUrl(fixEvidenceUrl)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold truncate hover:underline hover:text-selected text-xs block min-w-0 flex-1 text-primary"
                                    title={fixEvidenceName || t('star.rtp.view_proof', 'View Proof Document')}
                                 >
                                    {fixEvidenceName || t('star.rtp.view_proof', 'View Proof Document')}
                                 </a>
                              </div>
                              <button
                                 type="button"
                                 onClick={() => {
                                    if (fixEvidenceUrl) {
                                       deleteEvidenceFile(fixEvidenceUrl).catch((err) =>
                                          console.error('Failed to delete fix evidence file:', err)
                                       );
                                    }
                                    setFixEvidenceUrl('');
                                    setFixEvidenceName('');
                                 }}
                                 className="text-secondary/60 hover:text-red transition p-1 rounded hover:bg-light-red/40 cursor-pointer shrink-0 ml-1"
                                 title={t('common.remove', 'Remove file')}
                              >
                                 <X size={14} />
                              </button>
                           </div>
                        ) : (
                           /* Editable State with NO File Attached: Dashed Upload Button (44px) */
                           <button
                              type="button"
                              disabled={uploadingFix || !isPlanSaved}
                              onClick={() => fixFileInputRef.current?.click()}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-light-gray hover:border-primary bg-white hover:bg-slate-50 px-4 h-11 text-xs font-semibold text-secondary hover:text-primary transition cursor-pointer shadow-2xs disabled:opacity-50"
                              title={t('star.common.upload_evidence', 'Upload Evidence')}
                           >
                              {uploadingFix ? (
                                 <Loader2 size={13} className="animate-spin text-primary shrink-0" />
                              ) : (
                                 <Upload size={13} className="shrink-0" />
                              )}
                              <span className="truncate">{t('star.common.upload_evidence', 'Upload Evidence')}</span>
                           </button>
                        )}
                     </div>
                  </div>

                  {/* Completion Remarks */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary">
                        {t('common.remark', 'Remark')}
                     </label>
                     <textarea
                        rows={4}
                        disabled={isVerified || isRfacReviewer || !isPlanSaved}
                        value={completionRemark}
                        onChange={(e) => setCompletionRemark(e.target.value)}
                        placeholder={t(
                           'star.rtp.completion_notes_placeholder',
                           'Details of the completed fix / Additional notes...'
                        )}
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none thin-scrollbar overflow-y-auto disabled:bg-field disabled:cursor-default disabled:opacity-100 disabled:text-primary"
                     />
                  </div>

                  {/* Submit Completion Button */}
                  {!isVerified && !isRfacReviewer && !readOnly && (
                     <div className="flex justify-end pt-1">
                        <button
                           type="submit"
                           disabled={submittingFix || !isPlanSaved}
                           className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-selected active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                        >
                           {submittingFix && <Loader2 size={16} className="animate-spin" />}
                           <span>
                              {isCompleted
                                 ? t('star.rtp.update_fix_btn', 'Update Fix Submission')
                                 : t('star.rtp.submit_fix_btn', 'Submit Corrective Action')}
                           </span>
                        </button>
                     </div>
                  )}
               </form>

               {/* Section 3: Phase 3 - RFaC Verification View & Action */}
               {isVerified ? (
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <div className="flex items-center justify-between border-b border-light-gray pb-2.5">
                        <h4 className="text-sm font-bold text-primary">
                           {t('star.rtp.rfac_verify_heading', '3. RFaC Verification')}
                        </h4>
                        <span className="inline-flex items-center justify-center font-bold text-green bg-light-green px-3 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                           {t('star.common.status_verified', 'Verified')}
                        </span>
                     </div>
                     <div className="text-sm text-primary space-y-2">
                        <div>
                           <span className="font-semibold text-secondary">
                              {t('star.rtp.verified_by', 'Verified By')}:
                           </span>{' '}
                           <span className="font-bold text-primary">
                              {rtp.verified_by_name || rtp.verifier?.full_name || 'RFaC Auditor'}{' '}
                              {(rtp.verifier?.email || rtp.verified_by_email) && (
                                 <span className="text-secondary text-xs font-normal">
                                    ({rtp.verifier?.email || rtp.verified_by_email})
                                 </span>
                              )}
                           </span>
                        </div>
                        {rtp.verified_at && (
                           <div>
                              <span className="font-semibold text-secondary">
                                 {t('star.rtp.verified_at_label', 'Verified at')}:
                              </span>{' '}
                              <span className="font-medium text-primary">
                                 {formatAuditTimestamp(rtp.verified_at)}
                              </span>
                           </div>
                        )}
                        {rtp.verification_remark && (
                           <div>
                              <span className="font-semibold text-secondary">
                                 {t('star.rtp.verifier_remarks', 'Remarks')}:
                              </span>{' '}
                              <span className="font-medium text-primary">{rtp.verification_remark}</span>
                           </div>
                        )}
                     </div>
                  </div>
               ) : (isRfacReviewer && !readOnly) ? (
                  <form
                     onSubmit={handleRfacSubmit}
                     className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4"
                  >
                     <div className="border-b border-light-gray pb-2.5">
                        <h4 className="text-sm font-bold text-primary">
                           {t('star.rtp.rfac_verify_heading', '3. RFaC Verification')}
                        </h4>
                     </div>
                     <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                           <span>{t('common.remark', 'Remark')}</span>
                           <span className="text-red">*</span>
                        </label>
                        <textarea
                           rows={4}
                           required
                           value={verificationRemark}
                           onChange={(e) => setVerificationRemark(e.target.value)}
                           placeholder={t(
                              'star.rtp.verification_remark_placeholder',
                              'Enter remarks, comments, or justification to support your decision.'
                           )}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none thin-scrollbar overflow-y-auto"
                        />
                     </div>
                     <div className="flex items-center justify-end gap-3 pt-1 flex-wrap">
                        <button
                           type="submit"
                           onClick={() => setRfacAction('revision')}
                           disabled={requestingRevision || verifying || !isCompleted}
                           title={!isCompleted ? 'Fix must be marked as COMPLETED before requesting revision' : ''}
                           className="rounded-xl border border-orange bg-light-orange/80 hover:bg-orange hover:text-white text-orange px-4 py-2.5 text-sm font-bold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 shadow-2xs"
                        >
                           {requestingRevision && (
                              <Loader2 size={16} className="animate-spin" />
                           )}
                           <span>{t('star.rtp.request_revision_btn', 'Request Revision')}</span>
                        </button>

                        <button
                           type="submit"
                           onClick={() => setRfacAction('verify')}
                           disabled={verifying || requestingRevision || !isCompleted}
                           title={!isCompleted ? 'Fix must be marked as COMPLETED by lab before RFaC verification' : ''}
                           className="rounded-xl bg-green hover:bg-[#256629] px-4 py-2.5 text-sm font-bold text-white transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 shadow-2xs"
                        >
                           {verifying && (
                              <Loader2 size={16} className="animate-spin" />
                           )}
                           <span>{t('star.rtp.verify_btn', 'Verify Corrective Action')}</span>
                        </button>
                     </div>
                  </form>
               ) : isCompleted ? (
                  <div className="p-4 bg-light-green/20 border border-green/30 rounded-2xl flex items-center gap-3 text-xs text-green font-medium">
                     <ShieldCheck size={18} className="text-green shrink-0" />
                     <span>{t('star.rtp.awaiting_rfac_hint', 'Corrective action plan submitted and will be verified by RFaC.')}</span>
                  </div>
               ) : null}
            </div>

            {/* Modal Actions Footer */}
            <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
               <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
               >
                  {t('common.cancel', 'Cancel')}
               </button>
            </div>
         </div>
      </div>
   );
}
