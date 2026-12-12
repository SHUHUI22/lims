import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { DATE_INPUT_CLASS, FIELD_LABEL_CLASS, TEXTAREA_CLASS } from '../../../utils/formStyles';
import {
   AlertTriangle,
   CheckCircle2,
   ExternalLink,
   Loader2,
   Paperclip,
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
import { useModalDismiss } from '../../../hooks/useModalDismiss';
import { getApiErrorText, type ErrorText } from '../../../utils/apiMessage';
import HiddenRequiredInput from '../../../components/HiddenRequiredInput';
import { DOCUMENT_ACCEPT } from '../../../utils/validationRules';
import PersonSearch from '../../../components/PersonSearch';
import NoteBox from '../../../components/NoteBox';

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
   const busy = savingPlan || submittingFix || verifying || requestingRevision || uploadingFix;
   const { layerProps, markDirty } = useModalDismiss({ open: isOpen, busy, onClose });

   const fixFileInputRef = useRef<HTMLInputElement | null>(null);
   const picInputRef = useRef<HTMLInputElement | null>(null);

   const [picSearchQuery, setPicSearchQuery] = useState('');
   const [isPicDropdownOpen, setIsPicDropdownOpen] = useState(false);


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
   // The hidden required input under the PIC picker stops the form when no PIC is assigned
   const handleSavePlan = async () => {
      try {
         setSavingPlan(true);
         const res = await saveRtpPlan(rtp.rtp_id, {
            issue_description: issueDesc,
            corrective_action: correctiveAction,
            responsible_user_id: responsibleUserId,
            target_date: targetDate || undefined,
         });
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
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
   // The hidden required input next to the upload button stops the form when no proof is uploaded
   const handleSubmitCompletion = async () => {
      try {
         setSubmittingFix(true);
         const fixPayload = fixEvidenceName
            ? JSON.stringify({ file_url: fixEvidenceUrl, original_name: fixEvidenceName })
            : fixEvidenceUrl;
         const res = await completeRtp(rtp.rtp_id, {
            completion_date: completionDate,
            fix_evidence_url: fixPayload,
            completion_remark: completionRemark ? completionRemark : null,
         });
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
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
         const res = await verifyRtp(rtp.rtp_id, {
            verification_remark: verificationRemark,
         });
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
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
         const res = await requestRtpRevision(rtp.rtp_id, {
            revision_remark: verificationRemark,
         });
         if (onRtpUpdated) onRtpUpdated(res.data.rtp);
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
         {...layerProps}
         className="fixed inset-0 z-[100] flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
      >
         <div
            role="dialog"
            aria-modal="true"
            onInput={markDirty}
            className="bg-white rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-modal-in max-h-[90vh]"
         >
            {/* Modal Header */}
            <div className="p-5 border-b border-light-gray bg-field shrink-0">
               <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl font-bold text-primary">
                     {t('star.common.rtp_title', 'Corrective Action Plan (RTP)')}
                  </h2>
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
            <div className="p-5 space-y-6 overflow-y-auto flex-1 min-h-0 thin-scrollbar">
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
                     <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1`}>
                        <span>{t('common.issue', 'Issue')}</span>
                        {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                     </label>
                     <textarea
                        rows={4}
                        required
                        disabled={isVerified || isRfacReviewer}
                        value={issueDesc}
                        onChange={(e) => setIssueDesc(e.target.value)}
                        placeholder={t(
                           'star.rtp.issue_placeholder',
                           'Describe the root cause...'
                        )}
                        className={`${TEXTAREA_CLASS} thin-scrollbar overflow-y-auto disabled:opacity-100 disabled:text-primary`}
                     />
                  </div>

                  {/* Proposed Corrective Action */}
                  <div className="flex flex-col gap-2">
                     <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1`}>
                        <span>{t('star.rtp.corrective_action', 'Corrective Action')}</span>
                        {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                     </label>
                     <textarea
                        rows={4}
                        required
                        disabled={isVerified || isRfacReviewer}
                        value={correctiveAction}
                        onChange={(e) => setCorrectiveAction(e.target.value)}
                        placeholder={t(
                           'star.rtp.action_placeholder',
                           'Describe how you will fix this...'
                        )}
                        className={`${TEXTAREA_CLASS} thin-scrollbar overflow-y-auto disabled:opacity-100 disabled:text-primary`}
                     />
                  </div>

                  {/* Responsible Person */}
                  <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between min-h-[20px]">
                           <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1`}>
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
                           /* Search Input & Dropdown: h-11 to line up with the fields beside it */
                           <PersonSearch
                              query={picSearchQuery}
                              onQueryChange={setPicSearchQuery}
                              open={isPicDropdownOpen}
                              onOpenChange={setIsPicDropdownOpen}
                              options={filteredStaffList.map((staff) => ({
                                 key: staff.user_id,
                                 name: staff.full_name,
                                 email: staff.email,
                                 data: staff,
                              }))}
                              onSelect={(staff) => {
                                 setResponsibleUserId(staff.user_id);
                                 setPicSearchQuery('');
                              }}
                              inputRef={picInputRef}
                              inputClassName="h-11"
                              placeholder={
                                 loadingStaff
                                    ? t('common.loading')
                                    : t('star.rtp.search_pic_placeholder', 'Search PIC by name or email...')
                              }
                              emptyText={t('star.rtp.no_staff_found', 'No matching lab admin found')}
                              loading={loadingStaff}
                              error={staffError}
                              onRetry={() => setStaffReloadKey((k) => k + 1)}
                           >
                              <HiddenRequiredInput value={responsibleUserId} />
                           </PersonSearch>
                        )}
                     </div>

                     {/* Target Completion Date */}
                     <div className="flex flex-col gap-2">
                        <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1 min-h-[20px]`}>
                           <span>{t('star.rtp.target_date', 'Target Completion Date')}</span>
                           {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                        </label>
                        <input
                           type="date"
                           required
                           disabled={isVerified || isRfacReviewer}
                           value={targetDate}
                           onChange={(e) => setTargetDate(e.target.value)}
                           className={`${DATE_INPUT_CLASS} h-11 disabled:opacity-100 disabled:text-primary`}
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
                           <span>{t('star.rtp.save_plan_btn')}{savingPlan && '...'}</span>
                        </button>
                     </div>
                  )}
               </form>

               {/* Section 2: Phase 2 - Fix Execution & Proof Evidence (PIC) */}
               <form
                  onSubmit={(e) => {
                     e.preventDefault();
                     // The submit button stays disabled until Section 1 is saved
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
                     <NoteBox>
                        {t(
                           'star.rtp.complete_plan_first_hint',
                           'Please complete and save Section 1 (Corrective Action Plan) before submitting execution details.'
                        )}
                     </NoteBox>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     {/* Actual Completion Date */}
                     <div className="flex flex-col gap-2">
                        <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1 min-h-[20px]`}>
                           <span>{t('star.rtp.actual_completion_date', 'Actual Completion Date')}</span>
                           {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                        </label>
                        <input
                           type="date"
                           required
                           disabled={isVerified || isRfacReviewer || !isPlanSaved}
                           max={new Date().toLocaleDateString('en-CA')} // today (YYYY-MM-DD): a fix cannot be done in the future
                           value={completionDate}
                           onChange={(e) => setCompletionDate(e.target.value)}
                           className={`${DATE_INPUT_CLASS} h-11 disabled:opacity-100 disabled:text-primary`}
                        />
                     </div>

                     {/* Fix Proof File Upload */}
                     <div className="flex flex-col gap-2">
                        <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1 min-h-[20px]`}>
                           <span>{t('star.rtp.fix_evidence', 'Proof of Fix')}</span>
                           {!isVerified && !isRfacReviewer && <span className="text-red">*</span>}
                        </label>

                        <input
                           type="file"
                           accept={DOCUMENT_ACCEPT}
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
                           <div className="relative">
                           <HiddenRequiredInput value={fixEvidenceUrl} />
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
                           </div>
                        )}
                     </div>
                  </div>

                  {/* Completion Remarks */}
                  <div className="flex flex-col gap-2">
                     <label className={FIELD_LABEL_CLASS}>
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
                        className={`${TEXTAREA_CLASS} thin-scrollbar overflow-y-auto disabled:opacity-100 disabled:text-primary`}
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
                           <span>
                              {isCompleted
                                 ? t('star.rtp.update_fix_btn')
                                 : t('star.rtp.submit_fix_btn')}
                              {submittingFix && '...'}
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
                        <label className={`${FIELD_LABEL_CLASS} flex items-center gap-1`}>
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
                           className={`${TEXTAREA_CLASS} thin-scrollbar overflow-y-auto`}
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
                           <span>{t('star.rtp.request_revision_btn')}{requestingRevision && '...'}</span>
                        </button>

                        <button
                           type="submit"
                           onClick={() => setRfacAction('verify')}
                           disabled={verifying || requestingRevision || !isCompleted}
                           title={!isCompleted ? 'Fix must be marked as COMPLETED by lab before RFaC verification' : ''}
                           className="rounded-xl bg-green hover:bg-green-max px-4 py-2.5 text-sm font-bold text-white transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 shadow-2xs"
                        >
                           <span>{t('star.rtp.verify_btn')}{verifying && '...'}</span>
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
                  disabled={busy}
                  className="px-4 py-2 bg-secondary text-white hover:bg-gray-500 text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
               >
                  {t('common.cancel')}
               </button>
            </div>
         </div>
      </div>
   );
}
