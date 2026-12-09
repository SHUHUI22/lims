import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   AlertTriangle,
   FileClock,
   ArrowRight,
   Calculator,
   CheckCircle2,
   ChevronLeft,
   ClipboardList,
   FileCheck,
   Loader2,
   Lock,
   Save,
   Send,
   ShieldAlert,
   Star,
   X,
   Search,
   ChevronDown,
   Inbox,
} from 'lucide-react';
import {
   getSelfAuditOverview,
   saveSelfAuditDraft,
   submitSelfAudit,
   uploadEvidenceFile,
   deleteEvidenceFile,
   getAuditHistory,
   type SelfAuditOverviewResponse,
   type SelfAuditResponseItem,
   type StarElement,
   type StarAuditHistoryItem,
} from '../../services/star';
import { SelfAuditTable } from './components/SelfAuditTable';
import { SelfAuditScoreModal } from './components/SelfAuditScoreModal';
import { SelfAuditHistoryModal } from './components/SelfAuditHistoryModal';
import ConfirmModal from '../../components/ConfirmModal';
import { formatDate as formatLocalizedDate, formatDatetime } from '../../utils/dateUtils';
import { apiErrorMessage, getApiCode, getApiErrorText, type ErrorText } from '../../utils/apiMessage';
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

export default function SelfAuditPage() {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const { labId } = useParams<{ labId: string }>();
   const navigate = useNavigate();
   const [searchParams] = useSearchParams();
   const yearParam = searchParams.get('year');
   const targetYear = yearParam ? parseInt(yearParam, 10) : undefined;

   const [data, setData] = useState<SelfAuditOverviewResponse | null>(null);
   const [loading, setLoading] = useState(true);
   const [savingDraft, setSavingDraft] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [successMsg, setSuccessMsg] = useState('');
   const [errorMsg, setErrorMsg] = useState('');
   const [loadErrorCode, setLoadErrorCode] = useState<string | undefined>();
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);

   // Filter and search state
   const [selectedElement, setSelectedElement] = useState<string>('ALL');
   const [responseFilter, setResponseFilter] = useState<'ALL' | 'UNANSWERED' | 'NO' | 'YES' | 'N/A'>('ALL');
   const [searchQuery, setSearchQuery] = useState<string>('');

   // Local editable state for responses: { [checklist_item_id]: SelfAuditResponseItem }
   const [localResponses, setLocalResponses] = useState<Record<string, SelfAuditResponseItem>>({});
   const localResponsesRef = useRef<Record<string, SelfAuditResponseItem>>({});
   localResponsesRef.current = localResponses;

   const isDirtyRef = useRef(false);
   const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

   // Score Modal & Confirm Submit Modal State
   const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);
   const [isConfirmSubmitOpen, setIsConfirmSubmitOpen] = useState(false);
   const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
   const [historySnapshots, setHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
   const [pendingRemoveRtpItem, setPendingRemoveRtpItem] = useState<{
      itemId: string;
      itemNumber: string;
      nextAnswer: 'YES' | 'NO' | 'N/A' | null;
      isVerified?: boolean;
   } | null>(null);

   // Load Self-Audit Overview
   const loadOverview = useCallback(async () => {
      if (!labId) return;
      try {
         setLoading(true);
         setErrorMsg('');
         setLoadErrorCode(undefined);
         setLoadError(null);
         const [res, historyRes] = await Promise.all([
            getSelfAuditOverview(labId, targetYear),
            getAuditHistory(labId, targetYear).catch(() => ({ data: { snapshots: [] as StarAuditHistoryItem[] } })),
         ]);
         setData(res.data);
         setHistorySnapshots(historyRes.data?.snapshots || []);
         setLocalResponses(res.data.responses || {});
      } catch (err: any) {
         console.error('Failed to load Self-Audit overview:', err);
         setErrorMsg(apiErrorMessage(err, 'star.self_audit.load_failed'));
         setLoadErrorCode(getApiCode(err));
         setLoadError(getApiErrorText(err, 'star.self_audit.load_failed'));
      } finally {
         setLoading(false);
      }
   }, [labId, targetYear]);

   useEffect(() => {
      void loadOverview();
   }, [loadOverview]);

   // Execute Save Draft
   const executeSaveDraft = async (responsesToSave: Record<string, SelfAuditResponseItem>, silent = false) => {
      if (!labId) return;
      try {
         if (!silent) setSavingDraft(true);
         setErrorMsg('');
         setSuccessMsg('');
         const payloadResponses = Object.values(responsesToSave).map((r) => ({
            checklist_item_id: r.checklist_item_id,
            audit_response: r.audit_response || null,
            audit_evidence_url: r.audit_evidence_url || null,
            remark: r.remark || null,
         }));

         const res = await saveSelfAuditDraft({
            lab_id: labId,
            responses: payloadResponses,
         });

         setData(res.data);
         // Keep RTP references in localResponses synchronized
         setLocalResponses((prev) => {
            const merged = { ...prev };
            if (res.data?.responses) {
               for (const [id, serverResp] of Object.entries(res.data.responses)) {
                  if (merged[id]) {
                     merged[id] = {
                        ...merged[id],
                        audit_response_id: (serverResp as any).audit_response_id,
                        rtp: (serverResp as any).rtp || null,
                     };
                  }
               }
            }
            return merged;
         });

         isDirtyRef.current = false;
         if (!silent) {
            setSuccessMsg(t('star.common.save_draft', 'Save Draft') + ' successful!');
            setTimeout(() => setSuccessMsg(''), 4000);
         }
      } catch (err: any) {
         console.error('Failed to save draft:', err);
         if (!silent) {
            showActionError(err, 'common.save_failed', 'star.common.save_draft_failed');
         }
      } finally {
         if (!silent) setSavingDraft(false);
      }
   };

   // Debounced Auto-Save Trigger
   const triggerAutoSave = (updated: Record<string, SelfAuditResponseItem>) => {
      isDirtyRef.current = true;
      localResponsesRef.current = updated;
      if (autoSaveTimerRef.current) {
         clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
         void executeSaveDraft(updated, true);
      }, 1000);
   };

   // Warn on tab close/reload if unsaved draft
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

   // Apply answer change helper
   const applyAnswerChange = (itemId: string, nextAnswer: 'YES' | 'NO' | 'N/A' | null) => {
      setLocalResponses((prev) => {
         const current = prev[itemId] || { checklist_item_id: itemId };
         const updated = {
            ...prev,
            [itemId]: {
               ...current,
               audit_response: nextAnswer,
               rtp: nextAnswer === 'NO' ? current.rtp : null,
            },
         };
         triggerAutoSave(updated);
         return updated;
      });
   };

   // Answer change handler (with smart RTP removal confirmation)
   const handleAnswer = (itemId: string, answer: 'YES' | 'NO' | 'N/A') => {
      if (isLocked) return;
      const current = localResponses[itemId] || { checklist_item_id: itemId };
      const nextAnswer = current.audit_response === answer ? null : answer;

      // If transitioning away from 'NO' (to 'YES', 'N/A', or null), check if an existing RTP with work exists
      if (current.audit_response === 'NO' && nextAnswer !== 'NO') {
         const rtp = current.rtp || data?.responses?.[itemId]?.rtp;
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
            let itemNumber = '';
            for (const el of data?.elements || []) {
               const found = el.checklist_items.find((i) => i.checklist_item_id === itemId);
               if (found) {
                  itemNumber = found.item_number;
                  break;
               }
            }
            setPendingRemoveRtpItem({
               itemId,
               itemNumber: itemNumber || 'item',
               nextAnswer,
               isVerified: rtp.status === 'VERIFIED',
            });
            return;
         }
      }

      applyAnswerChange(itemId, nextAnswer);
   };

   // File upload handler
   const handleUploadFile = async (itemId: string, _itemNumber: string, file: File) => {
      if (isLocked) return;
      try {
         setUploadingItemId(itemId);
         setErrorMsg('');
         const res = await uploadEvidenceFile(file, 'self-audit');
         setLocalResponses((prev) => {
            const current = prev[itemId] || { checklist_item_id: itemId };
            const existingFiles = Array.isArray(current.audit_evidence_url)
               ? current.audit_evidence_url
               : current.audit_evidence_url && typeof current.audit_evidence_url === 'object'
                  ? [current.audit_evidence_url as any]
                  : [];

            const updatedFiles = [
               ...existingFiles,
               {
                  file_url: res.file_url,
                  original_name: res.original_name || file.name,
               },
            ];

            const updated = {
               ...prev,
               [itemId]: {
                  ...current,
                  audit_evidence_url: updatedFiles,
               },
            };
            triggerAutoSave(updated);
            return updated;
         });
      } catch (err: any) {
         console.error('File upload failed:', err);
         showActionError(err, 'common.upload_failed', 'star.common.upload_evidence_failed');
      } finally {
         setUploadingItemId(null);
      }
   };

   // File remove handler
   const handleRemoveFile = (itemId: string, fileIndex: number) => {
      if (isLocked) return;
      setLocalResponses((prev) => {
         const current = prev[itemId];
         if (!current) return prev;

         const existingFiles = Array.isArray(current.audit_evidence_url)
            ? current.audit_evidence_url
            : current.audit_evidence_url && typeof current.audit_evidence_url === 'object'
               ? [current.audit_evidence_url as any]
               : [];

         const fileToRemove = existingFiles[fileIndex];
         if (fileToRemove?.file_url) {
            deleteEvidenceFile(fileToRemove.file_url).catch((err) =>
               console.error('Failed to physically delete evidence file:', err)
            );
         }

         const updatedFiles = existingFiles.filter((_, idx) => idx !== fileIndex);
         const updated = {
            ...prev,
            [itemId]: {
               ...current,
               audit_evidence_url: updatedFiles.length > 0 ? updatedFiles : null,
            },
         };
         triggerAutoSave(updated);
         return updated;
      });
   };

   // Remark change handler
   const handleRemarkChange = (itemId: string, remark: string) => {
      if (isLocked) return;
      setLocalResponses((prev) => {
         const current = prev[itemId] || { checklist_item_id: itemId };
         const updated = {
            ...prev,
            [itemId]: {
               ...current,
               remark,
            },
         };
         triggerAutoSave(updated);
         return updated;
      });
   };

   // Submit Self-Audit Final Handler
   const handleSubmit = async () => {
      if (!labId || isLocked) return;
      try {
         setSubmitting(true);
         setErrorMsg('');
         const payloadResponses = Object.values(localResponsesRef.current).map((r) => ({
            checklist_item_id: r.checklist_item_id,
            audit_response: r.audit_response || null,
            audit_evidence_url: r.audit_evidence_url || null,
            remark: r.remark || null,
         }));

         const res = await submitSelfAudit({
            lab_id: labId,
            responses: payloadResponses,
         });

         setData(res.data.overview);
         setIsConfirmSubmitOpen(false);
         setIsSuccessModalOpen(true);
      } catch (err: any) {
         console.error('Submission failed:', err);
         showActionError(err, 'common.submit_failed', 'star.self_audit.submit_failed');
      } finally {
         setSubmitting(false);
      }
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
         if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
         }
         await executeSaveDraft(localResponsesRef.current, true);
      }
      returnToStarHub();
   };

   // Current active element if a single element is selected
   const currentElement: StarElement | undefined = data?.elements.find(
      (el) => el.element_id === selectedElement || el.element_code === selectedElement
   );

   // Filtered items across elements based on search query, element filter, and response filter
   const filteredItems = useMemo(() => {
      if (!data?.elements) return [];
      const query = searchQuery.trim().toLowerCase();

      const formatSearchable = (val: any): string => {
         if (!val) return '';
         if (typeof val === 'string') return val.toLowerCase();
         if (Array.isArray(val)) return val.map((v) => (typeof v === 'string' ? v : '')).join(' ').toLowerCase();
         return String(val).toLowerCase();
      };

      return data.elements
         .filter((el) => selectedElement === 'ALL' || el.element_id === selectedElement || el.element_code === selectedElement)
         .flatMap((el) => el.checklist_items)
         .filter((item) => {
            const resp = localResponses[item.checklist_item_id];
            const answer = resp?.audit_response || null;

            // Response filter
            if (responseFilter === 'UNANSWERED' && answer !== null) return false;
            if (responseFilter === 'NO' && answer !== 'NO') return false;
            if (responseFilter === 'YES' && answer !== 'YES') return false;
            if (responseFilter === 'N/A' && answer !== 'N/A') return false;

            // Search query filter
            if (query) {
               const matchesCode = formatSearchable(item.item_number).includes(query);
               const matchesText = formatSearchable(item.checklist_item).includes(query);
               const matchesTextEn = formatSearchable((item as any).checklist_item_en).includes(query);
               const matchesSubEl = formatSearchable(item.sub_element_title).includes(query);
               const matchesEvidence = formatSearchable(item.expected_evidence).includes(query);
               const matchesEvidenceEn = formatSearchable((item as any).expected_evidence_en).includes(query);
               const matchesRemark = formatSearchable(resp?.remark).includes(query);

               if (!matchesCode && !matchesText && !matchesTextEn && !matchesSubEl && !matchesEvidence && !matchesEvidenceEn && !matchesRemark) {
                  return false;
               }
            }

            return true;
         });
   }, [data, selectedElement, responseFilter, searchQuery, localResponses]);

   // Real-time live overall stats based on localResponses
   const liveStats = useMemo(() => {
      const allItems = data?.elements.flatMap((el) => el.checklist_items) || [];
      const total = allItems.length;
      let answered = 0;
      let yes = 0;
      let no = 0;
      let na = 0;

      allItems.forEach((item) => {
         const ans = localResponses[item.checklist_item_id]?.audit_response;
         if (ans) {
            answered++;
            if (ans === 'YES') yes++;
            else if (ans === 'NO') no++;
            else if (ans === 'N/A') na++;
         }
      });

      return {
         total,
         answered,
         unanswered: total - answered,
         yes,
         no,
         na,
         percent: total > 0 ? Math.round((answered / total) * 100) : 0,
         isAllAnswered: total > 0 && answered === total,
      };
   }, [data, localResponses]);

   // RTP stats for Self-Audit items (total items answering NO vs open/completed/verified)
   const rtpStats = useMemo(() => {
      const allItems = data?.elements.flatMap((el) => el.checklist_items) || [];
      let totalRequiringRtp = 0;
      let openCount = 0;
      let completedCount = 0;
      let verifiedCount = 0;
      let existingRtpCount = 0;
      let newRtpCount = 0;

      allItems.forEach((item) => {
         const resp = localResponses[item.checklist_item_id] || data?.responses?.[item.checklist_item_id];
         if (resp?.audit_response === 'NO') {
            totalRequiringRtp++;
            const rtp = resp.rtp || data?.responses?.[item.checklist_item_id]?.rtp;
            const status = rtp?.status;
            if (status === 'VERIFIED') {
               verifiedCount++;
               existingRtpCount++;
            } else {
               if (status === 'COMPLETED') {
                  completedCount++;
               } else {
                  openCount++;
               }
               newRtpCount++;
            }
         }
      });

      return {
         total: totalRequiringRtp,
         open: openCount,
         completed: completedCount,
         verified: verifiedCount,
         submitted: completedCount + verifiedCount,
         existingCount: existingRtpCount,
         newCount: newRtpCount,
      };
   }, [data, localResponses]);

   const isLocked =
      data?.audit.status === 'SUBMITTED' ||
      Boolean(data?.cycle.completed_at) ||
      Boolean(targetYear && targetYear < new Date().getFullYear());

   const saSubmittedTimestamp = useMemo(() => {
      if (data?.audit?.submitted_at) return data.audit.submitted_at;
      if ((data as any)?.self_audit?.submitted_at) return (data as any).self_audit.submitted_at;
      const responses = Object.values(localResponses || {});
      const answered = responses
         .filter((r: any) => r?.answered_at)
         .sort((a: any, b: any) => new Date(b.answered_at).getTime() - new Date(a.answered_at).getTime());
      if (answered.length > 0 && (answered[0] as any)?.answered_at) {
         return (answered[0] as any).answered_at;
      }
      return (data?.cycle as any)?.sc_passed_at || data?.cycle?.started_at || null;
   }, [data, localResponses]);

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium text-secondary">
               {t('common.loading_details', 'Loading 10-Element Self-Audit checklist...')}
            </p>
         </div>
      );
   }

   if (!data && loadError && loadErrorCode !== 'star_sc_not_passed') {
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
               <h1 className="text-2xl md:text-3xl font-bold text-primary">{t('star.stages.stage_2_name', '10-Element Self-Audit')}</h1>
            </div>
            <LoadError message={loadError} onRetry={() => void loadOverview()} />
         </div>
      );
   }

   if (!data) {
      const isStageLocked = loadErrorCode === 'star_sc_not_passed';

      return (
         <div className="flex flex-col gap-5 pb-4 w-full max-w-2xl mx-auto my-12">
            <div className="rounded-3xl bg-white p-8 md:p-12 text-center shadow-lg border border-light-gray flex flex-col items-center justify-center">
               <div className={`h-16 w-16 rounded-2xl flex items-center justify-center mb-5 border shadow-xs ${isStageLocked
                  ? 'bg-light-orange text-orange border-orange/20'
                  : 'bg-light-red text-red border-red/20'
                  }`}>
                  {isStageLocked ? <Lock size={32} /> : <ShieldAlert size={32} />}
               </div>
               <h2 className="text-xl md:text-2xl font-black text-primary">
                  {isStageLocked
                     ? t('star.self_audit.locked_title', 'Stage 02: Self-Audit is Locked')
                     : t('star.self_audit.error_title', 'Unable to Access Self-Audit')}
               </h2>
               <p className="mt-2.5 text-sm text-secondary font-medium max-w-md leading-relaxed">
                  {errorMsg ||
                     t(
                        'star.self_audit.locked_default_desc',
                        'Stage 01: Safety Compliance must be completed and passed before you can access Stage 02: 10-Element Self-Audit.'
                     )}
               </p>

               <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  {isStageLocked && labId && (
                     <button
                        type="button"
                        onClick={() =>
                           navigate(
                              `/star/safety-compliance/${labId}${
                                 yearParam ? `?year=${yearParam}` : ''
                              }`
                           )
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-selected px-5 py-2.5 text-sm font-bold text-white transition active:scale-95 cursor-pointer shadow-sm"
                     >
                        <span>{t('star.self_audit.go_to_sc_btn', 'Go to Safety Compliance (Stage 01)')}</span>
                        <ArrowRight size={16} />
                     </button>
                  )}
                  <button
                     type="button"
                     onClick={handleBack}
                     className="inline-flex items-center gap-2 rounded-xl border border-light-gray bg-field hover:bg-light-gray/60 px-5 py-2.5 text-sm font-bold text-primary transition active:scale-95 cursor-pointer"
                  >
                     <ChevronLeft size={16} />
                     <span>{t('star.common.back_to_star_hub', 'Back to STAR Hub')}</span>
                  </button>
               </div>
            </div>
         </div>
      );
   }

   return (
      <div className="flex flex-col gap-5 pb-4 w-full">
         {errorPopup}
         {/* Top Header with Back Navigation */}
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
                  <h1 className="text-2xl md:text-3xl font-bold text-primary flex items-center gap-2">
                     <span>{t('star.stages.stage_2_name', '10-Element Self-Audit')}</span>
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
         {isLocked ? (
            <div>
               <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  {/* Zone 1: Status & Submission Metadata */}
                  <div className="flex items-center gap-2.5 min-w-[220px]">
                     <div className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border bg-light-green text-green border-green/20">
                        <FileCheck size={18} className="stroke-[2.2]" />
                     </div>
                     <div>
                        <div className="flex items-center gap-2">
                           <span className="text-xs font-bold text-primary">
                              {t('star.self_audit.submitted_title', 'Self-Audit Submitted')}
                           </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5">
                           {saSubmittedTimestamp
                              ? formatDatetime(saSubmittedTimestamp)
                              : '—'}
                        </p>
                     </div>
                  </div>

                  {/* Zone 2: Compliance Metrics Counter Badges */}
                  <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                     {/* Total Items */}
                     <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                        <span className="text-secondary font-medium">{t('star.common.total')}:</span>
                        <span className="font-bold text-primary">{liveStats.total} Items</span>
                     </div>

                     <div className="h-3.5 w-px bg-light-gray/80" />

                     {/* Yes */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                        <span>{liveStats.yes}</span>
                     </div>

                     {/* No */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                        <span>{liveStats.no}</span>
                     </div>

                     {/* N/A */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                        <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                        <span className="text-primary">{liveStats.na}</span>
                     </div>

                     {/* Open RTP */}
                     <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                        <span className="font-medium text-secondary">{t('star.common.open_rtp_label', 'Open RTP')}:</span>
                        <span>{rtpStats.open}</span>
                     </div>
                  </div>

                  {/* Zone 3: Self-Audit Rating, Rating Breakdown Trigger & Next Step Action */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                     <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                        <span className="text-secondary font-medium text-[11px]">{t('star.common.self_audit_rating', 'Self-Audit Rating')}:</span>
                        <Star size={13} className="text-yellow fill-yellow shrink-0" />
                        <span className="text-amber-950 font-extrabold text-xs">
                           {data?.summary?.total_contribution?.toFixed(2) || '0.00'}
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

                     {rtpStats.open > 0 && (
                        <button
                           type="button"
                           onClick={() =>
                              navigate(
                                 `/star/rtp/${labId}?source=SELF_AUDIT${
                                    yearParam ? `?year=${yearParam}` : ''
                                 }`
                              )
                           }
                           className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-orange hover:bg-amber-600 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                        >
                           <span>{t('star.common.go_to_rtp', 'Go to Corrective Action Plan (RTP)')}</span>
                           <ArrowRight size={14} />
                        </button>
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
                  <div className="mt-2.5 rounded-xl bg-light-red px-3 py-1.5 text-xs font-semibold text-red-max flex items-center justify-between">
                     <div className="flex items-center gap-1.5">
                        <AlertTriangle size={14} />
                        <span>{errorMsg}</span>
                     </div>
                     <button onClick={() => setErrorMsg('')} className="cursor-pointer text-red hover:text-red-max">
                        <X size={14} />
                     </button>
                  </div>
               )}
            </div>
         ) : (
            <div className="sticky top-4 z-40 rounded-2xl border border-light-gray bg-white/95 p-4 shadow-lg backdrop-blur-md transition-all">
               <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8 lg:gap-12">
                  {/* Progress & Live Rating Predictor */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                     <div className="flex items-center gap-3 flex-wrap">
                        <span className="text-sm font-bold text-primary">
                           {t('star.self_audit.progress', 'Self-Audit Progress')}
                        </span>

                        {/* Answered Count Badge */}
                        <span className="rounded-full bg-field px-2.5 py-0.5 text-xs font-bold text-primary border border-light-gray">
                           {liveStats.answered} / {liveStats.total} {t('star.common.answered', 'Answered')}
                        </span>

                        {/* Items Requiring RTP Count Badge */}
                        {liveStats.no > 0 ? (
                           <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold shadow-2xs ${
                                 rtpStats.verified === rtpStats.total
                                    ? 'bg-light-green text-green border border-green/30'
                                    : 'bg-light-orange/70 text-orange border border-orange/30'
                              }`}
                           >
                              {rtpStats.verified === rtpStats.total ? (
                                 <CheckCircle2 size={13} className="text-green shrink-0" />
                              ) : (
                                 <ClipboardList size={13} className="text-orange shrink-0" />
                              )}
                              <span>
                                 {rtpStats.verified === rtpStats.total
                                    ? `${rtpStats.verified} / ${rtpStats.total} RTP Verified`
                                    : rtpStats.total - rtpStats.verified === 1
                                       ? t('star.common.items_requiring_rtp_single', '1 Item Requiring RTP')
                                       : t('star.common.items_requiring_rtp_plural', {
                                          count: rtpStats.total - rtpStats.verified,
                                          defaultValue: `${rtpStats.total - rtpStats.verified} Items Requiring RTP`,
                                       })}
                              </span>
                           </span>
                        ) : liveStats.isAllAnswered ? (
                           <span className="inline-flex items-center gap-1.5 rounded-full bg-light-green px-3 py-0.5 text-xs font-bold text-green">
                              <CheckCircle2 size={14} className="shrink-0" />
                              <span>{t('star.self_audit.all_completed', 'All Items Compliant')}</span>
                           </span>
                        ) : null}

                        {/* Live Star Predictor Pill */}
                        <div
                           className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500/10 to-yellow-500/20 border border-yellow/40 px-3 py-0.5 text-xs font-bold text-amber-900 shadow-2xs"
                        >
                           <span className="text-secondary font-medium text-[11px]">{t('star.common.self_audit_rating', 'Self-Audit Rating')}:</span>
                           <Star size={13} className="text-yellow fill-yellow shrink-0" />
                           <span className="text-amber-950 font-extrabold text-xs tabular-nums">{data?.summary?.total_contribution?.toFixed(2) || '0.00'}</span>
                        </div>
                     </div>

                     {/* Visual Progress Bar */}
                     <div className="flex items-center gap-2">
                        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-field border border-light-gray/60">
                           <div
                              className={`h-full transition-all duration-300 ${liveStats.no > 0 ? 'bg-orange' : liveStats.isAllAnswered ? 'bg-green' : 'bg-primary'
                                 }`}
                              style={{ width: `${liveStats.percent}%` }}
                           />
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-secondary pl-1.5">
                           {liveStats.percent}%
                        </span>
                     </div>

                     {/* Description subtitle below progress bar */}
                     <p className="text-xs text-secondary leading-snug">
                        {t('star.self_audit.in_progress_desc', 'Answer all questions across the 10 elements to complete this self-assessment.')}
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
                        disabled={savingDraft || submitting}
                        onClick={() => executeSaveDraft(localResponses, false)}
                        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-field px-4 py-2 text-xs font-semibold text-primary transition hover:bg-light-gray/60 active:scale-95 cursor-pointer disabled:opacity-50"
                     >
                        {savingDraft ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                        <span>{t('star.common.save_draft', 'Save Draft')}</span>
                     </button>

                     {/* Submit Button */}
                     <button
                        type="button"
                        disabled={!liveStats.isAllAnswered || submitting}
                        onClick={() => setIsConfirmSubmitOpen(true)}
                        title={
                           !liveStats.isAllAnswered
                              ? t('star.self_audit.submit_sa_disabled_tip', 'Answer all 158 questions across all 10 elements to submit')
                              : 'Submit 10-Element Self-Audit'
                        }
                        className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md transition active:scale-95 cursor-pointer disabled:cursor-not-allowed ${liveStats.isAllAnswered
                           ? 'bg-green hover:bg-[#256629] shadow-green/25'
                           : 'bg-secondary/40 opacity-70 cursor-not-allowed shadow-none'
                           }`}
                     >
                        {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                        <span>{t('star.self_audit.submit_audit', 'Submit Self-Audit')}</span>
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
                  <div className="mt-2.5 rounded-xl bg-light-red px-3 py-1.5 text-xs font-semibold text-red-max flex items-center justify-between">
                     <div className="flex items-center gap-1.5">
                        <AlertTriangle size={14} />
                        <span>{errorMsg}</span>
                     </div>
                     <button onClick={() => setErrorMsg('')} className="cursor-pointer text-red hover:text-red-max">
                        <X size={14} />
                     </button>
                  </div>
               )}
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
                  placeholder={t('star.common.search_checklist_placeholder', 'Search checklist items, clauses...')}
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
                  {(data.elements || []).map((el) => {
                     const answeredInEl = el.checklist_items.filter(
                        (item) => localResponses[item.checklist_item_id]?.audit_response != null
                     ).length;
                     return (
                        <option key={el.element_id} value={el.element_id}>
                           {el.element_code}: {el.element_name} ({answeredInEl}/{el.checklist_items.length})
                        </option>
                     );
                  })}
               </select>
               <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Response Filter */}
            <div className="relative flex-1 min-w-[150px] flex">
               <select
                  value={responseFilter}
                  onChange={(e) => setResponseFilter(e.target.value as any)}
                  className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
               >
                  <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                  {(!isLocked || liveStats.unanswered > 0) && (
                     <option value="UNANSWERED">
                        {t('star.self_audit.unanswered', 'Unanswered')} ({liveStats.unanswered})
                     </option>
                  )}
                  <option value="NO">
                     {t('star.common.no', 'No')} ({liveStats.no})
                  </option>
                  <option value="YES">
                     {t('star.common.yes', 'Yes')} ({liveStats.yes})
                  </option>
                  <option value="N/A">
                     {t('common.not_applicable', 'N/A')} ({liveStats.na})
                  </option>
               </select>
               <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Clear Filter / Reset */}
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

         {/* Section Subheader & Weightage if filtered to a specific element */}
         {selectedElement !== 'ALL' && currentElement && (
            <div className="flex items-center gap-2.5 pt-1 min-w-0">
               <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-white text-xs font-black shadow-2xs shrink-0">
                  {currentElement.element_code}
               </span>
               <h2 className="text-base font-bold text-primary truncate flex items-center gap-2">
                  <span>{currentElement.element_name}</span>
                  <span className="tabular-nums">
                     ({Math.round(currentElement.weightage * 100)}%)
                  </span>
               </h2>
            </div>
         )}

         {/* 158-Item Evaluation Table or Empty Filter State */}
         {filteredItems.length === 0 ? (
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
            <SelfAuditTable
               items={filteredItems}
               responses={localResponses}
               isLocked={isLocked}
               onAnswer={handleAnswer}
               onUploadFile={handleUploadFile}
               onRemoveFile={handleRemoveFile}
               onRemarkChange={handleRemarkChange}
               uploadingItemId={uploadingItemId}
            />
         )}

         {/* Mathematical Score Formula Breakdown Modal */}
         <SelfAuditScoreModal
            isOpen={isScoreModalOpen}
            onClose={() => setIsScoreModalOpen(false)}
            elementScores={data.element_scores}
            totalContribution={data.summary.total_contribution}
            starRating={data.summary.star_rating}
            starTier={data.summary.star_tier}
            title={t('star.common.self_audit_breakdown_title', 'Self-Audit Rating Breakdown')}
            ratingLabel={t('star.common.self_audit_rating', 'Self-Audit Rating')}
            ratingHint={t(
               'star.common.self_audit_rating_hint',
               'Calculated based on the current self-audit responses and subject to audit verification and committee approval.'
            )}
         />

         {/* Remove / Change RTP Confirmation Modal */}
         <ConfirmModal
            open={Boolean(pendingRemoveRtpItem)}
            variant="warning"
            title={
               pendingRemoveRtpItem?.isVerified
                  ? t('star.rtp.confirm_change_verified_title', 'Change Answer to {{answer}}?', {
                       answer: pendingRemoveRtpItem.nextAnswer || 'YES',
                    })
                  : t('star.rtp.confirm_discard_title', 'Discard Corrective Action Plan?')
            }
            message={
               pendingRemoveRtpItem ? (
                  <span>
                     {pendingRemoveRtpItem.isVerified
                        ? t(
                             'star.rtp.confirm_change_verified_desc',
                             'Changing #{{code}} from “NO” to “{{answer}}” will mark this item as compliant for the current attempt. The previously verified Corrective Action Plan (RTP) will remain preserved in your Manage All RTP records. Do you want to proceed?',
                             {
                                code: pendingRemoveRtpItem.itemNumber,
                                answer: pendingRemoveRtpItem.nextAnswer || 'YES',
                             }
                          )
                        : t(
                             'star.rtp.confirm_discard_desc',
                             'Changing #{{code}} from “NO” to “{{answer}}” will discard the associated Corrective Action Plan (RTP). Do you want to proceed?',
                             {
                                code: pendingRemoveRtpItem.itemNumber,
                                answer: pendingRemoveRtpItem.nextAnswer || 'YES',
                             }
                          )}
                  </span>
               ) : null
            }
            confirmLabel={
               pendingRemoveRtpItem?.isVerified
                  ? t('star.rtp.confirm_change_verified_btn', 'Yes, Change to {{answer}}', {
                       answer: pendingRemoveRtpItem.nextAnswer || 'YES',
                    })
                  : t('star.rtp.confirm_discard_btn', 'Yes, Discard')
            }
            cancelLabel={t('common.cancel', 'Cancel')}
            onCancel={() => setPendingRemoveRtpItem(null)}
            onConfirm={() => {
               if (pendingRemoveRtpItem) {
                  applyAnswerChange(pendingRemoveRtpItem.itemId, pendingRemoveRtpItem.nextAnswer);
                  setPendingRemoveRtpItem(null);
               }
            }}
         />

         {/* Submit Confirmation Modal */}
         <ConfirmModal
            open={isConfirmSubmitOpen}
            variant="primary"
            title={t('star.self_audit.confirm_submit_audit_title', 'Submit 10-Element Self-Audit?')}
            message={
               <div className="space-y-2.5 text-secondary leading-relaxed">
                  <p>
                     {t(
                        'star.self_audit.confirm_submit_audit_question',
                        "Are you sure you want to submit your laboratory's 10-Element Self-Audit evaluation?"
                     )}
                  </p>
                  {rtpStats.newCount > 0 && (
                     <div className="rounded-xl bg-light-orange/70 border border-orange/30 p-3 text-orange text-left text-xs space-y-1">
                        <div className="flex gap-1.5 font-bold">
                           <ClipboardList size={14} className="text-orange" />
                           <span>
                              {rtpStats.newCount === 1
                                 ? t('star.common.items_requiring_rtp_single', '1 Item Requiring RTP')
                                 : t('star.common.items_requiring_rtp_plural', {
                                    count: rtpStats.newCount,
                                    defaultValue: `${rtpStats.newCount} Items Requiring RTP`,
                                 })}
                           </span>
                        </div>
                        <p className="text-secondary leading-snug">
                           {rtpStats.existingCount > 0
                              ? (rtpStats.newCount === 1
                                 ? t('star.rtp.confirm_submit_mixed_single', {
                                    count: rtpStats.newCount,
                                    existingCount: rtpStats.existingCount,
                                    defaultValue: `Submitting will create 1 new Corrective Action Plan (RTP) record. ${rtpStats.existingCount} existing RTP records will be retained.`,
                                 })
                                 : t('star.rtp.confirm_submit_mixed_plural', {
                                    count: rtpStats.newCount,
                                    existingCount: rtpStats.existingCount,
                                    defaultValue: `Submitting will create ${rtpStats.newCount} new Corrective Action Plan (RTP) records. ${rtpStats.existingCount} existing RTP records will be retained.`,
                                 }))
                              : (rtpStats.newCount === 1
                                 ? t(
                                    'star.rtp.confirm_submit_desc_single',
                                    'Submitting will automatically create 1 Corrective Action Plan (RTP) record that must be addressed.'
                                 )
                                 : t('star.rtp.confirm_submit_desc_plural', {
                                    count: rtpStats.newCount,
                                    defaultValue: `Submitting will automatically create ${rtpStats.newCount} Corrective Action Plan (RTP) records that must be addressed.`,
                                 }))}
                        </p>
                     </div>
                  )}
               </div>
            }
            confirmLabel={t('star.self_audit.confirm_submit_audit_btn', 'Yes, Submit Self-Audit')}
            cancelLabel={t('common.cancel', 'Cancel')}
            loading={submitting}
            onCancel={() => setIsConfirmSubmitOpen(false)}
            onConfirm={handleSubmit}
         />

         {/* Submission Success Celebration Modal */}
         {isSuccessModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in">
               <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl space-y-6 text-center">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-light-green text-green">
                     <FileCheck size={44} className="animate-bounce" />
                  </div>

                  <div className="space-y-2">
                     <h2 className="text-2xl font-extrabold text-primary">
                        {t('star.self_audit.audit_submitted_title', 'Self-Audit Submitted Successfully')}
                     </h2>
                     <p className="text-sm text-secondary leading-relaxed">
                        {liveStats.no > 0
                           ? t(
                              'star.self_audit.audit_submitted_with_no_desc',
                              "Your laboratory's self-evaluation has been submitted and recorded. To proceed to Audit Verification, please complete and submit the Corrective Action Plan (RTP)."
                           )
                           : t(
                              'star.self_audit.audit_submitted_no_no_desc',
                              "Your laboratory's self-evaluation has been submitted and recorded. Self-Audit is now complete and ready for Audit Verification."
                           )}
                     </p>
                  </div>

                  <div className="rounded-2xl border border-light-gray bg-field p-4 space-y-2 text-xs text-left">
                     <div className="flex justify-between py-1 border-b border-light-gray">
                        <span className="text-secondary">{t('common.laboratory', 'Laboratory')}:</span>
                        <span className="font-bold text-primary">{data.lab.lab_name}</span>
                     </div>
                     <div className="flex justify-between py-1 border-b border-light-gray">
                        <span className="text-secondary">{t('star.common.self_audit_rating', 'Self-Audit Rating')}:</span>
                        <span className="font-bold text-primary flex items-center gap-1">
                           <Star size={13} className="text-yellow fill-yellow shrink-0" />
                           <span>{Number(data.summary.total_contribution || 0).toFixed(2)}</span>
                        </span>
                     </div>
                     <div className="flex justify-between py-1">
                        <span className="text-secondary">{t('star.common.submitted_timestamp', 'Submitted Timestamp')}:</span>
                        <span className="font-bold text-primary">
                           {formatAuditTimestamp(data.audit?.submitted_at || new Date().toISOString())}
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

         {/* Archived Attempt History Modal */}
         {isHistoryModalOpen && historySnapshots.length > 0 && (
            <SelfAuditHistoryModal
               isOpen={isHistoryModalOpen}
               onClose={() => setIsHistoryModalOpen(false)}
               historySnapshots={historySnapshots}
               elements={data?.elements}
               labName={data?.lab?.lab_name}
            />
         )}
      </div>
   );
}
