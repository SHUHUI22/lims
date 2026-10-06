import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   AlertTriangle,
   ArrowRight,
   CheckCircle2,
   ChevronLeft,
   Clock,
   ExternalLink,
   FileClock,
   Loader2,
   MessageSquare,
   Paperclip,
   Save,
   Send,
   ShieldAlert,
   ShieldCheck,
   Upload,
   X,
} from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';


import {
   getSafetyComplianceOverview,
   saveSafetyComplianceDraft,
   submitSafetyCompliance,
   uploadEvidenceFile,
   deleteEvidenceFile,
   resolveAssetUrl,
   parseEvidenceFile,
   getAuditHistory,
   type SafetyComplianceOverviewResponse,
   type StarAuditHistoryItem,
} from '../../services/star';
import ScAuditHistoryModal from './components/ScAuditHistoryModal';

const cleanRemark = (str?: string | null) => {
   if (!str) return '';
   return str.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim();
};

const formatAuditTimestamp = (dateStr?: string | null) => {
   if (!dateStr) return '';
   const d = new Date(dateStr);
   if (isNaN(d.getTime())) return '';
   const day = d.getDate();
   const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
   ];
   const month = monthNames[d.getMonth()];
   const year = d.getFullYear();
   let hours = d.getHours();
   const minutes = d.getMinutes().toString().padStart(2, '0');
   const ampm = hours >= 12 ? 'PM' : 'AM';
   hours = hours % 12;
   hours = hours ? hours : 12;
   const timeStr = `${hours}:${minutes} ${ampm}`;
   return `${day} ${month} ${year}, ${timeStr}`;
};

type AnswerState = {
   is_violate: boolean | null;
   evidence_url: string | null;
   evidence_name: string | null;
   remark: string;
};

export default function SafetyComplianceReview() {
   const { t, i18n } = useTranslation();
   const { labId } = useParams<{ labId: string }>();
   const navigate = useNavigate();

   const [data, setData] = useState<SafetyComplianceOverviewResponse | null>(null);
   const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
   const [loading, setLoading] = useState(true);
   const [savingDraft, setSavingDraft] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [uploadingItemCode, setUploadingItemCode] = useState<string | null>(null);
   const [errorMsg, setErrorMsg] = useState('');
   const [successMsg, setSuccessMsg] = useState('');
   const [showSuccessModal, setShowSuccessModal] = useState(false);
   const [showConfirmSubmitModal, setShowConfirmSubmitModal] = useState(false);
   const [passedCycleInfo, setPassedCycleInfo] = useState<any>(null);
   const [historySnapshots, setHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
   const [pendingNoViolationItem, setPendingNoViolationItem] = useState<{
      scId: string;
      scCode: string;
      targetState: boolean | null;
   } | null>(null);

   const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
   const answersRef = useRef<Record<string, AnswerState>>({});
   const dataRef = useRef<SafetyComplianceOverviewResponse | null>(null);
   const isDirtyRef = useRef(false);
   const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

   useEffect(() => {
      answersRef.current = answers;
   }, [answers]);

   useEffect(() => {
      dataRef.current = data;
   }, [data]);

   // Core save function
   const executeSaveDraft = useCallback(
      async (answersToSave: Record<string, AnswerState>, silent = false) => {
         if (!labId || !dataRef.current) return;
         try {
            if (!silent) setSavingDraft(true);
            const payloadResponses = Object.entries(answersToSave)
               .map(([scId, ans]) => ({
                  sc_item_id: scId,
                  is_violate: ans.is_violate,
                  evidence_url: ans.evidence_url
                     ? (ans.evidence_name ? JSON.stringify({ file_url: ans.evidence_url, original_name: ans.evidence_name }) : ans.evidence_url)
                     : null,
                  remark: cleanRemark(ans.remark) || null,
               }));

            if (payloadResponses.length === 0) return;

            const res = await saveSafetyComplianceDraft({
               lab_id: labId,
               cycle_year: dataRef.current.cycle.cycle_year,
               responses: payloadResponses,
            });

            if (res.data) {
               setData(res.data);
               dataRef.current = res.data;
               setAnswers((prev) => {
                  const merged: Record<string, AnswerState> = { ...prev };
                  for (const it of res.data.items) {
                     if (it.response) {
                        const parsedEv = parseEvidenceFile(it.response.evidence_url);
                        merged[it.sc_id] = {
                           is_violate: merged[it.sc_id]?.is_violate ?? it.response.is_violate,
                           evidence_url: merged[it.sc_id]?.evidence_url ?? parsedEv?.url ?? null,
                           evidence_name: merged[it.sc_id]?.evidence_name ?? parsedEv?.name ?? null,
                           remark: cleanRemark(merged[it.sc_id]?.remark ?? it.response.remark ?? ''),
                        };
                     } else {
                        merged[it.sc_id] = {
                           is_violate: merged[it.sc_id]?.is_violate ?? null,
                           evidence_url: merged[it.sc_id]?.evidence_url ?? null,
                           evidence_name: merged[it.sc_id]?.evidence_name ?? null,
                           remark: cleanRemark(merged[it.sc_id]?.remark ?? ''),
                        };
                     }
                  }
                  return merged;
               });
            }

            isDirtyRef.current = false;
            if (!silent) {
               setSuccessMsg(t('star_save_draft') + ' successful!');
               setTimeout(() => setSuccessMsg(''), 4000);
            }
         } catch (err: any) {
            console.error('Failed to save draft:', err);
            if (!silent) {
               setErrorMsg(err.response?.data?.message || 'Failed to save draft.');
            }
         } finally {
            if (!silent) setSavingDraft(false);
         }
      },
      [labId, t]
   );

   // Schedule debounced auto-save
   const triggerAutoSave = useCallback(
      (updatedAnswers: Record<string, AnswerState>) => {
         isDirtyRef.current = true;
         if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
         }
         autoSaveTimerRef.current = setTimeout(() => {
            void executeSaveDraft(updatedAnswers, true);
         }, 800);
      },
      [executeSaveDraft]
   );

   // Auto-save on page exit / component unmount & beforeunload
   useEffect(() => {
      const handleBeforeUnload = () => {
         if (isDirtyRef.current && dataRef.current && labId) {
            const payloadResponses = Object.entries(answersRef.current)
               .map(([scId, ans]) => ({
                  sc_item_id: scId,
                  is_violate: ans.is_violate,
                  evidence_url: ans.evidence_url,
                  remark: ans.remark || null,
               }));

            if (payloadResponses.length > 0) {
               const token = localStorage.getItem('token');
               fetch('/api/star/safety-compliance/save-draft', {
                  method: 'POST',
                  headers: {
                     'Content-Type': 'application/json',
                     ...(token ? { Authorization: `Bearer ${token}` } : {}),
                  },
                  body: JSON.stringify({
                     lab_id: labId,
                     cycle_year: dataRef.current.cycle.cycle_year,
                     responses: payloadResponses,
                  }),
                  keepalive: true,
               }).catch(() => { });
            }
         }
      };

      window.addEventListener('beforeunload', handleBeforeUnload);

      return () => {
         window.removeEventListener('beforeunload', handleBeforeUnload);
         if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
         }
         if (isDirtyRef.current && dataRef.current && labId) {
            const payloadResponses = Object.entries(answersRef.current)
               .map(([scId, ans]) => ({
                  sc_item_id: scId,
                  is_violate: ans.is_violate,
                  evidence_url: ans.evidence_url,
                  remark: ans.remark || null,
               }));

            if (payloadResponses.length > 0) {
               void saveSafetyComplianceDraft({
                  lab_id: labId,
                  cycle_year: dataRef.current.cycle.cycle_year,
                  responses: payloadResponses,
               });
            }
         }
      };
   }, [labId]);

   useEffect(() => {
      if (!labId) {
         navigate('/star');
         return;
      }

      const loadOverview = async () => {
         try {
            setLoading(true);
            setErrorMsg('');
            const [res, historyRes] = await Promise.all([
               getSafetyComplianceOverview(labId),
               getAuditHistory(labId).catch(() => ({ data: { snapshots: [] as StarAuditHistoryItem[] } })),
            ]);
            setData(res.data);
            if (historyRes.data?.snapshots) {
               setHistorySnapshots(historyRes.data.snapshots);
            }

            // Populate local answer state from existing responses
            const initialAnswers: Record<string, AnswerState> = {};
            for (const item of res.data.items) {
               if (item.response) {
                  const parsedEv = parseEvidenceFile(item.response.evidence_url);
                  initialAnswers[item.sc_id] = {
                     is_violate: item.response.is_violate,
                     evidence_url: parsedEv?.url || null,
                     evidence_name: parsedEv?.name || null,
                     remark: cleanRemark(item.response.remark) || '',
                  };
               } else {
                  initialAnswers[item.sc_id] = {
                     is_violate: null,
                     evidence_url: null,
                     evidence_name: null,
                     remark: '',
                  };
               }
            }
            setAnswers(initialAnswers);
         } catch (err: any) {
            console.error('Failed to load Safety Compliance:', err);
            setErrorMsg(err.response?.data?.message || 'Failed to load safety compliance data.');
         } finally {
            setLoading(false);
         }
      };

      void loadOverview();
   }, [labId, navigate]);

   // Real-time calculation of answers and violations
   const items = data?.items || [];
   const totalItems = items.length;

   let answeredCount = 0;
   let violationCount = 0;
   let openViolationCount = 0;
   let resolvedViolationCount = 0;

   for (const item of items) {
      const ans = answers[item.sc_id];
      if (ans && ans.is_violate !== null) {
         answeredCount++;
         if (ans.is_violate) {
            violationCount++;
            const rtp = item.response?.rtp;
            if (rtp && (rtp.status === 'COMPLETED' || rtp.status === 'VERIFIED')) {
               resolvedViolationCount++;
            } else {
               openViolationCount++;
            }
         }
      }
   }

   const hasRfacFlaggedViolation = items.some((item) => {
      const ans = answers[item.sc_id];
      const isRfac = Boolean(
         item.response?.is_flagged_by_rfac ||
         ans?.remark?.includes('Flagged as violation by RFaC') ||
         item.response?.remark?.includes('Flagged as violation by RFaC')
      );
      return ans?.is_violate === true && isRfac;
   });

   const isScPassed = Boolean(
      data?.cycle?.is_sc_pass ||
      data?.cycle?.sc_passed_at ||
      (data?.cycle && data?.cycle.current_stage !== 'SAFETY_COMPLIANCE')
   );

   const isReadOnly = Boolean(isScPassed);
   const isAllAnswered = answeredCount === totalItems && totalItems > 0;
   const progressPercentage = openViolationCount > 0
      ? Math.round((answeredCount / totalItems) * 100)
      : isScPassed
         ? 100
         : totalItems > 0
            ? Math.round((answeredCount / totalItems) * 100)
            : 0;
   const canSubmit = isAllAnswered && openViolationCount === 0 && !submitting && !isScPassed;


   // Handle toggling response
   const handleToggleAnswer = (scId: string, isViolate: boolean) => {
      const currentAns = answers[scId];
      const item = items.find((i) => i.sc_id === scId);

      // If item was flagged by RFaC, prevent PIC from toggling it back to No Violation or unanswering
      const isRfacFlagged = Boolean(
         item?.response?.is_flagged_by_rfac ||
         currentAns?.remark?.includes('Flagged as violation by RFaC') ||
         item?.response?.remark?.includes('Flagged as violation by RFaC')
      );
      if (isRfacFlagged && (!isViolate || currentAns?.is_violate === isViolate)) {
         return;
      }

      // If clicking the currently selected answer, toggle to unanswer (null)
      const targetState: boolean | null = currentAns?.is_violate === isViolate ? null : isViolate;

      // If transitioning away from violation (to No Violation or Unanswered), check if an existing RTP with work exists
      if (currentAns?.is_violate === true && targetState !== true) {
         const rtp = item?.response?.rtp;
         const hasWork =
            rtp &&
            (Boolean(rtp.issue_description?.trim()) ||
               Boolean(rtp.corrective_action?.trim()) ||
               Boolean(rtp.responsible_user_id) ||
               Boolean(rtp.target_date) ||
               Boolean(rtp.completion_date) ||
               Boolean(rtp.fix_evidence_url) ||
               Boolean(rtp.completion_remark?.trim()) ||
               rtp.status === 'COMPLETED' ||
               rtp.status === 'VERIFIED');

         if (hasWork) {
            setPendingNoViolationItem({
               scId,
               scCode: item?.sc_code || 'SC',
               targetState,
            });
            return;
         }
      }

      applyToggleAnswer(scId, targetState);
   };

   const applyToggleAnswer = (scId: string, isViolate: boolean | null) => {
      setAnswers((prev) => {
         const current = prev[scId] || {
            is_violate: null,
            evidence_url: null,
            evidence_name: null,
            remark: '',
         };

         const updated = {
            ...prev,
            [scId]: {
               ...current,
               is_violate: isViolate,
            },
         };
         triggerAutoSave(updated);
         return updated;
      });
   };

   // Handle remark change
   const handleRemarkChange = (scId: string, remark: string) => {
      setAnswers((prev) => {
         const updated = {
            ...prev,
            [scId]: {
               ...prev[scId],
               remark,
            },
         };
         triggerAutoSave(updated);
         return updated;
      });
   };

   // Handle file upload
   const handleFileUpload = async (scId: string, scCode: string, file: File) => {
      try {
         setUploadingItemCode(scCode);
         setErrorMsg('');
         const res = await uploadEvidenceFile(file, 'sc');
         setAnswers((prev) => {
            const updated = {
               ...prev,
               [scId]: {
                  ...prev[scId],
                  evidence_url: res.file_url,
                  evidence_name: res.original_name,
               },
            };
            triggerAutoSave(updated);
            return updated;
         });
      } catch (err: any) {
         console.error('File upload failed:', err);
         setErrorMsg(err.response?.data?.message || 'Failed to upload file.');
      } finally {
         setUploadingItemCode(null);
      }
   };

   // Handle remove file
   const handleRemoveFile = (scId: string) => {
      const fileUrl = answers[scId]?.evidence_url;
      if (fileUrl) {
         deleteEvidenceFile(fileUrl).catch((err) =>
            console.error('Failed to physically delete SC evidence file:', err)
         );
      }
      setAnswers((prev) => {
         const updated = {
            ...prev,
            [scId]: {
               ...prev[scId],
               evidence_url: null,
               evidence_name: null,
            },
         };
         triggerAutoSave(updated);
         return updated;
      });
   };

   // Handle manual Save Draft click
   const handleSaveDraft = async () => {
      if (autoSaveTimerRef.current) {
         clearTimeout(autoSaveTimerRef.current);
      }
      await executeSaveDraft(answers, false);
   };

   // Handle Back Navigation with immediate save
   const handleBack = async () => {
      if (isDirtyRef.current) {
         await executeSaveDraft(answersRef.current, true);
      }
      navigate('/star');
   };



   // Handle Final Submit
   const handleSubmit = async () => {
      if (!labId || !data || !canSubmit) return;

      try {
         setSubmitting(true);
         setErrorMsg('');
         setSuccessMsg('');

         const payloadResponses = items.map((item) => {
            const ans = answers[item.sc_id];
            return {
               sc_item_id: item.sc_id,
               is_violate: ans?.is_violate ?? false,
               evidence_url: ans?.evidence_url
                  ? (ans?.evidence_name ? JSON.stringify({ file_url: ans.evidence_url, original_name: ans.evidence_name }) : ans.evidence_url)
                  : null,
               remark: ans?.remark || null,
            };
         });

         const res = await submitSafetyCompliance({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            responses: payloadResponses,
         });

         setPassedCycleInfo(res.data.overview.cycle);
         setShowSuccessModal(true);
      } catch (err: any) {
         console.error('Submission rejected:', err);
         setErrorMsg(
            err.response?.data?.message ||
            'Submission rejected. Ensure all 15 items have zero violations.'
         );
      } finally {
         setSubmitting(false);
      }
   };

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium text-secondary">
               {t('loading_details') || 'Loading evaluation form...'}
            </p>
         </div>
      );
   }

   if (!data) {
      return (
         <div className="w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-light-gray">
            <ShieldAlert className="mx-auto mb-3 text-red" size={48} />
            <h2 className="text-lg font-bold text-primary">{errorMsg || 'Failed to load laboratory.'}</h2>
            <button
               onClick={handleBack}
               className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
               <ChevronLeft size={18} />
               <span>Back to STAR Hub</span>
            </button>
         </div>
      );
   }

   return (
      <div className="flex flex-col gap-5 pb-4 w-full">
         {/* Top Navigation & Header */}
         <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={handleBack}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title="Back to STAR Hub"
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-primary">
                     {t('star_start_sc', 'Safety Compliance Check')}
                  </h1>
               </div>
            </div>

            {historySnapshots.length > 0 && (
               <button
                  type="button"
                  onClick={() => setIsHistoryModalOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs"
                  title={t('star_view_archived_attempt', 'View Archived Attempt')}
               >
                  <FileClock size={15} />
                  <span>{t('star_view_archived_attempt', 'View Archived Attempt')}</span>
               </button>
            )}
         </div>

          {/* Unified Sticky Floating Header & Progress Bar */}
         <div className="sticky top-4 z-40 rounded-2xl border border-light-gray bg-white/95 p-4 shadow-lg backdrop-blur-md transition-all">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8 lg:gap-12">
               <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                     <span className="text-sm font-bold text-primary">
                        {t('star_progress_title', 'Safety Compliance Progress')}
                     </span>

                     {isReadOnly ? (
                        openViolationCount > 0 ? (
                           <span className="inline-flex items-center gap-1.5 rounded-full bg-light-red px-3 py-0.5 text-xs font-bold text-red-max border border-red/30">
                              <AlertTriangle size={14} className="text-red shrink-0" />
                              <span>
                                 {hasRfacFlaggedViolation
                                    ? openViolationCount === 1
                                       ? t('star_rfac_violation_badge_single', '1 Violation Flagged by RFaC')
                                       : t('star_rfac_violation_badge_plural', {
                                          count: openViolationCount,
                                          defaultValue: `${openViolationCount} Violations Flagged by RFaC`,
                                       })
                                    : openViolationCount === 1
                                       ? t('star_violation_detected_badge', {
                                          count: openViolationCount,
                                          defaultValue: '1 Violation Declared',
                                        })
                                       : t('star_violations_detected_badge', {
                                          count: openViolationCount,
                                          defaultValue: `${openViolationCount} Violations Declared`,
                                       })}
                              </span>
                           </span>
                        ) : (
                           <span className="inline-flex items-center gap-1.5 rounded-full bg-light-green px-3 py-0.5 text-xs font-bold text-green">
                              <CheckCircle2 size={14} className="shrink-0" />
                              <span>
                                 {t('star_sc_submitted_badge', {
                                    timestamp: formatAuditTimestamp(data?.cycle?.sc_passed_at || new Date().toISOString()),
                                    defaultValue: `Submitted at ${formatAuditTimestamp(data?.cycle?.sc_passed_at || new Date().toISOString())}`,
                                 })}
                              </span>
                           </span>
                        )
                     ) : (
                        <>
                           <span className="rounded-full bg-field px-2.5 py-0.5 text-xs font-bold text-primary border border-light-gray">
                              {answeredCount} / {totalItems} {t('star_answered', 'Answered')}
                           </span>

                           {openViolationCount > 0 ? (
                              <button
                                 type="button"
                                 onClick={() => navigate(`/star/rtp/${labId}`)}
                                 className="inline-flex items-center gap-1.5 rounded-full bg-light-red hover:bg-red/20 px-3 py-0.5 text-xs font-bold text-red-max border border-red/30 transition cursor-pointer active:scale-95"
                                 title={t('star_go_to_rtp', 'Go to Corrective Action Plan (RTP)')}
                              >
                                 <AlertTriangle size={14} className="text-red shrink-0" />
                                 <span>
                                    {openViolationCount === 1
                                       ? t('star_violation_detected_badge', {
                                          count: openViolationCount,
                                          defaultValue: '1 Violation Declared',
                                       })
                                       : t('star_violations_detected_badge', {
                                          count: openViolationCount,
                                          defaultValue: `${openViolationCount} Violations Declared`,
                                       })}
                                 </span>
                              </button>
                           ) : isAllAnswered && resolvedViolationCount > 0 ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-light-green px-3 py-0.5 text-xs font-bold text-green">
                                 <CheckCircle2 size={14} />
                                 {resolvedViolationCount === 1
                                    ? t('star_sc_resolved_badge_single', 'Zero Violations • 1 Resolved via RTP')
                                    : t('star_sc_resolved_badge_plural', {
                                       count: resolvedViolationCount,
                                       defaultValue: `Zero Violations • ${resolvedViolationCount} Resolved via RTP`,
                                    })}
                              </span>
                           ) : isAllAnswered ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-light-green px-3 py-0.5 text-xs font-bold text-green">
                                 <CheckCircle2 size={14} />
                                 {t('star_no_violations_badge', 'Zero Violations (Ready to Submit)')}
                              </span>
                           ) : null}
                        </>
                     )}
                  </div>

                  {/* Visual Progress Bar */}
                  <div className="flex items-center gap-2">
                     <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-field border border-light-gray/60">
                        <div
                           className={`h-full transition-all duration-300 ${openViolationCount > 0 ? 'bg-orange' : isAllAnswered ? 'bg-green' : 'bg-primary'
                              }`}
                           style={{ width: `${progressPercentage}%` }}
                        />
                     </div>
                     <span className="shrink-0 text-xs font-bold tabular-nums text-secondary pl-1.5">
                        {progressPercentage}%
                     </span>
                  </div>

                  {/* Description inside progress bar */}
                  <p className="text-xs text-secondary leading-snug">
                     {isScPassed
                        ? openViolationCount > 0
                           ? hasRfacFlaggedViolation
                              ? openViolationCount === 1
                                 ? t('star_rfac_flagged_desc', 'RFaC has flagged 1 item as a violation. A Corrective Action Plan (RTP) is mandatory.')
                                 : t('star_rfac_flagged_desc_plural', {
                                    count: openViolationCount,
                                    defaultValue: `RFaC has flagged ${openViolationCount} items as violations. Corrective Action Plans (RTP) are mandatory.`,
                                 })
                              : openViolationCount === 1
                                 ? t('star_sc_violation_auto_created_single', '1 violation declared — Corrective Action Plan created.')
                                 : t('star_sc_violation_auto_created_plural', {
                                    count: openViolationCount,
                                    defaultValue: `${openViolationCount} violations declared — Corrective Action Plans created.`,
                                 })
                           : t('star_sc_passed_locked_desc', 'This self-evaluation has been submitted and passed. Stage 02: Self-Audit is unlocked.')
                        : openViolationCount > 0
                           ? openViolationCount === 1
                              ? t('star_sc_violation_auto_created_single', '1 violation declared — Corrective Action Plan created.')
                              : t('star_sc_violation_auto_created_plural', {
                                 count: openViolationCount,
                                 defaultValue: `${openViolationCount} violations declared — Corrective Action Plans created.`,
                              })
                           : t('star_sc_header_desc', 'Answer all 15 items honestly. Zero violations are required to unlock the Self-Audit.')}
                  </p>
               </div>

               {/* Action Buttons */}
               <div className="flex items-center gap-2.5 shrink-0">
                  {openViolationCount > 0 && (
                     <button
                        type="button"
                        onClick={() => navigate(`/star/rtp/${labId}`)}
                        className="inline-flex items-center gap-2 rounded-xl bg-red hover:bg-red-max px-4 py-2 text-xs font-bold text-white shadow-md shadow-red/25 transition active:scale-95 cursor-pointer shrink-0"
                     >
                        <span>{t('star_go_to_rtp', 'Go to Corrective Action Plan (RTP)')}</span>
                        <ArrowRight size={15} />
                     </button>
                  )}

                  {isReadOnly ? (
                     openViolationCount === 0 && (
                        <button
                           type="button"
                           onClick={() => navigate(`/star/self-audit/${labId}`)}
                           className="inline-flex items-center gap-2 rounded-xl bg-green hover:bg-[#256629] px-4 py-2 text-xs font-bold text-white shadow-md shadow-green/25 transition active:scale-95 cursor-pointer"
                        >
                           <span>{t('star_go_to_self_audit', 'Go to Stage 02: Self-Audit')}</span>
                           <ArrowRight size={15} />
                        </button>
                     )
                  ) : (
                     <>
                        <button
                           onClick={handleSaveDraft}
                           disabled={savingDraft || submitting}
                           className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-field px-4 py-2 text-xs font-semibold text-primary transition hover:bg-light-gray/60 active:scale-95 cursor-pointer disabled:opacity-50"
                        >
                           {savingDraft ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                           <span>{t('star_save_draft', 'Save Draft')}</span>
                        </button>

                        <button
                           onClick={() => setShowConfirmSubmitModal(true)}
                           disabled={!canSubmit}
                           title={
                              !canSubmit
                                 ? t('star_submit_sc_disabled_tip', 'Answer all 15 questions with No Violation to submit')
                                 : 'Submit and clear Safety Compliance Gatekeeper'
                           }
                           className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95 cursor-pointer disabled:cursor-not-allowed ${canSubmit
                              ? 'bg-green hover:bg-[#256629] shadow-green/25'
                              : 'bg-secondary/40 opacity-70 cursor-not-allowed shadow-none'
                              }`}
                        >
                           {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                           <span>{t('star_submit_sc', 'Submit Safety Compliance')}</span>
                        </button>
                     </>
                  )}
               </div>
            </div>

            {/* Notification messages */}
            {successMsg && (
               <div className="mt-2.5 rounded-xl bg-light-green px-3 py-1.5 text-xs font-semibold text-green flex items-center gap-1.5">
                  <CheckCircle2 size={14} />
                  <span>{successMsg}</span>
               </div>
            )}
            {errorMsg && (
               <div className="mt-2.5 rounded-xl bg-light-red px-3 py-1.5 text-xs font-semibold text-red-max flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>{errorMsg}</span>
               </div>
            )}
         </div>

         {/* 15 Safety Compliance Evaluation Table */}
         <div className="w-full rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse min-w-[1040px]">
                  {/* Table Header */}
                  <thead>
                     <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                        <th className="py-3.5 px-3 w-12 text-center">{t('star_th_no', 'No.')}</th>
                        <th className="py-3.5 px-4 min-w-[220px] max-w-[320px] border-l border-light-gray/50">{t('star_th_sc_item', 'Safety Compliance Item')}</th>
                        <th className="py-3.5 px-3 w-[330px] min-w-[310px] max-w-[340px] text-center border-l border-light-gray/50">{t('star_th_evaluation', 'Evaluation')}</th>
                        {isReadOnly ? (
                           <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">{t('star_th_evidence_remark', 'Evidence & Remark')}</th>
                        ) : (
                           <>
                              <th className="py-3.5 px-3 w-[200px] min-w-[180px] max-w-[200px] border-l border-light-gray/50">{t('star_th_evidence', 'Upload Evidence')}</th>
                              <th className="py-3.5 px-4 w-[240px] min-w-[210px] border-l border-light-gray/50">{t('star_th_remark', 'Remark')}</th>
                           </>
                        )}
                     </tr>
                  </thead>

                  {/* Table Body */}
                  <tbody className="divide-y divide-light-gray/70 text-xs">
                     {items.map((item, index) => {
                        const currentAns = answers[item.sc_id] || {
                           is_violate: null,
                           evidence_url: null,
                           evidence_name: null,
                           remark: '',
                        };

                        const isViolate = currentAns.is_violate === true;
                        const isComplied = currentAns.is_violate === false;
                        const rtp = item.response?.rtp;
                        const isRtpCompleted = Boolean(isViolate && rtp?.status === 'COMPLETED');
                        const isRtpVerified = Boolean(isViolate && rtp?.status === 'VERIFIED');
                        const isUploading = uploadingItemCode === item.sc_code;

                        // Multilingual criterion text resolution
                        const isBm = i18n.language === 'ms' || i18n.language === 'bm' || i18n.language?.startsWith('ms');
                        const criterionText = isBm
                           ? item.sc_item || item.sc_item_en
                           : item.sc_item_en || item.sc_item;

                        const isRfacFlagged = Boolean(
                           item.response?.is_flagged_by_rfac ||
                           currentAns.remark?.includes('Flagged as violation by RFaC') ||
                           item.response?.remark?.includes('Flagged as violation by RFaC')
                        );

                        return (
                           <tr key={item.sc_id} className="hover:bg-slate-50/50 transition">
                              {/* 1. Item Index */}
                              <td className="py-3.5 px-3 align-top text-center font-bold text-primary tabular-nums w-12">
                                 {index + 1}
                              </td>

                              {/* 2. Safety Compliance Item Text */}
                              <td className="py-3.5 px-4 align-top min-w-[220px] max-w-[320px] border-l border-light-gray/50">
                                 <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                    {criterionText}
                                 </p>
                              </td>

                              {/* 3. Evaluation Toggle */}
                              <td className="py-3.5 px-3 align-top text-center border-l border-light-gray/50 w-[330px] min-w-[310px] max-w-[340px]">
                                 <div className="flex flex-col items-center gap-1">
                                    <div
                                       className="inline-grid grid-cols-2 w-full max-w-[320px] rounded-xl bg-field p-1 border border-light-gray/80 shrink-0 gap-1"
                                       title={isRfacFlagged ? t('star_sc_flagged_locked_tip', 'RFaC marked this item as violation, a corrective action plan is mandatory.') : ''}
                                    >
                                       <button
                                          type="button"
                                          disabled={isReadOnly || isRfacFlagged}
                                          onClick={() => handleToggleAnswer(item.sc_id, false)}
                                          title={isRfacFlagged ? t('star_sc_flagged_locked_tip', 'RFaC marked this item as violation, a corrective action plan is mandatory.') : ''}
                                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition-all duration-150 text-center min-h-[38px] ${isComplied
                                             ? 'bg-green text-white shadow-xs'
                                             : isReadOnly || isRfacFlagged
                                                ? 'text-secondary/50'
                                                : 'text-secondary hover:text-green hover:bg-white/60'
                                             } ${isReadOnly || isRfacFlagged ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                                       >
                                          <CheckCircle2 size={13} className="shrink-0" />
                                          <span className="text-[11.5px] whitespace-nowrap">{t('star_no_violation', 'No Violation')}</span>
                                       </button>

                                       <button
                                          type="button"
                                          disabled={isReadOnly}
                                          onClick={() => handleToggleAnswer(item.sc_id, true)}
                                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition-all duration-150 text-center min-h-[38px] ${isRtpVerified
                                             ? 'bg-green text-white shadow-xs'
                                             : isRtpCompleted
                                                ? 'bg-purple-600 text-white shadow-xs'
                                                : isViolate
                                                   ? 'bg-red text-white shadow-xs'
                                                   : isScPassed
                                                      ? 'text-secondary/50'
                                                      : 'text-secondary hover:text-red-max hover:bg-white/60'
                                             } ${isReadOnly ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                                       >
                                          {isRtpVerified ? (
                                             <CheckCircle2 size={13} className="shrink-0" />
                                          ) : isRtpCompleted ? (
                                             <Clock size={13} className="shrink-0" />
                                          ) : (
                                             <AlertTriangle size={13} className="shrink-0" />
                                          )}
                                          {isRtpVerified ? (
                                             <span className="text-[11.5px] leading-tight text-center">
                                                <span className="block font-bold whitespace-nowrap">{t('star_violation_resolved', 'Violation Resolved')}</span>
                                                <span className="block text-[10px] font-semibold opacity-95 whitespace-nowrap">{t('star_sc_verified_bracket', '(Verified)')}</span>
                                             </span>
                                          ) : isRtpCompleted ? (
                                             <span className="text-[11.5px] leading-tight text-center">
                                                <span className="block font-bold whitespace-nowrap">{t('star_violation_resolved', 'Violation Resolved')}</span>
                                                <span className="block text-[10px] font-semibold opacity-95 whitespace-nowrap">{t('star_sc_awaiting_verification_bracket', '(Awaiting Verification)')}</span>
                                             </span>
                                          ) : (
                                             <span className="text-[11.5px] text-center whitespace-nowrap">
                                                {t('star_violation_observed', 'Violation Observed')}
                                             </span>
                                          )}
                                       </button>
                                    </div>
                                 </div>
                              </td>

                              {/* 4. Evidence & Remark (Combined if isScPassed, separate if drafting) */}
                              {isReadOnly ? (
                                 <td className="py-3.5 px-3.5 align-top w-[260px] min-w-[240px] border-l border-light-gray/50">
                                    {(() => {
                                       const clean = cleanRemark(currentAns.remark || '');
                                       const hasEv = Boolean(currentAns.evidence_url);

                                       if (!hasEv && !clean) {
                                          return (
                                             <div className="text-center">
                                                <span className="text-xs text-secondary/40 font-medium">—</span>
                                             </div>
                                          );
                                       }

                                       return (
                                          <div className="space-y-2 w-full max-w-full min-w-0">
                                             {/* Uploaded Evidence File */}
                                             {hasEv && (
                                                <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                                   <div className="group flex items-center justify-between gap-1 rounded-lg border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-2 py-1 text-xs text-primary transition shadow-2xs w-full min-w-0">
                                                      <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                                                         <Paperclip size={12} className="shrink-0 text-primary" />
                                                         <a
                                                            href={resolveAssetUrl(currentAns.evidence_url!)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="font-medium truncate hover:underline hover:text-selected text-[11.5px] block min-w-0 flex-1"
                                                            title={currentAns.evidence_name || t('star_evidence_btn', 'Evidence')}
                                                         >
                                                            {currentAns.evidence_name || t('star_evidence_btn', 'Evidence')}
                                                         </a>
                                                      </div>
                                                      <a
                                                         href={resolveAssetUrl(currentAns.evidence_url!)}
                                                         target="_blank"
                                                         rel="noreferrer"
                                                         className="text-secondary/50 hover:text-primary transition p-0.5 rounded hover:bg-light-gray/60 cursor-pointer shrink-0"
                                                         title="Open file in new tab"
                                                      >
                                                         <ExternalLink size={12} />
                                                      </a>
                                                   </div>
                                                </div>
                                             )}

                                             {/* Remark Card */}
                                             {clean && (
                                                <div className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${hasEv ? 'mt-1.5' : ''}`}>
                                                   <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                      <MessageSquare size={11} className="text-slate-600 shrink-0" />
                                                      <span>{t('star_th_remark', 'Remark')}:</span>
                                                   </div>
                                                   <p className="text-secondary pl-3">{clean}</p>
                                                </div>
                                             )}
                                          </div>
                                       );
                                    })()}
                                 </td>
                              ) : (
                                 <>
                                    {/* 4. Upload Evidence (Dedicated Column) */}
                                    <td className="py-3.5 px-3 align-top w-[200px] min-w-[180px] max-w-[200px] border-l border-light-gray/50">
                                       <div className="space-y-2 w-full max-w-full min-w-0">
                                          {/* Hidden File Input */}
                                          <input
                                             type="file"
                                             ref={(el) => {
                                                fileInputRefs.current[item.sc_id] = el;
                                             }}
                                             onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                   handleFileUpload(item.sc_id, item.sc_code, file);
                                                   e.target.value = '';
                                                }
                                             }}
                                             className="hidden"
                                          />

                                          {/* Upload Button */}
                                          <button
                                             type="button"
                                             disabled={isUploading}
                                             onClick={() => fileInputRefs.current[item.sc_id]?.click()}
                                             className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-light-gray hover:border-primary bg-slate-50/50 hover:bg-slate-100/50 px-2.5 py-1.5 text-xs font-semibold text-secondary hover:text-primary transition cursor-pointer shadow-2xs disabled:opacity-50"
                                             title={t('star_upload_evidence', 'Upload Evidence')}
                                          >
                                             {isUploading ? (
                                                <Loader2 size={12} className="animate-spin text-primary shrink-0" />
                                             ) : (
                                                <Upload size={12} className="shrink-0" />
                                             )}
                                             <span className="truncate">{t('star_upload_evidence', 'Upload Evidence')}</span>
                                             {currentAns.evidence_url && (
                                                <span className="rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-bold text-primary shrink-0">
                                                   1
                                                </span>
                                             )}
                                          </button>

                                          {/* Uploaded File List */}
                                          {currentAns.evidence_url && (
                                             <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                                <div className="group flex items-center justify-between gap-1 rounded-lg border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-2 py-1 text-xs text-primary transition shadow-2xs w-full min-w-0">
                                                   <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                                                      <Paperclip size={12} className="shrink-0 text-primary" />
                                                      <a
                                                         href={resolveAssetUrl(currentAns.evidence_url)}
                                                         target="_blank"
                                                         rel="noreferrer"
                                                         className="font-medium truncate hover:underline hover:text-selected text-[11.5px] block min-w-0 flex-1"
                                                         title={currentAns.evidence_name || t('star_evidence_btn', 'Evidence')}
                                                      >
                                                         {currentAns.evidence_name || t('star_evidence_btn', 'Evidence')}
                                                      </a>
                                                   </div>
                                                   <div className="flex items-center gap-0.5 shrink-0">
                                                      <button
                                                         type="button"
                                                         onClick={() => handleRemoveFile(item.sc_id)}
                                                         className="text-secondary/50 hover:text-red transition shrink-0 p-0.5 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                                                         title={t('star_remove_file', 'Remove File')}
                                                      >
                                                         <X size={12} />
                                                      </button>
                                                   </div>
                                                </div>
                                             </div>
                                          )}
                                       </div>
                                    </td>

                                    {/* 5. Remarks (Dedicated Column) */}
                                    <td className="h-px py-3.5 px-4 align-top w-[240px] min-w-[210px] border-l border-light-gray/50">
                                       <div className="relative w-full h-full min-h-[34px] flex flex-col justify-start group">
                                           <MessageSquare
                                              size={12}
                                              className={`absolute left-2.5 top-2.5 pointer-events-none shrink-0 transition ${
                                                 currentAns.remark?.trim()
                                                    ? 'text-primary'
                                                    : 'text-slate-400 group-focus-within:text-primary'
                                              }`}
                                           />
                                           <textarea
                                              rows={1}
                                              value={currentAns.remark || ''}
                                             onChange={(e) => handleRemarkChange(item.sc_id, e.target.value)}
                                             placeholder={t('star_remark_placeholder', 'Add any additional note/remark...')}
                                             aria-label={`Remark for safety compliance item ${index + 1}`}
                                             className={`w-full h-full min-h-[34px] overflow-y-auto rounded-r-lg border border-slate-200/80 border-l-2 border-l-slate-400 pl-7.5 pr-2.5 py-1.5 text-xs text-primary placeholder:text-secondary/50 outline-none transition shadow-2xs resize-none leading-normal break-words whitespace-pre-wrap ${currentAns.remark?.trim()
                  ? 'border-slate-300 border-l-primary bg-white'
                  : 'bg-slate-50/70'
                  } focus:bg-white focus:border-slate-300 focus:border-l-primary focus:ring-2 focus:ring-primary/10 focus:shadow-xs`}
                                          />
                                       </div>
                                    </td>
                                 </>
                              )}
                           </tr>
                        );
                     })}
                  </tbody>
               </table>
            </div>
         </div>

         {/* Step 2 Passed Celebration Modal */}
         {showSuccessModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
               <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl space-y-6 text-center animate-dropdown-fade-in">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-light-green text-green">
                     <ShieldCheck size={48} className="animate-bounce" />
                  </div>

                  <div className="space-y-2">
                     <h2 className="text-2xl font-extrabold text-primary">
                        {t('star_passed_modal_title')}
                     </h2>
                     <p className="text-sm text-secondary leading-relaxed">
                        {t('star_passed_modal_desc')}
                     </p>
                  </div>

                  <div className="rounded-2xl border border-light-gray bg-field p-4 space-y-2 text-xs text-left">
                     <div className="flex justify-between py-1 border-b border-light-gray">
                        <span className="text-secondary">Laboratory:</span>
                        <span className="font-bold text-primary">{data.lab.lab_name}</span>
                     </div>
                     <div className="flex justify-between py-1">
                        <span className="text-secondary">{t('star_passed_timestamp')}:</span>
                        <span className="font-bold text-primary">
                           {formatAuditTimestamp(passedCycleInfo?.sc_passed_at || data?.cycle?.sc_passed_at || new Date().toISOString())}
                        </span>
                     </div>
                  </div>

                  <div className="flex flex-col gap-3">
                     <button
                        onClick={() => navigate(`/star/self-audit/${labId}`)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary hover:bg-selected px-6 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-95 cursor-pointer"
                     >
                        <span>{t('star_proceed_to_step_2')}</span>
                        <ArrowRight size={16} />
                     </button>
                  </div>
               </div>
            </div>
         )}

         {/* Remove RTP Confirmation Modal (Option 2) */}
         <ConfirmModal
            open={Boolean(pendingNoViolationItem)}
            title={t('star_confirm_remove_rtp_title', 'Remove Corrective Action Plan?')}
            message={
               pendingNoViolationItem ? (
                  <span>
                     {t(
                        'star_confirm_remove_rtp_desc',
                        'Marking #{{code}} as "No Violation" will discard and remove its associated Corrective Action Plan (RTP). Do you want to proceed?',
                        { code: pendingNoViolationItem.scCode }
                     )}
                  </span>
               ) : null
            }
            confirmLabel={t('star_confirm_remove_rtp_btn', 'Yes, Remove Plan')}
            cancelLabel={t('cancel', 'Cancel')}
            onCancel={() => setPendingNoViolationItem(null)}
            onConfirm={() => {
               if (pendingNoViolationItem) {
                  applyToggleAnswer(pendingNoViolationItem.scId, pendingNoViolationItem.targetState);
                  setPendingNoViolationItem(null);
               }
            }}
         />

         {/* Confirm Submit Safety Compliance Modal */}
         <ConfirmModal
            open={showConfirmSubmitModal}
            variant="primary"
            title={t('star_confirm_submit_title', 'Submit Safety Compliance Evaluation?')}
            message={t(
               'star_confirm_submit_desc',
               'Are you sure you want to submit the Safety Compliance check? Once submitted with zero open violations, Stage 01 will be marked as passed and Stage 02 (10-Element Self-Audit) will be unlocked.'
            )}
            confirmLabel={t('star_confirm_submit_btn', 'Yes, Submit Evaluation')}
            cancelLabel={t('cancel', 'Cancel')}
            loading={submitting}
            onCancel={() => setShowConfirmSubmitModal(false)}
            onConfirm={async () => {
               setShowConfirmSubmitModal(false);
               await handleSubmit();
            }}
         />

         {/* Safety Compliance Audit History Modal */}
         <ScAuditHistoryModal
            isOpen={isHistoryModalOpen}
            onClose={() => setIsHistoryModalOpen(false)}
            historySnapshots={historySnapshots}
            labName={data?.lab?.lab_name}
         />

      </div>
   );
}