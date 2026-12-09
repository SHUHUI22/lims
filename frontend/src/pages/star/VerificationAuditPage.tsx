import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   ChevronLeft,
   ChevronDown,
   Building2,
   Calculator,
   Save,
   Send,
   AlertCircle,
   Loader2,
   Search,
   CheckCircle2,
   AlertTriangle,
   Inbox,
   Star,
   ArrowRight,
   UserCheck,
   FileClock,
   Clock,
   Lock,
} from 'lucide-react';
import {
   getVerificationAuditOverview,
   getAuditHistory,
   type StarAuditHistoryItem,
   saveVerificationAuditDraft,
   submitVerificationAudit,
   uploadEvidenceFile,
   deleteEvidenceFile,
   type VerificationAuditOverviewResponse,
   type SelfAuditResponseItem,
   type StarRtp,
} from '../../services/star';
import { VerificationAuditTable } from './components/VerificationAuditTable';
import { SelfAuditScoreModal } from './components/SelfAuditScoreModal';
import { SubmitVerificationModal } from './components/SubmitVerificationModal';
import { VerificationAuditHistoryModal } from './components/VerificationAuditHistoryModal';
import RtpModal from './components/RtpModal';
import { getUser } from '../../services/auth.storage';
import { formatDate as formatLocalizedDate } from '../../utils/dateUtils';
import { getApiErrorText, type ErrorText } from '../../utils/apiMessage';
import LoadError from '../../components/LoadError';
import { useErrorPopup } from '../../hooks/useErrorPopup';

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

const CURRENT_TIMESTAMP = Date.now();

export default function VerificationAuditPage() {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const { labId } = useParams<{ labId: string }>();
   const navigate = useNavigate();
   const [searchParams, setSearchParams] = useSearchParams();
   const yearParam = searchParams.get('year');
   const targetYear = yearParam ? parseInt(yearParam, 10) : undefined;
   const currentYear = new Date().getFullYear();

   const [loading, setLoading] = useState(true);
   const [savingDraft, setSavingDraft] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [errorMsg, setErrorMsg] = useState('');
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [successBanner, setSuccessBanner] = useState('');
   const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);

   const [data, setData] = useState<VerificationAuditOverviewResponse | null>(null);
   const [responses, setResponses] = useState<Record<string, SelfAuditResponseItem>>({});
   const [selectedElement, setSelectedElement] = useState<string>('ALL');
   const [responseFilter, setResponseFilter] = useState<'ALL' | 'UNREVIEWED' | 'DISCREPANCIES' | 'YES' | 'NO' | 'N/A'>('ALL');
   const [searchQuery, setSearchQuery] = useState('');
   const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);
   const [isConfirmSubmitOpen, setIsConfirmSubmitOpen] = useState(false);
   const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
   const [selectedRtp, setSelectedRtp] = useState<{ rtp: StarRtp | null; code: string; text: string } | null>(null);
   const [historySnapshots, setHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

   const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
   const isDirtyRef = useRef<boolean>(false);
   const responsesRef = useRef<Record<string, SelfAuditResponseItem>>({});

   const loadOverview = useCallback(async () => {
      if (!labId) return;
      try {
         setLoading(true);
         setErrorMsg('');
         setLoadError(null);
         const [res, historyRes] = await Promise.all([
            getVerificationAuditOverview(labId, targetYear),
            getAuditHistory(labId, targetYear).catch(() => ({ data: { current_attempt: 1, snapshots: [] as StarAuditHistoryItem[] } })),
         ]);
         setData(res.data);
         setHistorySnapshots(historyRes.data?.snapshots || []);

         // Populate responses state from verification_audit responses or initialize
         const initResponses: Record<string, SelfAuditResponseItem> = {};
         const serverResponses = res.data?.verification_audit?.responses || {};
         Object.keys(serverResponses).forEach((k) => {
            initResponses[k] = { ...serverResponses[k] };
         });
         setResponses(initResponses);
         responsesRef.current = initResponses;
         isDirtyRef.current = false;
      } catch (err: unknown) {
         console.error('Failed to load verification audit:', err);
         const status = (err as any)?.response?.status;
         if (status === 404) {
            setData((prev) => {
               if (!prev) return null;
               return {
                  ...prev,
                  cycle: {
                     ...prev.cycle,
                     audit_cycle_id: null as any,
                     cycle_year: targetYear || currentYear,
                     current_stage: 'NOT_STARTED' as any,
                     current_attempt: 1,
                     is_sc_pass: false,
                     sc_passed_at: null,
                     reaudit_reason: null,
                     reaudit_requested_at: null,
                     reaudit_stage: null,
                     reaudit_requested_by: null,
                     reaudit_requester_name: null,
                     started_at: null,
                     completed_at: null,
                  },
                  self_audit: {
                     ...prev.self_audit,
                     audit_id: null,
                     stage: 'SELF_AUDIT' as any,
                     status: 'NOT_STARTED' as any,
                     submitted_at: null,
                     responses: {},
                     scores: [],
                     star_rating: 0,
                  },
                  verification_audit: {
                     ...prev.verification_audit,
                     audit_id: null as any,
                     stage: 'VERIFICATION_AUDIT' as any,
                     status: 'NOT_STARTED' as any,
                     submitted_at: null,
                     assigned_auditor_id: null,
                     assigned_auditor_at: null,
                     assigned_auditor: null,
                     responses: {},
                     scores: [],
                     star_rating: 0,
                  },
                  summary: {
                     total_items: 0,
                     answered_count: 0,
                     unanswered_count: 0,
                     yes_count: 0,
                     no_count: 0,
                     na_count: 0,
                     discrepancy_count: 0,
                     is_all_answered: false,
                     is_submitted: false,
                     star_rating: 0,
                     self_audit_star_rating: 0,
                  },
                  has_unverified_rtps: false,
               };
            });
            setErrorMsg('');
            setResponses({});
            responsesRef.current = {};
            isDirtyRef.current = false;
         } else {
            setLoadError(getApiErrorText(err, 'star.verification.load_failed'));
         }
      } finally {
         setLoading(false);
      }
   }, [labId, targetYear]);

   useEffect(() => {
      if (!labId) {
         navigate('/star/assigned-audits');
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

   const availableCycles = useMemo(() => {
      return data?.available_cycles || [];
   }, [data?.available_cycles]);

   const handleSelectCycleYear = (newYear: number) => {
      setSearchParams(
         (prev) => {
            const next = new URLSearchParams(prev);
            next.set('year', String(newYear));
            return next;
         },
         { replace: true }
      );
   };

   const currentUser = getUser();
   const hasAuditorAccessRef = useRef(false);
   if (
      data?.is_appointed_auditor ||
      (data?.verification_audit?.assigned_auditor_id &&
         currentUser?.user_id === data.verification_audit.assigned_auditor_id)
   ) {
      hasAuditorAccessRef.current = true;
   }

   const isAuditor = Boolean(
      hasAuditorAccessRef.current ||
      data?.is_appointed_auditor ||
      (data?.verification_audit?.assigned_auditor_id &&
         currentUser?.user_id === data.verification_audit.assigned_auditor_id) ||
      currentUser?.role === 'SUPER_ADMIN' ||
      currentUser?.role === 'PTJ_ADMIN'
   );
   const isLabUser = !isAuditor;

   const renderCycleSelector = () => {

      const availableYears = Array.from(
         new Set(availableCycles.map((c) => c.cycle_year))
      ).sort((a, b) => b - a);

      if (availableYears.length === 0) return null;

      const cycleMap = new Map(
         availableCycles.map((c) => [c.cycle_year, c])
      );

      const activeYear = targetYear || data?.cycle?.cycle_year || currentYear;
      const selectedC = cycleMap.get(activeYear);
      const hasAward = Boolean(selectedC?.committee_decision?.awarded_star);
      let isPastCycleSelected = false;
      if (hasAward) {
         const validUntilStr = selectedC?.committee_decision?.valid_until;
         let isExpired = false;
         if (validUntilStr) {
            const d = new Date(validUntilStr);
            if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
               d.setHours(23, 59, 59, 999);
            }
            isExpired = d.getTime() < CURRENT_TIMESTAMP;
         }
         isPastCycleSelected = isExpired;
      } else {
         isPastCycleSelected = !(activeYear >= currentYear || !selectedC?.completed_at);
      }

      return (
         <div
            className={`relative inline-flex items-center h-9 rounded-xl shadow-2xs transition ${isPastCycleSelected
                  ? 'bg-amber-50/80 border border-amber-300 ring-2 ring-amber-400/20'
                  : 'bg-emerald-50/70 border border-emerald-300/90 hover:border-emerald-400 ring-2 ring-emerald-500/10'
               }`}
         >
            <select
               value={activeYear}
               onChange={(e) => {
                  const newYear = parseInt(e.target.value, 10);
                  handleSelectCycleYear(newYear);
               }}
               className={`bg-transparent text-xs font-bold outline-none cursor-pointer appearance-none pl-3.5 pr-8 py-1.5 ${isPastCycleSelected ? 'text-amber-950' : 'text-emerald-950'
                  }`}
               title={t('star.common.select_audit_cycle')}
            >
               {availableYears.map((yr) => {
                  const c = cycleMap.get(yr);
                  const itemHasAward = Boolean(c?.committee_decision?.awarded_star);
                  let label: string;
                  if (itemHasAward) {
                     const validUntilStr = c?.committee_decision?.valid_until;
                     let isExpired = false;
                     if (validUntilStr) {
                        const d = new Date(validUntilStr);
                        if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
                           d.setHours(23, 59, 59, 999);
                        }
                        isExpired = d.getTime() < CURRENT_TIMESTAMP;
                     }
                     const starVal = Number(c!.committee_decision!.awarded_star).toFixed(2);
                     label = !isExpired
                        ? t('star.common.cycle_current_rating', { rating: starVal, year: yr })
                        : t('star.common.cycle_past_rating', { rating: starVal, year: yr });
                  } else {
                     label =
                        yr >= currentYear || !c?.completed_at
                           ? t('star.common.cycle_audit_in_progress', { year: yr })
                           : t('star.common.cycle_past_audit_incomplete', { year: yr });
                  }
                  return (
                     <option key={yr} value={yr} className="bg-white text-primary">
                        {label}
                     </option>
                  );
               })}
            </select>
            <span
               className={`absolute inset-y-0 right-2.5 flex items-center pointer-events-none transition-colors ${isPastCycleSelected ? 'text-amber-800' : 'text-emerald-800'
                  }`}
            >
               <ChevronDown size={14} />
            </span>
         </div>
      );
   };

   const isSubmitted = Boolean(data?.verification_audit?.status === 'SUBMITTED');
   const isLockedDueToRtps = Boolean(
      data?.has_unverified_rtps ||
      (data?.cycle && data.cycle.current_stage !== 'VERIFICATION_AUDIT' && !isSubmitted)
   );
   const isReadOnly = Boolean(
      isSubmitted ||
      isLabUser ||
      isLockedDueToRtps ||
      data?.cycle?.completed_at ||
      (targetYear && targetYear < new Date().getFullYear())
   );

   // Execute Save Draft
   const executeSaveDraft = async (
      responsesToSave: Record<string, SelfAuditResponseItem>,
      silent = false
   ) => {
      if (!labId || isReadOnly) return;
      try {
         if (!silent) setSavingDraft(true);
         setErrorMsg('');
         const payload = {
            lab_id: labId,
            responses: Object.values(responsesToSave).map((r) => ({
               checklist_item_id: r.checklist_item_id,
               audit_response: r.audit_response || null,
               audit_evidence_url: r.audit_evidence_url || null,
               remark: r.remark || null,
            })),
         };
         const res = await saveVerificationAuditDraft(payload);
         setData(res.data);
         isDirtyRef.current = false;
         if (!silent) {
            setSuccessBanner(t('star.verification.draft_saved', 'Draft saved successfully.'));
            setTimeout(() => setSuccessBanner(''), 4000);
         }
      } catch (err: unknown) {
         console.error('Failed to save draft:', err);
         if (!silent) {
            showActionError(err, 'common.save_failed', 'star.common.save_draft_failed');
         }
      } finally {
         if (!silent) setSavingDraft(false);
      }
   };

   // Debounced Auto-Save Trigger (1.2s delay)
   const triggerAutoSave = (updated: Record<string, SelfAuditResponseItem>) => {
      if (isReadOnly) return;
      isDirtyRef.current = true;
      if (autoSaveTimerRef.current) {
         clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
         void executeSaveDraft(updated, true);
      }, 1200);
   };

   // Back Navigation with immediate draft save if dirty
   const returnToStarHub = () => {
      const params = new URLSearchParams();
      if (labId) params.set('lab_id', labId);
      if (yearParam) params.set('year', yearParam);
      const query = params.toString();
      navigate(query ? `/star?${query}` : '/star');
   };

   const handleBack = async () => {
      if (isDirtyRef.current && !isReadOnly) {
         await executeSaveDraft(responsesRef.current, true);
      }
      if (isLabUser) {
         returnToStarHub();
      } else if (window.history.length > 1) {
         navigate(-1);
      } else {
         navigate('/star/assigned-audits');
      }
   };

   // Warn on tab closing before auto-save completes
   useEffect(() => {
      const handleBeforeUnload = (e: BeforeUnloadEvent) => {
         if (isDirtyRef.current) {
            e.preventDefault();
            e.returnValue = '';
         }
      };
      window.addEventListener('beforeunload', handleBeforeUnload);
      return () => {
         window.removeEventListener('beforeunload', handleBeforeUnload);
         if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
         }
      };
   }, []);

   // Handlers for answering, remarks, uploading files
   const handleAnswer = (itemId: string, answer: 'YES' | 'NO' | 'N/A') => {
      if (isSubmitted) return;
      setResponses((prev) => {
         const existing = prev[itemId] || { checklist_item_id: itemId };
         const nextAnswer = existing.audit_response === answer ? null : answer;
         const updated = {
            ...prev,
            [itemId]: {
               ...existing,
               audit_response: nextAnswer,
            },
         };
         responsesRef.current = updated;
         triggerAutoSave(updated);
         return updated;
      });
   };

   const handleRemarkChange = (itemId: string, remark: string) => {
      if (isSubmitted) return;
      setResponses((prev) => {
         const existing = prev[itemId] || { checklist_item_id: itemId };
         const updated = {
            ...prev,
            [itemId]: {
               ...existing,
               remark,
            },
         };
         responsesRef.current = updated;
         triggerAutoSave(updated);
         return updated;
      });
   };

   const handleUploadFile = async (itemId: string, _itemNumber: string, file: File) => {
      if (isSubmitted) return;
      try {
         setUploadingItemId(itemId);
         const res = await uploadEvidenceFile(file, 'verification');
         const uploadedItem = {
            file_url: res.file_url,
            original_name: file.name,
         };

         setResponses((prev) => {
            const existing = prev[itemId] || { checklist_item_id: itemId };
            const existingFiles = Array.isArray(existing.audit_evidence_url)
               ? existing.audit_evidence_url
               : [];
            const updated = {
               ...prev,
               [itemId]: {
                  ...existing,
                  audit_evidence_url: [...existingFiles, uploadedItem],
               },
            };
            responsesRef.current = updated;
            triggerAutoSave(updated);
            return updated;
         });
      } catch (err: unknown) {
         console.error('Failed to upload proof file:', err);
         showActionError(err, 'common.upload_failed', 'star.common.upload_file_failed');
      } finally {
         setUploadingItemId(null);
      }
   };

   const handleRemoveFile = async (itemId: string, fileIndex: number) => {
      if (isSubmitted) return;
      const currentFiles = responses[itemId]?.audit_evidence_url;
      if (!Array.isArray(currentFiles) || !currentFiles[fileIndex]) return;

      const fileToRemove = currentFiles[fileIndex];
      try {
         if (fileToRemove.file_url) {
            await deleteEvidenceFile(fileToRemove.file_url);
         }
      } catch (err) {
         console.warn('File removal error on storage:', err);
      }

      setResponses((prev) => {
         const existing = prev[itemId] || { checklist_item_id: itemId };
         const existingFiles = Array.isArray(existing.audit_evidence_url)
            ? existing.audit_evidence_url
            : [];
         const updatedFiles = existingFiles.filter((_, idx) => idx !== fileIndex);
         const updated = {
            ...prev,
            [itemId]: {
               ...existing,
               audit_evidence_url: updatedFiles,
            },
         };
         responsesRef.current = updated;
         triggerAutoSave(updated);
         return updated;
      });
   };

   const handleSubmit = async () => {
      if (!labId) return;
      try {
         setSubmitting(true);
         setErrorMsg('');
         const payload = {
            lab_id: labId,
            responses: Object.values(responses).map((r) => ({
               checklist_item_id: r.checklist_item_id,
               audit_response: r.audit_response || null,
               audit_evidence_url: r.audit_evidence_url || null,
               remark: r.remark || null,
            })),
         };
         const res = await submitVerificationAudit(payload);
         setData(res.data.overview);
         setIsConfirmSubmitOpen(false);
         setIsSuccessModalOpen(true);
      } catch (err: unknown) {
         console.error('Failed to submit verification audit:', err);
         showActionError(err, 'common.submit_failed', 'star.verification.submit_failed');
      } finally {
         setSubmitting(false);
      }
   };

   // Filtering checklist items
   const displayedItems = useMemo(() => {
      if (!data?.elements) return [];
      let all = data.elements.flatMap((el) => el.items);

      if (selectedElement !== 'ALL') {
         const foundEl = data.elements.find((el) => el.element_code === selectedElement);
         all = foundEl ? foundEl.items : [];
      }

      if (responseFilter === 'UNREVIEWED') {
         all = all.filter((item) => {
            const verAns = responses[item.checklist_item_id]?.audit_response || item.verification_response?.audit_response;
            return !verAns;
         });
      } else if (responseFilter === 'DISCREPANCIES') {
         all = all.filter((item) => {
            const selfAns = item.self_response?.audit_response;
            const verAns = responses[item.checklist_item_id]?.audit_response || item.verification_response?.audit_response;
            return selfAns && verAns && selfAns !== verAns;
         });
      } else if (responseFilter !== 'ALL') {
         all = all.filter((item) => {
            const verAns = responses[item.checklist_item_id]?.audit_response || item.verification_response?.audit_response;
            return verAns === responseFilter;
         });
      }

      if (searchQuery.trim()) {
         const q = searchQuery.toLowerCase();
         all = all.filter(
            (item) =>
               item.item_number.toLowerCase().includes(q) ||
               item.checklist_item.toLowerCase().includes(q) ||
               (item.sub_element_title && item.sub_element_title.toLowerCase().includes(q))
         );
      }

      return all.slice().sort((a, b) =>
         a.item_number.localeCompare(b.item_number, undefined, { numeric: true, sensitivity: 'base' })
      );
   }, [data, selectedElement, responseFilter, searchQuery, responses]);

   // Compute statistics
   const stats = useMemo(() => {
      const all = data?.elements ? data.elements.flatMap((el) => el.items) : [];
      const total = all.length;
      let answered = 0;
      let yes = 0;
      let no = 0;
      let na = 0;
      let discrepancies = 0;

      all.forEach((item) => {
         const selfAns = item.self_response?.audit_response;
         const verResp = responses[item.checklist_item_id] || item.verification_response;
         const verAns = verResp?.audit_response;

         if (verAns) {
            answered++;
            if (verAns === 'YES') yes++;
            else if (verAns === 'NO') no++;
            else if (verAns === 'N/A') na++;
         }

         if (selfAns && verAns && selfAns !== verAns) {
            discrepancies++;
         }
      });

      return {
         total,
         answered,
         unanswered: Math.max(0, total - answered),
         percent: total > 0 ? Math.round((answered / total) * 100) : 0,
         yes,
         no,
         na,
         discrepancies,
         isComplete: total > 0 && answered === total,
      };
   }, [data, responses]);

   // Real-time live score calculation for Auditor-Verified Rating
   const liveVerificationScoreCalc = useMemo(() => {
      if (!data?.elements) {
         return {
            scores: data?.verification_audit?.scores || [],
            star_rating: Number(data?.verification_audit?.star_rating || 0),
         };
      }

      const scores = data.elements.map((el) => {
         const items = el.items || [];
         const totalOriginal = items.length;
         let numOfNa = 0;
         let numYesOnly = 0;

         items.forEach((item) => {
            const resp = responses[item.checklist_item_id] || item.verification_response;
            const ans = resp?.audit_response;
            if (ans === 'N/A') numOfNa++;
            else if (ans === 'YES') numYesOnly++;
         });

         const totalAfterDeductNa = Math.max(0, totalOriginal - numOfNa);
         const percentageYes =
            totalAfterDeductNa > 0 ? Number(((numYesOnly / totalAfterDeductNa) * 100).toFixed(2)) : 0;

         let rating = 1;
         if (percentageYes >= 90) rating = 6;
         else if (percentageYes >= 80) rating = 5;
         else if (percentageYes >= 70) rating = 4;
         else if (percentageYes >= 60) rating = 3;
         else if (percentageYes >= 30) rating = 2;

         const weightage = Number(el.weightage) || 0;
         const contributionRating = Number((rating * weightage).toFixed(4));

         return {
            element_id: el.element_id,
            element_code: el.element_code,
            element_name: el.element_name,
            weightage,
            total_original_list: totalOriginal,
            num_of_na: numOfNa,
            total_list_after_deduct_na: totalAfterDeductNa,
            num_yes_only: numYesOnly,
            percentage_yes: percentageYes,
            rating,
            contribution_rating: contributionRating,
         };
      });

      const totalStar = scores.reduce((acc, s) => acc + s.contribution_rating, 0);
      return {
         scores,
         star_rating: Number(totalStar.toFixed(2)),
      };
   }, [data, responses]);

   if (loading) {
      return (
         <div className="flex h-96 w-full flex-col items-center justify-center gap-3">
            <Loader2 className="animate-spin text-teal" size={36} />
            <p className="text-xs font-semibold text-secondary">
               {t('star.verification.loading_verification', 'Loading verification workspace...')}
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
                  title={isLabUser ? t('star.common.back_to_star_hub', 'Back to STAR Hub') : t('star.verification.back_to_assigned_audits', 'Back to Assigned Audits')}
               >
                  <ChevronLeft size={20} />
               </button>
               <h1 className="text-2xl md:text-3xl font-bold text-primary">
                  {isLabUser
                     ? t('star.verification.audit_verification_findings_title', 'Audit Verification Findings')
                     : t('star.stages.stage_3_name', 'Audit Verification')}
               </h1>
            </div>
            <LoadError message={loadError} onRetry={() => void loadOverview()} />
         </div>
      );
   }

   if (!data) {
      return (
         <div className="w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-light-gray">
            <AlertCircle className="mx-auto mb-3 text-red" size={48} />
            <h2 className="text-lg font-bold text-primary">Laboratory audit not found.</h2>
            <button
               type="button"
               onClick={handleBack}
               className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
               <ChevronLeft size={18} />
               <span>{isLabUser ? t('star.common.back_to_star_hub', 'Back to STAR Hub') : t('star.verification.back_to_assigned_audits', 'Back to Assigned Audits')}</span>
            </button>
         </div>
      );
   }

   const { lab, verification_audit, self_audit, elements } = data;

   const isReadyForVerification = Boolean(
      isSubmitted ||
      data?.cycle?.completed_at ||
      (self_audit?.status === 'SUBMITTED' &&
         !data?.has_unverified_rtps &&
         (data?.cycle?.current_stage === 'VERIFICATION_AUDIT' ||
            data?.cycle?.current_stage === 'COMMITTEE_DECISION'))
   );
   const currentAttempt = data?.cycle?.current_attempt || 1;
   const isCycleInReAudit = Boolean(currentAttempt > 1 && !isReadyForVerification);
   const isNotStarted = Boolean(currentAttempt <= 1 && !isReadyForVerification);

   if (isCycleInReAudit && !isLabUser) {
      return (
         <div className="flex flex-col gap-5 pb-4 w-full">
            {/* Top Header with Back Navigation */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
               <div className="flex items-center gap-3 flex-wrap">
                  <button
                     type="button"
                     onClick={handleBack}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={isLabUser ? t('star.common.back_to_star_hub', 'Back to STAR Hub') : t('star.verification.back_to_assigned_audits', 'Back to Assigned Audits')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <div>
                     <h1 className="text-2xl md:text-3xl font-bold text-primary flex items-center gap-2.5">
                        <span>
                           {isLabUser
                              ? t('star.verification.audit_verification_findings_title', 'Audit Verification Findings')
                              : t('star.stages.stage_3_name', 'Audit Verification')}
                        </span>
                     </h1>
                  </div>
               </div>

               {/* Top Right: Lab hierarchy block & Cycle dropdown */}
               <div className="flex items-center gap-3 flex-wrap">
                  {renderCycleSelector()}
                  <div className="flex items-center gap-2 h-9 rounded-xl border border-light-gray bg-white px-2.5 shadow-2xs">
                     <div className="flex h-6 w-6 items-center justify-center rounded-md bg-light-gray text-secondary shrink-0">
                        <Building2 size={13} />
                     </div>
                     <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-secondary font-medium leading-tight">
                        <span className="text-primary font-bold">{lab.lab_name}</span>
                        {lab.faculty_name && (
                           <>
                              <span className="text-secondary/40">•</span>
                              <span className="text-primary font-semibold">{lab.faculty_name}</span>
                           </>
                        )}
                        {lab.department_name && (
                           <>
                              <span className="text-secondary/40">•</span>
                              <span>{lab.department_name}</span>
                           </>
                        )}
                     </div>
                  </div>
               </div>
            </div>

            {/* Re-Audit in Progress Card (Similar style as RFaC Tab 4) */}
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Clock size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('star.reaudit.in_progress_title', 'Re-Audit in progress')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                  {t(
                     'star.reaudit.page_desc',
                     'The previous audit was returned for re-audit. The laboratory is currently revising the findings.'
                  )}
               </p>
               {historySnapshots.length > 0 && (
                  <button
                     type="button"
                     onClick={() => setIsHistoryModalOpen(true)}
                     className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                  >
                     <FileClock size={15} />
                     <span>{t('star.common.view_archived_findings', 'View Archived Findings')}</span>
                  </button>
               )}
            </div>

            {/* Archived Attempt History Modal */}
            {isHistoryModalOpen && historySnapshots.length > 0 && (
               <VerificationAuditHistoryModal
                  isOpen={isHistoryModalOpen}
                  onClose={() => setIsHistoryModalOpen(false)}
                  historySnapshots={historySnapshots}
                  elements={data?.elements}
                  labName={lab?.lab_name}
               />
            )}
         </div>
      );
   }

   if (isNotStarted) {
      return (
         <div className="flex flex-col gap-5 pb-4 w-full">
            {/* Top Header with Back Navigation */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
               <div className="flex items-center gap-3 flex-wrap">
                  <button
                     type="button"
                     onClick={handleBack}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={isLabUser ? t('star.common.back_to_star_hub', 'Back to STAR Hub') : t('star.verification.back_to_assigned_audits', 'Back to Assigned Audits')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <div>
                     <h1 className="text-2xl md:text-3xl font-bold text-primary flex items-center gap-2.5">
                        <span>
                           {isLabUser
                              ? t('star.verification.audit_verification_findings_title', 'Audit Verification Findings')
                              : t('star.stages.stage_3_name', 'Audit Verification')}
                        </span>
                     </h1>
                  </div>
               </div>

               {/* Top Right: Actions & Lab hierarchy block */}
               <div className="flex items-center gap-3 flex-wrap">
                  {renderCycleSelector()}
                  <div className="flex items-center gap-2 h-9 rounded-xl border border-light-gray bg-white px-2.5 shadow-2xs">
                     <div className="flex h-6 w-6 items-center justify-center rounded-md bg-light-gray text-secondary shrink-0">
                        <Building2 size={13} />
                     </div>
                     <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-secondary font-medium leading-tight">
                        <span className="text-primary font-bold">{lab.lab_name}</span>
                        {lab.faculty_name && (
                           <>
                              <span className="text-secondary/40">•</span>
                              <span className="text-primary font-semibold">{lab.faculty_name}</span>
                           </>
                        )}
                        {lab.department_name && (
                           <>
                              <span className="text-secondary/40">•</span>
                              <span>{lab.department_name}</span>
                           </>
                        )}
                     </div>
                  </div>
               </div>
            </div>

            {/* Empty State Card */}
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Lock size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('star.verification.empty_title', 'Verification not started')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                  {t('star.common.awaiting_self_audit_desc', 'Awaiting lab’s Self-Audit submission before Audit Verification can proceed.')}
               </p>
            </div>
         </div>
      );
   }

   return (
      <div className="flex flex-col gap-5 pb-4 w-full">
         {errorPopup}
         {/* Top Header with Back Navigation */}
         <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
               <button
                  type="button"
                  onClick={handleBack}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={isLabUser ? t('star.common.back_to_star_hub', 'Back to STAR Hub') : t('star.verification.back_to_assigned_audits', 'Back to Assigned Audits')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-primary flex items-center gap-2.5">
                     <span>
                        {isLabUser
                           ? t('star.verification.audit_verification_findings_title', 'Audit Verification Findings')
                           : t('star.stages.stage_3_name', 'Audit Verification')}
                     </span>
                  </h1>
               </div>
            </div>

            {/* Top Right: Actions & Lab hierarchy block */}
            <div className="flex items-center gap-3 flex-wrap">
               {historySnapshots.length > 0 && (
                  <button
                     type="button"
                     onClick={() => setIsHistoryModalOpen(true)}
                     className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs"
                     title={t('star.common.view_archived_findings', 'View Archived Findings')}
                  >
                     <FileClock size={15} />
                     <span>{t('star.common.view_archived_findings', 'View Archived Findings')}</span>
                  </button>
               )}
               {renderCycleSelector()}
               <div className="flex items-center gap-2 h-9 rounded-xl border border-light-gray bg-white px-2.5 shadow-2xs">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-light-gray text-secondary shrink-0">
                     <Building2 size={13} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-secondary font-medium leading-tight">
                     <span className="text-primary font-bold">{lab.lab_name}</span>
                     {lab.faculty_name && (
                        <>
                           <span className="text-secondary/40">•</span>
                           <span className="text-primary font-semibold">{lab.faculty_name}</span>
                        </>
                     )}
                     {lab.department_name && (
                        <>
                           <span className="text-secondary/40">•</span>
                           <span>{lab.department_name}</span>
                        </>
                     )}
                  </div>
               </div>
            </div>
         </div>

         {/* Alerts (Error / Success) */}
         {errorMsg && (
            <div className="rounded-2xl border border-red/20 bg-light-red/30 p-3.5 flex items-start gap-2.5 text-xs text-red">
               <AlertCircle size={16} className="shrink-0 mt-0.5" />
               <p className="font-semibold">{errorMsg}</p>
            </div>
         )}
         {successBanner && (
            <div className="rounded-2xl border border-teal/20 bg-light-teal/50 p-3.5 flex items-start gap-2.5 text-xs text-teal font-bold animate-in fade-in">
               <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
               <p>{successBanner}</p>
            </div>
         )}


         {/* Executive Unified Outcome Card (Submitted) or Floating Progress Toolbar (In Progress) */}
         {isSubmitted ? (
            <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
               <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  {/* Zone 1: Status & Outcome */}
                  <div className="flex items-center gap-2.5 min-w-[220px]">
                     <div className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border bg-light-green text-green border-green/20">
                        <UserCheck size={18} />
                     </div>
                     <div>
                        <div className="flex items-center gap-1.5">
                           <span className="text-xs font-bold text-primary">
                              {t('star.common.audit_verified', 'Audit Verified')}
                           </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5">
                           {formatAuditTimestamp(verification_audit?.submitted_at) || '—'}
                        </p>
                     </div>
                  </div>

                  {/* Zone 2: Compliance Metrics Counter Badges */}
                  <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 shrink-0">
                     {/* Total Items */}
                     <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                        <span className="text-secondary font-medium">{t('star.common.total', 'Total')}:</span>
                        <span className="font-bold text-primary">{stats.total} {t('star.common.items', 'Items')}</span>
                     </div>

                     <div className="h-3.5 w-px bg-light-gray/80" />

                     {/* Yes Compliant */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                        <span>{stats.yes}</span>
                     </div>

                     {/* No */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                        <span>{stats.no}</span>
                     </div>

                     {/* N/A */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                        <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                        <span className="text-primary">{stats.na}</span>
                     </div>

                     {/* Revised if any */}
                     {stats.discrepancies > 0 && (
                        <>
                           <div
                              className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap"
                              title={t('star.common.revised_tooltip', "Auditor's answer differs from the lab's self-audit answer")}
                           >
                              <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                              <span className="font-medium text-secondary">{t('star.common.revised', 'Revised')}:</span>
                              <span>{stats.discrepancies}</span>
                           </div>
                        </>
                     )}
                  </div>

                  {/* Zone 3: Score Breakdown */}
                  <div className="flex items-center gap-2 shrink-0">
                     <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                        <span className="text-secondary font-medium text-[11px]">
                           {t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}:
                        </span>
                        <Star size={13} className="text-yellow fill-yellow shrink-0" />
                        <span className="text-amber-950 font-extrabold text-xs">
                           {Number(verification_audit?.star_rating ?? liveVerificationScoreCalc.star_rating).toFixed(2)}
                        </span>
                     </div>

                     <button
                        type="button"
                        onClick={() => setIsScoreModalOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                     >
                        <Calculator size={13} />
                        <span>{t('star.common.rating_breakdown', 'Rating Breakdown')}</span>
                     </button>
                  </div>
               </div>

            </div>
         ) : (
            <div className="sticky top-4 z-40 rounded-2xl border border-light-gray bg-white/95 p-4 shadow-lg backdrop-blur-md transition-all">
               <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-6">
                  {/* Progress & Live Rating Predictor */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                     <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-0.5">
                        <span className="text-sm font-bold text-primary shrink-0">
                           {t('star.verification.progress', 'Verification Progress')}
                        </span>

                        {/* Answered Count Badge */}
                        <span className="rounded-full bg-field px-2.5 py-0.5 text-xs font-bold text-primary border border-light-gray shrink-0">
                           {stats.answered} / {stats.total} {t('star.verification.reviewed', 'Reviewed')}
                        </span>

                        {/* Revised Count Badge */}
                        {stats.discrepancies > 0 && (
                           <span
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold shadow-2xs bg-light-orange/70 text-orange border border-orange/30 cursor-pointer transition hover:bg-light-orange shrink-0"
                              title={t('star.common.revised_tooltip', "Auditor's answer differs from the lab's self-audit answer")}
                           >
                              <AlertTriangle size={13} className="text-orange shrink-0" />
                              <span>
                                 {stats.discrepancies} {t('star.common.revised', 'Revised')}
                              </span>
                           </span>
                        )}

                        {/* Rating Comparison: Self-Audit Rating -> Auditor-Verified Rating */}
                        <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-0.5 text-xs shadow-2xs shrink-0 whitespace-nowrap">
                           <div className="flex items-center gap-1">
                              <span className="text-[11px] font-medium text-secondary">{t('star.common.self_audit_rating', 'Self-Audit Rating')}:</span>
                              <Star size={12} className="text-yellow fill-yellow shrink-0" />
                              <span className="font-bold text-primary tabular-nums">
                                 {self_audit?.star_rating !== undefined ? Number(self_audit.star_rating).toFixed(2) : '0.00'}
                              </span>
                           </div>
                           <span className="text-slate-400 font-bold text-xs">→</span>
                           <div className="flex items-center gap-1 text-amber-900 bg-amber-500/10 border border-amber-400/30 px-1.5 py-0.5 rounded-lg">
                              <span className="text-[11px] font-bold text-amber-900">{t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}:</span>
                              <Star size={12} className="text-yellow fill-yellow shrink-0" />
                              <span className="font-black text-amber-900 tabular-nums">
                                 {liveVerificationScoreCalc.star_rating.toFixed(2)}
                              </span>
                           </div>
                        </div>
                     </div>

                     {/* Visual Progress Bar */}
                     <div className="flex items-center gap-2">
                        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-field border border-light-gray/60">
                           <div
                              className={`h-full transition-all duration-300 ${stats.discrepancies > 0 ? 'bg-orange' : stats.isComplete ? 'bg-green' : 'bg-primary'
                                 }`}
                              style={{ width: `${stats.percent}%` }}
                           />
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-secondary pl-1.5">
                           {stats.percent}%
                        </span>
                     </div>

                     {/* Description subtitle below progress bar */}
                     <p className="text-xs text-secondary leading-snug">
                        {t('star.verification.in_progress_desc', 'Verify all 158 questions across the 10 elements and submit your findings.')}
                     </p>
                  </div>

                  {/* Right Actions: Rating Breakdown Trigger, Save Draft, Submit */}
                  <div className="flex items-center gap-2.5 shrink-0">
                     {/* Rating Breakdown Trigger Button */}
                     <button
                        type="button"
                        onClick={() => setIsScoreModalOpen(true)}
                        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-field px-4 py-2 text-xs font-semibold text-primary transition hover:bg-light-gray/60 active:scale-95 cursor-pointer"
                        title={t('star.common.view_scores_tooltip', 'Click to view full rating breakdown')}
                     >
                        <Calculator size={15} />
                        <span>{t('star.common.rating_breakdown', 'Rating Breakdown')}</span>
                     </button>

                     {/* Save Draft Button */}
                     <button
                        type="button"
                        disabled={isReadOnly || savingDraft || submitting}
                        onClick={() => void executeSaveDraft(responses, false)}
                        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-field px-4 py-2 text-xs font-semibold text-primary transition hover:bg-light-gray/60 active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                     >
                        {savingDraft ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                        <span>{t('star.common.save_draft', 'Save Draft')}</span>
                     </button>

                     {/* Submit Button */}
                     <button
                        type="button"
                        disabled={isReadOnly || !stats.isComplete || submitting}
                        onClick={() => setIsConfirmSubmitOpen(true)}
                        title={
                           isLockedDueToRtps
                              ? t('star.verification.locked_rtp_tip', 'Verification audit is locked until all RTPs are verified by RFaC')
                              : !stats.isComplete
                                 ? t('star.verification.submit_disabled_tip', { count: stats.unanswered })
                                 : t('star.verification.submit_tip', 'Submit audit verification findings')
                        }
                        className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95 cursor-pointer disabled:cursor-not-allowed ${!isReadOnly && stats.isComplete
                              ? 'bg-green hover:bg-[#256629] shadow-green/25'
                              : 'bg-secondary/40 opacity-70 cursor-not-allowed shadow-none'
                           }`}
                     >
                        {submitting ? (
                           <Loader2 size={15} className="animate-spin" />
                        ) : isLockedDueToRtps ? (
                           <Lock size={15} />
                        ) : (
                           <Send size={15} />
                        )}
                        <span>{t('star.verification.submit_verification', 'Submit Audit Verification')}</span>
                     </button>
                  </div>
               </div>
            </div>
         )}

         {/* Filter Options Toolbar */}
         <div className="bg-white p-4 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
            {/* Search Input */}
            <div className="relative min-w-[240px] flex-[1.5] flex">
               <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                  <Search size={16} />
               </span>
               <input
                  type="text"
                  placeholder={t('star.common.search_checklist_placeholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
               />
            </div>

            {/* Element Filter */}
            <div className="relative flex-1 min-w-[200px] flex">
               <select
                  value={selectedElement}
                  onChange={(e) => setSelectedElement(e.target.value)}
                  className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
               >
                  <option value="ALL">{t('star.common.all_10_elements', 'All 10 Elements')}</option>
                  {elements.map((el) => (
                     <option key={el.element_id} value={el.element_code}>
                        {el.element_code}: {el.element_name} ({Number(el.weightage) * 100}%)
                     </option>
                  ))}
               </select>
               <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Response Filter */}
            <div className="relative flex-1 min-w-[140px] flex">
               <select
                  value={responseFilter}
                  onChange={(e) =>
                     setResponseFilter(
                        e.target.value as 'ALL' | 'UNREVIEWED' | 'DISCREPANCIES' | 'YES' | 'NO' | 'N/A'
                     )
                  }
                  className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
               >
                  <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                  {(!isSubmitted || stats.unanswered > 0) && (
                     <option value="UNREVIEWED">{t('star.verification.unreviewed', 'Unreviewed')} ({stats.unanswered})</option>
                  )}
                  <option value="DISCREPANCIES">{t('star.common.revised', 'Revised')} ({stats.discrepancies})</option>
                  <option value="NO">{t('star.common.no', 'No')} ({stats.no})</option>
                  <option value="YES">{t('star.common.yes', 'Yes')} ({stats.yes})</option>
                  <option value="N/A">{t('common.not_applicable', 'N/A')} ({stats.na})</option>
               </select>
               <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Clear Filter */}
            {(selectedElement !== 'ALL' || responseFilter !== 'ALL' || searchQuery !== '') && (
               <button
                  type="button"
                  onClick={() => {
                     setSelectedElement('ALL');
                     setResponseFilter('ALL');
                     setSearchQuery('');
                  }}
                  className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
               >
                  {t('common.reset', 'Reset')}
               </button>
            )}
         </div>

         {/* 158-Item Side-by-Side Comparison Table or Empty Filter State */}
         {displayedItems.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('star.common.no_checklist_items_match', 'No checklist items match the filter criteria.')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')}
               </p>
            </div>
         ) : (
            <VerificationAuditTable
               items={displayedItems}
               responses={responses}
               readOnly={isReadOnly}
               onAnswer={handleAnswer}
               onRemarkChange={handleRemarkChange}
               onUploadFile={handleUploadFile}
               onRemoveFile={handleRemoveFile}
               uploadingItemId={uploadingItemId}
               onViewRtp={(rtp, code, text) => setSelectedRtp({ rtp, code, text })}
            />
         )}

         {/* Rating Breakdown Modal */}
         <SelfAuditScoreModal
            isOpen={isScoreModalOpen}
            onClose={() => setIsScoreModalOpen(false)}
            elementScores={
               liveVerificationScoreCalc.scores.length > 0
                  ? (liveVerificationScoreCalc.scores as unknown as typeof verification_audit.scores)
                  : verification_audit.scores || []
            }
            totalContribution={liveVerificationScoreCalc.star_rating}
            starRating={liveVerificationScoreCalc.star_rating}
            starTier={`${liveVerificationScoreCalc.star_rating.toFixed(2)} ★`}
            title={t('star.common.auditor_verified_breakdown_title', 'Auditor-Verified Rating Breakdown')}
            ratingLabel={t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}
            ratingHint={t(
               'star.common.auditor_verified_rating_hint',
               "Calculated from the auditor's verification findings, submitted for final STAR Committee endorsement."
            )}
         />

         {/* Submit Verification Audit Recommendation Modal */}
         <SubmitVerificationModal
            isOpen={isConfirmSubmitOpen}
            onClose={() => setIsConfirmSubmitOpen(false)}
            onConfirm={handleSubmit}
            isSubmitting={submitting}
            labName={lab?.lab_name || ''}
            facultyName={lab?.faculty_name || ''}
            departmentName={lab?.department_name || ''}
            location={lab?.location || ''}
            selfAuditStar={self_audit?.star_rating !== undefined ? Number(self_audit.star_rating) : 0}
            proposedStar={liveVerificationScoreCalc.star_rating}
            discrepancyCount={stats.discrepancies}
         />

         {/* Quick RTP Inspection Modal */}
         {selectedRtp && (
            <RtpModal
               isOpen={Boolean(selectedRtp)}
               onClose={() => setSelectedRtp(null)}
               rtp={selectedRtp.rtp}
               labId={labId || ''}
               statementCode={selectedRtp.code}
               statementText={selectedRtp.text}
            />
         )}

         {/* Archived Attempt History Modal */}
         {isHistoryModalOpen && historySnapshots.length > 0 && (
            <VerificationAuditHistoryModal
               isOpen={isHistoryModalOpen}
               onClose={() => setIsHistoryModalOpen(false)}
               historySnapshots={historySnapshots}
               elements={data?.elements}
               labName={lab?.lab_name}
            />
         )}

         {/* Submission Success Celebration Modal */}
         {isSuccessModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in">
               <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl space-y-6 text-center">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-light-green text-green">
                     <UserCheck size={44} className="animate-bounce" />
                  </div>

                  <div className="space-y-2">
                     <h2 className="text-2xl font-extrabold text-primary">
                        {t('star.verification.submitted_title', 'Audit Verification Submitted Successfully')}
                     </h2>
                     <p className="text-sm text-secondary leading-relaxed">
                        {t(
                           'star.verification.submitted_desc',
                           'Your verification audit findings and proposed rating have been submitted to the Committee.'
                        )}
                     </p>
                  </div>

                  <div className="rounded-2xl border border-light-gray bg-field p-4 space-y-2 text-xs text-left">
                     <div className="flex justify-between py-1 border-b border-light-gray">
                        <span className="text-secondary">{t('common.laboratory', 'Laboratory')}:</span>
                        <span className="font-bold text-primary">{lab?.lab_name}</span>
                     </div>
                     <div className="flex justify-between py-1 border-b border-light-gray">
                        <span className="text-secondary">{t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}:</span>
                        <span className="font-bold text-primary flex items-center gap-1">
                           <Star size={13} className="text-yellow fill-yellow" />
                           <span>{(verification_audit.star_rating || liveVerificationScoreCalc.star_rating).toFixed(2)}</span>
                        </span>
                     </div>
                     <div className="flex justify-between py-1">
                        <span className="text-secondary">{t('star.common.submitted_timestamp', 'Submitted Timestamp')}:</span>
                        <span className="font-bold text-primary">
                           {formatAuditTimestamp(verification_audit.submitted_at || new Date().toISOString())}
                        </span>
                     </div>
                  </div>

                  <button
                     onClick={returnToStarHub}
                     className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary hover:bg-selected px-6 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-95 cursor-pointer"
                  >
                     <span>{t('star.common.return_to_hub', 'Return to STAR Dashboard')}</span>
                     <ArrowRight size={16} />
                  </button>
               </div>
            </div>
         )}
      </div>
   );
}
