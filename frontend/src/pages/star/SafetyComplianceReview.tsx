import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   AlertTriangle,
   ArrowRight,
   CheckCircle2,
   ChevronLeft,
   ClipboardList,
   ExternalLink,
   Eye,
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
   type StarRtp,
   type StarScItem,
} from '../../services/star';
import { backendOrigin } from '../../services/auth.api';
import { getToken } from '../../services/auth.storage';
import ScAuditHistoryModal from './components/ScAuditHistoryModal';
import RtpModal from './components/RtpModal';
import { formatDate as formatLocalizedDate, formatDatetime } from '../../utils/dateUtils';
import { apiErrorMessage, getApiErrorText, type ErrorText } from '../../utils/apiMessage';
import LoadError from '../../components/LoadError';
import { useErrorPopup } from '../../hooks/useErrorPopup';
import { DOCUMENT_ACCEPT } from '../../utils/validationRules';

const cleanRemark = (str?: string | null) => {
   if (!str) return '';
   return str.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim();
};

const buildScItemPayload = (
   scId: string,
   ans: AnswerState,
   existingItem?: StarScItem
) => {
   const isRfacFlagged = Boolean(
      existingItem?.response?.is_flagged_by_rfac ||
      existingItem?.response?.remark?.includes('Flagged as violation by RFaC')
   );
   const rawRemark = cleanRemark(ans.remark);
   const finalRemark = isRfacFlagged
      ? (rawRemark ? `${rawRemark} [Flagged as violation by RFaC]` : '[Flagged as violation by RFaC]')
      : (rawRemark || null);

   return {
      sc_item_id: scId,
      is_violate: isRfacFlagged ? true : ans.is_violate,
      evidence_url: ans.evidence_url
         ? (ans.evidence_name ? JSON.stringify({ file_url: ans.evidence_url, original_name: ans.evidence_name }) : ans.evidence_url)
         : null,
      remark: finalRemark,
   };
};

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

type AnswerState = {
   is_violate: boolean | null;
   evidence_url: string | null;
   evidence_name: string | null;
   remark: string;
};

export default function SafetyComplianceReview() {
   const { t, i18n } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const { labId } = useParams<{ labId: string }>();
   const navigate = useNavigate();
   const [searchParams] = useSearchParams();
   const yearParam = searchParams.get('year');
   const targetYear = yearParam ? parseInt(yearParam, 10) : undefined;

   const [data, setData] = useState<SafetyComplianceOverviewResponse | null>(null);
   const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
   const [loading, setLoading] = useState(true);
   const [savingDraft, setSavingDraft] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [uploadingItemCode, setUploadingItemCode] = useState<string | null>(null);
   const [errorMsg, setErrorMsg] = useState('');
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [successMsg, setSuccessMsg] = useState('');
   const [showSuccessModal, setShowSuccessModal] = useState(false);
   const [showConfirmSubmitModal, setShowConfirmSubmitModal] = useState(false);
   const [passedCycleInfo, setPassedCycleInfo] = useState<{ sc_passed_at?: string | null } | null>(null);
   const [historySnapshots, setHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
   const [selectedRtp, setSelectedRtp] = useState<StarRtp | null>(null);
   const [rtpModalOpen, setRtpModalOpen] = useState(false);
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
               .map(([scId, ans]) => {
                  const item = dataRef.current?.items.find((i) => i.sc_id === scId);
                  return buildScItemPayload(scId, ans, item);
               });

            if (payloadResponses.length === 0) return;

            const res = await saveSafetyComplianceDraft({
               lab_id: labId,
               cycle_year: dataRef.current.cycle.cycle_year,
               responses: payloadResponses,
            });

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

            isDirtyRef.current = false;
            if (!silent) {
               setSuccessMsg(t('star.common.save_draft') + ' successful!');
               setTimeout(() => setSuccessMsg(''), 4000);
            }
         } catch (err: unknown) {
            console.error('Failed to save draft:', err);
            if (!silent) {
               showActionError(err, 'common.save_failed', 'star.common.save_draft_failed');
            }
         } finally {
            if (!silent) setSavingDraft(false);
         }
      },
      [labId, t, showActionError]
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
               .map(([scId, ans]) => {
                  const item = dataRef.current?.items.find((i) => i.sc_id === scId);
                  return buildScItemPayload(scId, ans, item);
               });

            if (payloadResponses.length > 0) {
               // plain fetch with keepalive so the save still goes out while the tab closes
               const token = getToken();
               fetch(`${backendOrigin}/star/safety-compliance/draft`, {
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
               .map(([scId, ans]) => {
                  const item = dataRef.current?.items.find((i) => i.sc_id === scId);
                  return buildScItemPayload(scId, ans, item);
               });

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

   const loadOverview = useCallback(async (silent = false) => {
      if (!labId) return;
      try {
         if (!silent) setLoading(true);
         setErrorMsg('');
         setLoadError(null);
         const [res, historyRes] = await Promise.all([
            getSafetyComplianceOverview(labId, targetYear),
            getAuditHistory(labId, targetYear).catch(() => ({ data: { snapshots: [] as StarAuditHistoryItem[] } })),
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
      } catch (err: unknown) {
         console.error('Failed to load Safety Compliance:', err);
         // a silent refresh keeps the form and shows the banner; a first load shows the error page
         if (silent) setErrorMsg(apiErrorMessage(err, 'star.sc.load_failed'));
         else setLoadError(getApiErrorText(err, 'star.sc.load_failed'));
      } finally {
         if (!silent) setLoading(false);
      }
   }, [labId, targetYear]);

   useEffect(() => {
      if (!labId) {
         navigate('/star');
         return;
      }

      let isMounted = true;
      Promise.resolve().then(() => {
         if (isMounted) {
            void loadOverview();
         }
      });
      return () => {
         isMounted = false;
      };
   }, [labId, navigate, loadOverview]);

   // Real-time calculation of answers and violations
   const items = data?.items || [];
   const totalItems = items.length;

   let answeredCount = 0;
   let violationCount = 0;
   let verifiedViolationCount = 0;
   let existingRtpCount = 0;
   let newRtpCount = 0;

   for (const item of items) {
      const ans = answers[item.sc_id];
      if (ans && ans.is_violate !== null) {
         answeredCount++;
         if (ans.is_violate) {
            violationCount++;
            const rtp = item.response?.rtp;
            if (rtp && rtp.status === 'VERIFIED') {
               verifiedViolationCount++;
               existingRtpCount++;
            } else {
               newRtpCount++;
            }
         }
      }
   }
   const unverifiedViolationCount = violationCount - verifiedViolationCount;

   const isScPassed = Boolean(data?.cycle?.is_sc_pass);
   const isScSubmitted = Boolean(
      data?.cycle?.sc_submitted_at ||
      data?.cycle?.sc_passed_at ||
      data?.cycle?.is_sc_pass ||
      (data?.cycle && data?.cycle.current_stage !== 'SAFETY_COMPLIANCE')
   );

   const isPastCycle = Boolean(
      (targetYear && targetYear < new Date().getFullYear()) ||
      data?.cycle?.completed_at
   );
   const isReadOnly = Boolean(isScSubmitted || isPastCycle);
   const isAllAnswered = answeredCount === totalItems && totalItems > 0;
   const progressPercentage = totalItems > 0 ? Math.round((answeredCount / totalItems) * 100) : 0;
   const canSubmit = isAllAnswered && !submitting && !isScSubmitted;

   const passedDateStr =
      data?.cycle?.sc_submitted_at ||
      data?.items?.find((i) => i.response?.submitted_at)?.response?.submitted_at ||
      data?.cycle?.sc_passed_at;
   const compliantCount = items.filter((item) => answers[item.sc_id]?.is_violate === false).length;
   const openRtpCount = items.filter(
      (item) => answers[item.sc_id]?.is_violate === true && (!item.response?.rtp || item.response.rtp.status === 'OPEN')
   ).length;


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
      } catch (err: unknown) {
         console.error('File upload failed:', err);
         showActionError(err, 'common.upload_failed', 'star.common.upload_file_failed');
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

   const returnToStarHub = () => {
      const params = new URLSearchParams();
      if (labId) params.set('lab_id', labId);
      if (yearParam) params.set('year', yearParam);
      const query = params.toString();
      navigate(query ? `/star?${query}` : '/star');
   };

   // Handle Back Navigation with immediate save
   const handleBack = async () => {
      if (isDirtyRef.current) {
         await executeSaveDraft(answersRef.current, true);
      }
      returnToStarHub();
   };



   // Handle Final Submit
   // Only reached from the confirm dialog, which the disabled Submit button guards
   const handleSubmit = async () => {
      if (!labId || !data) return;

      try {
         setSubmitting(true);
         setErrorMsg('');
         setSuccessMsg('');

         const payloadResponses = items.map((item) => {
            const ans = answers[item.sc_id] || {
               is_violate: null,
               evidence_url: null,
               evidence_name: null,
               remark: '',
            };
            return buildScItemPayload(item.sc_id, ans, item);
         });

         const res = await submitSafetyCompliance({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            responses: payloadResponses,
         });

         setPassedCycleInfo(res.data.overview.cycle);
         setShowSuccessModal(true);
      } catch (err: unknown) {
         console.error('Submission rejected:', err);
         showActionError(err, 'common.submit_failed', 'star.sc.submit_rejected');
      } finally {
         setSubmitting(false);
      }
   };

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium text-secondary">
               {t('common.loading_details') || 'Loading evaluation form...'}
            </p>
         </div>
      );
   }

   if (!data && loadError) {
      return (
         <div className="flex flex-col gap-5 pb-4 w-full">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={handleBack}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('star.common.back_to_star_hub')}
               >
                  <ChevronLeft size={20} />
               </button>
               <h1 className="text-2xl md:text-3xl font-bold text-primary">{t('star.common.start_sc', 'Safety Compliance Check')}</h1>
            </div>
            <LoadError message={loadError} onRetry={() => void loadOverview()} />
         </div>
      );
   }

   if (!data) {
      return (
         <div className="w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-light-gray">
            <ShieldAlert className="mx-auto mb-3 text-red" size={48} />
            <h2 className="text-lg font-bold text-primary">Failed to load laboratory.</h2>
            <button
               onClick={handleBack}
               className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
               <ChevronLeft size={18} />
               <span>{t('star.common.back_to_star_hub')}</span>
            </button>
         </div>
      );
   }

   return (
      <div className="flex flex-col gap-5 pb-4 w-full">
         {errorPopup}
         {/* Top Navigation & Header */}
         <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={handleBack}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('star.common.back_to_star_hub')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-primary">
                     {t('star.common.start_sc', 'Safety Compliance Check')}
                  </h1>
               </div>
            </div>

            {historySnapshots.length > 0 && (
               <button
                  type="button"
                  onClick={() => setIsHistoryModalOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs"
                  title={t('star.common.view_archived_attempt', 'View Archived Attempt')}
               >
                  <FileClock size={15} />
                  <span>{t('star.common.view_archived_attempt', 'View Archived Attempt')}</span>
               </button>
            )}
         </div>

         {/* Top Header / Progress Bar or Submitted Metric Banner */}
         {isReadOnly ? (
            <div>
               <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Zone 1: Status & Submission Metadata */}
                  <div className="flex items-center gap-2.5 min-w-[220px]">
                     <div className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border bg-light-green text-green border-green/20">
                        <ShieldCheck size={18} className="stroke-[2.2]" />
                     </div>
                     <div>
                        <div className="flex items-center gap-2">
                           <span className="text-xs font-bold text-primary">
                              {t('star.sc.submitted_title', 'Safety Compliance Submitted')}
                           </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5">
                           {passedDateStr
                              ? formatDatetime(passedDateStr)
                              : '15 Safety Compliance Items Compliant'}
                        </p>
                     </div>
                  </div>

                  {/* Zone 2: Compliance Metrics Counter Badges */}
                  <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                     {/* Total Items */}
                     <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                        <span className="text-secondary font-medium">{t('star.common.total', 'Total')}:</span>
                        <span className="font-bold text-primary">{totalItems} {t('star.common.items', 'Items')}</span>
                     </div>

                     <div className="h-3.5 w-px bg-light-gray/80" />

                     {/* Compliant */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.compliant_label', 'Compliant')}:</span>
                        <span>{compliantCount}</span>
                     </div>

                     {/* Violations */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.violations_label', 'Violations')}:</span>
                        <span>{violationCount}</span>
                     </div>

                     {/* Open RTP */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.open_rtp_label', 'Open RTP')}:</span>
                        <span>{openRtpCount}</span>
                     </div>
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
         ) : (
            <div className="sticky top-4 z-40 rounded-2xl border border-light-gray bg-white/95 p-4 shadow-lg backdrop-blur-md transition-all">
               <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8 lg:gap-12">
                  <div className="space-y-1.5 flex-1 min-w-0">
                     <div className="flex items-center gap-3 flex-wrap">
                        <span className="text-sm font-bold text-primary">
                           {t('star.sc.progress_title', 'Safety Compliance Progress')}
                        </span>

                        <span className="rounded-full bg-field px-2.5 py-0.5 text-xs font-bold text-primary border border-light-gray">
                           {answeredCount} / {totalItems} {t('star.common.answered', 'Answered')}
                        </span>

                        {violationCount > 0 ? (
                           <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold shadow-2xs ${verifiedViolationCount === violationCount
                                    ? 'bg-light-green text-green border border-green/30'
                                    : 'bg-light-orange/70 text-orange border border-orange/30'
                                 }`}
                           >
                              {verifiedViolationCount === violationCount ? (
                                 <CheckCircle2 size={13} className="text-green shrink-0" />
                              ) : (
                                 <ClipboardList size={13} className="text-orange shrink-0" />
                              )}
                              <span>
                                 {verifiedViolationCount === violationCount
                                    ? `${verifiedViolationCount} / ${violationCount} RTP Verified`
                                    : unverifiedViolationCount === 1
                                       ? t('star.common.items_requiring_rtp_single', '1 Item Requiring RTP')
                                       : t('star.common.items_requiring_rtp_plural', {
                                          count: unverifiedViolationCount,
                                          defaultValue: `${unverifiedViolationCount} Items Requiring RTP`,
                                       })}
                              </span>
                           </span>
                        ) : isAllAnswered ? (
                           <span className="inline-flex items-center gap-1.5 rounded-full bg-light-green px-3 py-0.5 text-xs font-bold text-green">
                              <CheckCircle2 size={14} />
                              {t('star.sc.no_violations_badge', 'Zero Violations')}
                           </span>
                        ) : null}
                     </div>

                     {/* Visual Progress Bar */}
                     <div className="flex items-center gap-2">
                        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-field border border-light-gray/60">
                           <div
                              className={`h-full transition-all duration-300 ${violationCount > 0 ? 'bg-orange' : isAllAnswered ? 'bg-green' : 'bg-primary'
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
                        {t('star.sc.header_desc', 'Answer all 15 items honestly.')}
                     </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2.5 shrink-0">
                     <button
                        onClick={handleSaveDraft}
                        disabled={savingDraft || submitting}
                        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-field px-4 py-2 text-xs font-semibold text-primary transition hover:bg-light-gray/60 active:scale-95 cursor-pointer disabled:opacity-50"
                     >
                        {savingDraft ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                        <span>{t('star.common.save_draft', 'Save Draft')}</span>
                     </button>

                     <button
                        onClick={() => setShowConfirmSubmitModal(true)}
                        disabled={!canSubmit}
                        title={
                           !canSubmit
                              ? t('star.sc.submit_sc_disabled_tip', 'Answer all 15 questions to submit')
                              : t('star.sc.submit_sc', 'Submit Safety Compliance')
                        }
                        className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95 cursor-pointer disabled:cursor-not-allowed ${canSubmit
                           ? 'bg-green hover:bg-[#256629] shadow-green/25'
                           : 'bg-secondary/40 opacity-70 cursor-not-allowed shadow-none'
                           }`}
                     >
                        {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                        <span>{t('star.sc.submit_sc', 'Submit Safety Compliance')}</span>
                     </button>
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
         )}

         {/* 15 Safety Compliance Evaluation Table */}
         <div className="w-full rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse min-w-[1100px]">
                  {/* Table Header */}
                  <thead>
                     <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                        <th className="py-3.5 px-3 w-12 text-center">{t('star.table.no', 'No.')}</th>
                        <th className="py-3.5 px-4 min-w-[220px] max-w-[320px] border-l border-light-gray/50">{t('star.table.sc_item', 'Safety Compliance Item')}</th>
                        <th className="py-3.5 px-3 w-[330px] min-w-[310px] max-w-[340px] text-center border-l border-light-gray/50">{t('star.table.evaluation', 'Evaluation')}</th>
                        {isReadOnly ? (
                           <>
                              <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">{t('star.table.evidence_remark', 'Evidence & Remark')}</th>
                              <th className="py-3.5 px-2 w-[115px] min-w-[105px] text-center border-l border-light-gray/50">{t('star.table.rtp', 'RTP')}</th>
                           </>
                        ) : (
                           <>
                              <th className="py-3.5 px-3 w-[200px] min-w-[180px] max-w-[200px] border-l border-light-gray/50">{t('star.common.evidence', 'Upload Evidence')}</th>
                              <th className="py-3.5 px-4 w-[240px] min-w-[210px] border-l border-light-gray/50">{t('common.remark', 'Remark')}</th>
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
                                 <div className="flex flex-col gap-1.5">
                                    <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                       {criterionText}
                                    </p>
                                    {isRfacFlagged && (
                                       <span className="inline-flex items-center gap-1.5 self-start px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-light-red text-red border border-red/25 shadow-2xs">
                                          <AlertTriangle size={11} className="shrink-0 text-red" />
                                          <span>{t('star.sc.flagged_by_rfac', 'Flagged by RFaC')}</span>
                                       </span>
                                    )}
                                 </div>
                              </td>

                              {/* 3. Evaluation Toggle */}
                              <td className="py-3.5 px-3 align-top text-center border-l border-light-gray/50 w-[330px] min-w-[310px] max-w-[340px]">
                                 <div className="flex items-center justify-center">
                                    <div
                                       className="inline-grid grid-cols-2 w-full max-w-[320px] rounded-xl bg-field p-1 border border-light-gray/80 shrink-0 gap-1"
                                       title={isRfacFlagged ? t('star.sc.flagged_locked_tip', 'RFaC marked this item as violation, a corrective action plan is mandatory.') : ''}
                                    >
                                       <button
                                          type="button"
                                          disabled={isReadOnly || isRfacFlagged}
                                          onClick={() => handleToggleAnswer(item.sc_id, false)}
                                          title={isRfacFlagged ? t('star.sc.flagged_locked_tip', 'RFaC marked this item as violation, a corrective action plan is mandatory.') : ''}
                                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition-all duration-150 text-center min-h-[38px] ${isComplied
                                             ? 'bg-green text-white shadow-xs'
                                             : isReadOnly || isRfacFlagged
                                                ? 'text-secondary/50'
                                                : 'text-secondary hover:text-green hover:bg-white/60'
                                             } ${isReadOnly || isRfacFlagged ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                                       >
                                          <CheckCircle2 size={13} className="shrink-0" />
                                          <span className="text-[11.5px] whitespace-nowrap">{t('star.common.no_violation', 'No Violation')}</span>
                                       </button>

                                       <button
                                          type="button"
                                          disabled={isReadOnly}
                                          onClick={() => handleToggleAnswer(item.sc_id, true)}
                                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition-all duration-150 text-center min-h-[38px] ${isViolate
                                             ? 'bg-red text-white shadow-xs'
                                             : isScPassed
                                                ? 'text-secondary/50'
                                                : 'text-secondary hover:text-red-max hover:bg-white/60'
                                             } ${isReadOnly ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                                       >
                                          <AlertTriangle size={13} className="shrink-0" />
                                          <span className="text-[11.5px] text-center whitespace-nowrap">
                                             {t('star.sc.violation_observed', 'Violation Observed')}
                                          </span>
                                       </button>
                                    </div>
                                 </div>
                              </td>

                              {/* 4. Evidence & Remark (Combined if isScPassed, separate if drafting) */}
                              {isReadOnly ? (
                                 <>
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
                                                               title={currentAns.evidence_name || t('star.common.evidence', 'Evidence')}
                                                            >
                                                               {currentAns.evidence_name || t('star.common.evidence', 'Evidence')}
                                                            </a>
                                                         </div>
                                                         <a
                                                            href={resolveAssetUrl(currentAns.evidence_url!)}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="text-secondary/50 hover:text-primary transition p-0.5 rounded hover:bg-light-gray/60 cursor-pointer shrink-0"
                                                            title={t('common.open_file_new_tab')}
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
                                                         <span>{t('common.remark', 'Remark')}:</span>
                                                      </div>
                                                      <p className="text-secondary pl-3">{clean}</p>
                                                   </div>
                                                )}
                                             </div>
                                          );
                                       })()}
                                    </td>

                                    {/* 5. RTP (Only in submitted / read-only view) */}
                                    <td className="py-3.5 px-2 text-center align-top whitespace-nowrap w-[115px] min-w-[105px] border-l border-light-gray/50">
                                       {rtp ? (
                                          <button
                                             type="button"
                                             onClick={() => {
                                                setSelectedRtp({
                                                   ...rtp,
                                                   statement_code: item.sc_code,
                                                   statement_text: item.sc_item,
                                                   statement_text_en: item.sc_item_en,
                                                   violation_remark: item.response?.remark || rtp.violation_remark,
                                                });
                                                setRtpModalOpen(true);
                                             }}
                                             className={`inline-flex items-center justify-center gap-1.5 font-bold text-[10.5px] w-24 py-1 rounded-lg border transition shadow-2xs cursor-pointer active:scale-95 ${rtp.status === 'VERIFIED'
                                                ? 'bg-light-green text-green border-green/30 hover:bg-green/15'
                                                : rtp.status === 'COMPLETED'
                                                   ? 'bg-light-purple text-purple border-purple/30 hover:bg-purple/15'
                                                   : 'bg-light-orange text-orange border-orange/30 hover:bg-orange/15'
                                                }`}
                                             title={t('star.common.click_view_rtp', 'Click to view & manage Corrective Action Plan')}
                                          >
                                             <Eye size={12} className="shrink-0" />
                                             <span>
                                                {rtp.status === 'COMPLETED'
                                                   ? t('common.submitted', 'Submitted')
                                                   : rtp.status === 'VERIFIED'
                                                      ? t('star.common.status_verified', 'Verified')
                                                      : t('star.rtp.status_open', 'Open')}
                                             </span>
                                          </button>
                                       ) : (
                                          <span className="text-xs text-secondary/40 font-medium">—</span>
                                       )}
                                    </td>
                                 </>
                              ) : (
                                 <>
                                    {/* 4. Upload Evidence (Dedicated Column) */}
                                    <td className="py-3.5 px-3 align-top w-[200px] min-w-[180px] max-w-[200px] border-l border-light-gray/50">
                                       <div className="space-y-2 w-full max-w-full min-w-0">
                                          {/* Hidden File Input */}
                                          <input
                                             type="file"
                                             accept={DOCUMENT_ACCEPT}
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
                                             title={t('star.common.upload_evidence', 'Upload Evidence')}
                                          >
                                             {isUploading ? (
                                                <Loader2 size={12} className="animate-spin text-primary shrink-0" />
                                             ) : (
                                                <Upload size={12} className="shrink-0" />
                                             )}
                                             <span className="truncate">{t('star.common.upload_evidence', 'Upload Evidence')}</span>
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
                                                         title={currentAns.evidence_name || t('star.common.evidence', 'Evidence')}
                                                      >
                                                         {currentAns.evidence_name || t('star.common.evidence', 'Evidence')}
                                                      </a>
                                                   </div>
                                                   <div className="flex items-center gap-0.5 shrink-0">
                                                      <button
                                                         type="button"
                                                         onClick={() => handleRemoveFile(item.sc_id)}
                                                         className="text-secondary/50 hover:text-red transition shrink-0 p-0.5 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                                                         title={t('common.remove', 'Remove File')}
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
                                             className={`absolute left-2.5 top-2.5 pointer-events-none shrink-0 transition ${currentAns.remark?.trim()
                                                   ? 'text-primary'
                                                   : 'text-slate-400 group-focus-within:text-primary'
                                                }`}
                                          />
                                          <textarea
                                             rows={1}
                                             value={currentAns.remark || ''}
                                             onChange={(e) => handleRemarkChange(item.sc_id, e.target.value)}
                                             placeholder={t('star.common.remark_placeholder', 'Add any additional note/remark...')}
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

         {/* Step 2 Passed / Post-Submitted Modal */}
         {showSuccessModal && (() => {
            const hasViolations = violationCount > 0;
            return (
               <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
                  <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl space-y-6 text-center animate-dropdown-fade-in">
                     <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-light-green text-green">
                        <ShieldCheck size={48} className="animate-bounce" />
                     </div>

                     <div className="space-y-2">
                        <h2 className="text-2xl font-extrabold text-primary">
                           {hasViolations
                              ? t('star.sc.submitted_success_title', 'Safety Compliance Submitted Successfully')
                              : t('star.sc.passed_modal_title', 'Safety Compliance Passed')}
                        </h2>
                        <p className="text-sm text-secondary leading-relaxed">
                           {hasViolations
                              ? t(
                                 'star.sc.submitted_with_violations_desc',
                                 'Your Safety Compliance check has been submitted. To proceed to Self-Audit , please complete and submit the Corrective Action Plan (RTP). Stage 02 (Self-Audit) will be unlocked once all RTPs have been verified.'
                              )
                              : t('star.sc.passed_modal_desc', 'Your laboratory has successfully passed the UM OSHE Safety Compliance with 0 violations.')}
                        </p>
                     </div>

                     <div className="rounded-2xl border border-light-gray bg-field p-4 space-y-2 text-xs text-left">
                        <div className="flex justify-between py-1 border-b border-light-gray">
                           <span className="text-secondary">{t('common.laboratory')}:</span>
                           <span className="font-bold text-primary">{data.lab.lab_name}</span>
                        </div>
                        <div className="flex justify-between py-1">
                           <span className="text-secondary">{t('star.sc.passed_timestamp', 'Submitted At')}:</span>
                           <span className="font-bold text-primary">
                              {formatAuditTimestamp(passedCycleInfo?.sc_passed_at || data.cycle?.sc_passed_at || new Date().toISOString())}
                           </span>
                        </div>
                     </div>

                     <div className="flex flex-col gap-3">
                        {hasViolations ? (
                           <button
                              onClick={returnToStarHub}
                              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary hover:bg-selected px-6 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-95 cursor-pointer"
                           >
                              <span>{t('star.common.return_to_hub', 'Return to STAR Dashboard')}</span>
                              <ArrowRight size={16} />
                           </button>
                        ) : (
                           <button
                              onClick={() =>
                                 navigate(
                                    `/star/self-audit/${labId}${
                                       yearParam ? `?year=${yearParam}` : ''
                                    }`
                                 )
                              }
                              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary hover:bg-selected px-6 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-95 cursor-pointer"
                           >
                              <span>{t('star.sc.proceed_to_step_2', 'Proceed to Next Stage: Self-Audit')}</span>
                              <ArrowRight size={16} />
                           </button>
                        )}
                     </div>
                  </div>
               </div>
            );
         })()}

         {/* Remove RTP Confirmation Modal (Option 2) */}
         <ConfirmModal
            open={Boolean(pendingNoViolationItem)}
            title={t('star.rtp.confirm_remove_title', 'Remove Corrective Action Plan?')}
            message={
               pendingNoViolationItem ? (
                  <span>
                     {t(
                        'star.rtp.confirm_remove_desc',
                        'Marking #{{code}} as "No Violation" will discard and remove its associated Corrective Action Plan (RTP). Do you want to proceed?',
                        { code: pendingNoViolationItem.scCode }
                     )}
                  </span>
               ) : null
            }
            confirmLabel={t('star.rtp.confirm_remove_btn', 'Yes, Remove Plan')}
            cancelLabel={t('common.cancel', 'Cancel')}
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
            title={t('star.sc.confirm_submit_title', 'Submit Safety Compliance Evaluation?')}
            message={
               <div className="space-y-2.5 text-secondary leading-relaxed">
                  <p>
                     {t(
                        'star.sc.confirm_submit_desc',
                        'Are you sure you want to submit the Safety Compliance check?'
                     )}
                  </p>
                  {newRtpCount > 0 && (
                     <div className="rounded-xl bg-light-orange/70 border border-orange/30 p-3 text-orange text-left text-xs space-y-1">
                        <div className="flex gap-1.5 font-bold">
                           <ClipboardList size={14} className="text-orange shrink-0" />
                           <span>
                              {newRtpCount === 1
                                 ? t('star.common.items_requiring_rtp_single', '1 Item Requiring RTP')
                                 : t('star.common.items_requiring_rtp_plural', {
                                    count: newRtpCount,
                                    defaultValue: `${newRtpCount} Items Requiring RTP`,
                                 })}
                           </span>
                        </div>
                        <p className="text-secondary leading-snug">
                           {existingRtpCount > 0
                              ? (newRtpCount === 1
                                 ? t('star.rtp.confirm_submit_mixed_single', {
                                    count: newRtpCount,
                                    existingCount: existingRtpCount,
                                    defaultValue: `Submitting will create 1 new Corrective Action Plan (RTP) record. ${existingRtpCount} existing RTP records will be retained.`,
                                 })
                                 : t('star.rtp.confirm_submit_mixed_plural', {
                                    count: newRtpCount,
                                    existingCount: existingRtpCount,
                                    defaultValue: `Submitting will create ${newRtpCount} new Corrective Action Plan (RTP) records. ${existingRtpCount} existing RTP records will be retained.`,
                                 }))
                              : (newRtpCount === 1
                                 ? t(
                                    'star.rtp.confirm_submit_desc_single',
                                    'Submitting will automatically create 1 Corrective Action Plan (RTP) record that must be addressed.'
                                 )
                                 : t('star.rtp.confirm_submit_desc_plural', {
                                    count: newRtpCount,
                                    defaultValue: `Submitting will automatically create ${newRtpCount} Corrective Action Plan (RTP) records that must be addressed.`,
                                 }))}
                        </p>
                     </div>
                  )}
               </div>
            }
            confirmLabel={t('star.sc.confirm_submit_btn', 'Yes, Submit Evaluation')}
            cancelLabel={t('common.cancel', 'Cancel')}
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
            labName={data.lab?.lab_name}
            labId={labId}
            masterItems={data.items}
         />

         {/* Quick RTP Inspection & Submission Modal */}
         {rtpModalOpen && selectedRtp && (
            <RtpModal
               isOpen={rtpModalOpen}
               onClose={() => {
                  setRtpModalOpen(false);
                  setSelectedRtp(null);
               }}
               rtp={selectedRtp}
               labId={labId || ''}
               isRfacReviewer={false}
               onRtpUpdated={() => {
                  setRtpModalOpen(false);
                  setSelectedRtp(null);
                  void loadOverview(true);
               }}
            />
         )}

      </div>
   );
}