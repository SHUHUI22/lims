import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Calculator,
   ChevronDown,
   Clock,
   FileClock,
   Inbox,
   Lock,
   Search,
   Star,
   FileCheck,
   X,
} from 'lucide-react';
import {
   type StarAuditHistoryItem,
   type VerificationAuditElement,
   type SelfAuditResponseItem,
   type StarElementScoreInfo,
   type VerificationAuditItem,
} from '../../../services/star';
import { VerificationAuditTable } from './VerificationAuditTable';
import { SelfAuditScoreModal } from './SelfAuditScoreModal';
import RtpModal from './RtpModal';
import { formatDatetime } from '../../../utils/dateUtils';

interface SelfAuditHistoryModalProps {
   isOpen: boolean;
   onClose: () => void;
   historySnapshots: StarAuditHistoryItem[];
   elements?: VerificationAuditElement[] | any[];
   initialAttempt?: number;
   labName?: string;
}

export const SelfAuditHistoryModal: React.FC<SelfAuditHistoryModalProps> = ({
   isOpen,
   onClose,
   historySnapshots,
   elements = [],
   initialAttempt,
   labName: _labName,
}) => {
   const { t } = useTranslation();

   const [selectedAttempt, setSelectedAttempt] = useState<number>(
      initialAttempt || historySnapshots[0]?.attempt || 1
   );
   const [searchQuery, setSearchQuery] = useState('');
   const [selectedElement, setSelectedElement] = useState<string>('ALL');
   const [responseFilter, setResponseFilter] = useState<
      | 'ALL'
      | 'LAB_YES'
      | 'LAB_NO'
      | 'LAB_NA'
      | 'AUDITOR_REVISED'
      | 'AUDITOR_YES'
      | 'AUDITOR_NO'
      | 'AUDITOR_NA'
   >('ALL');
   const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);
   const [selectedRtp, setSelectedRtp] = useState<any | null>(null);

   const activeSnapshot = useMemo(() => {
      return (
         historySnapshots.find((s) => s.attempt === selectedAttempt) ||
         historySnapshots[0] ||
         null
      );
   }, [historySnapshots, selectedAttempt]);

   const isSnapshotSaSubmitted = useMemo(() => {
      if (!activeSnapshot) return false;
      if (typeof activeSnapshot.self_audit_submitted === 'boolean') return activeSnapshot.self_audit_submitted;
      if (
         activeSnapshot.reaudit_stage === 'VERIFICATION_AUDIT' ||
         activeSnapshot.reaudit_stage === 'COMMITTEE_DECISION'
      ) {
         return true;
      }
      let rawSaList = activeSnapshot?.self_audit_snapshot;
      if (typeof rawSaList === 'string') {
         try {
            rawSaList = JSON.parse(rawSaList);
         } catch {
            rawSaList = [];
         }
      }
      const list = Array.isArray(rawSaList) ? rawSaList : [];
      const totalMaster = (elements || []).reduce((acc: number, el: any) => acc + (el.items?.length || el.checklist_items?.length || 0), 0) || 158;
      const answeredCount = list.filter((i: any) => {
         const ans = typeof i.response === 'object' ? i.response?.audit_response : (i.audit_response || i.response);
         return ans === 'YES' || ans === 'NO' || ans === 'N/A';
      }).length;
      const hasSubmittedAt = list.some((i: any) => i.submitted_at || i.response?.submitted_at);
      return Boolean(hasSubmittedAt || (answeredCount >= totalMaster && answeredCount > 0));
   }, [activeSnapshot, elements]);

   // Parse both self_audit_snapshot and verification_snapshot
   const { snapshotResponsesMap, snapshotVerifMap, snapshotItems } = useMemo(() => {
      const sMap: Record<string, SelfAuditResponseItem> = {};
      const vMap: Record<string, SelfAuditResponseItem> = {};
      const rtpsList: any[] = activeSnapshot?.rtps_snapshot || [];
      const findSelfAuditRtp = (itemId: string, response?: any) =>
         rtpsList.find(
            (rtp: any) =>
               rtp.source === 'SELF_AUDIT' &&
               Boolean(itemId) &&
               (rtp.audit_response_id === response?.audit_response_id ||
                  rtp.audit_response?.audit_response_id === response?.audit_response_id ||
                  rtp.audit_response?.checklist_item_id === itemId)
         ) ||
         null;
      const findRtp = (itemId: string, itemNumber?: string, response?: any) =>
         response?.rtp ||
         rtpsList.find(
            (rtp: any) =>
               rtp.audit_response_id === response?.audit_response_id ||
               rtp.audit_response?.audit_response_id === response?.audit_response_id ||
               rtp.audit_response?.checklist_item_id === itemId ||
               rtp.checklist_item_id === itemId ||
               (itemNumber && rtp.statement_code === itemNumber)
         ) ||
         null;

      // 1. Build lookup maps from elements
      const masterItemMap = new Map<string, any>();
      const masterElementMap = new Map<string, any>();
      (elements || []).forEach((el: any) => {
         masterElementMap.set(el.element_id, el);
         const list = el.items || el.checklist_items || [];
         list.forEach((it: any) => {
            masterItemMap.set(it.checklist_item_id, { item: it, element: el });
         });
      });

      // 2. Parse Self-Audit Snapshot
      let rawSaList = activeSnapshot?.self_audit_snapshot;
      if (typeof rawSaList === 'string') {
         try {
            rawSaList = JSON.parse(rawSaList);
         } catch {
            rawSaList = [];
         }
      }

      if (rawSaList) {
         if (Array.isArray(rawSaList)) {
            rawSaList.forEach((snapItem: any) => {
               const id = snapItem.checklist_item_id;
               if (!id) return;
               const rawResp = snapItem.response;
               let parsedResp: SelfAuditResponseItem = { checklist_item_id: id };
               if (typeof rawResp === 'object' && rawResp !== null) {
                  parsedResp = { ...rawResp, checklist_item_id: id };
               } else if (typeof rawResp === 'string') {
                  parsedResp = {
                     checklist_item_id: id,
                     audit_response: rawResp as any,
                     audit_evidence_url: snapItem.audit_evidence_url || snapItem.evidence_url,
                     remark: snapItem.remark,
                  };
               } else {
                  parsedResp = {
                     checklist_item_id: id,
                     audit_response: snapItem.audit_response,
                     audit_evidence_url: snapItem.audit_evidence_url || snapItem.evidence_url,
                     remark: snapItem.remark,
                  };
               }

               const matchedRtp = findSelfAuditRtp(id, parsedResp);

               sMap[id] = {
                  ...parsedResp,
                  checklist_item_id: id,
                  rtp: matchedRtp,
               };
            });
         } else if (typeof rawSaList === 'object' && rawSaList !== null) {
            Object.entries(rawSaList).forEach(([id, rawResp]: [string, any]) => {
               if (typeof rawResp === 'object' && rawResp !== null) {
                  sMap[id] = {
                     ...rawResp,
                     checklist_item_id: id,
                     rtp: findSelfAuditRtp(id, rawResp),
                  };
               }
            });
         }
      }

      // 3. Parse Verification Snapshot (Auditor evaluations)
      let rawVerifList = activeSnapshot?.verification_snapshot;
      if (typeof rawVerifList === 'string') {
         try {
            rawVerifList = JSON.parse(rawVerifList);
         } catch {
            rawVerifList = [];
         }
      }

      let rawSnapItems: any[] = [];
      if (Array.isArray(rawVerifList) && rawVerifList.length > 0) {
         rawSnapItems = rawVerifList;
         rawVerifList.forEach((it: any) => {
            if (it?.checklist_item_id) {
               if (it.verification_response) {
                  const rawV = it.verification_response;
                  if (typeof rawV === 'object' && rawV !== null) {
                     vMap[it.checklist_item_id] = rawV;
                  } else if (typeof rawV === 'string' && rawV.trim()) {
                     vMap[it.checklist_item_id] = {
                        audit_response: rawV,
                        audit_evidence_url: it.evidence_url || it.audit_evidence_url,
                        remark: it.remark,
                     } as any;
                  }
               }
               if (!sMap[it.checklist_item_id] && it.self_response) {
                  const rawS = it.self_response;
                  if (typeof rawS === 'object' && rawS !== null) {
                     sMap[it.checklist_item_id] = {
                        ...rawS,
                        rtp: findSelfAuditRtp(it.checklist_item_id, rawS),
                     };
                  } else if (typeof rawS === 'string' && rawS.trim()) {
                     sMap[it.checklist_item_id] = {
                        audit_response: rawS,
                        rtp: findSelfAuditRtp(it.checklist_item_id),
                     } as any;
                  }
               }
            }
         });
      } else if (typeof rawVerifList === 'object' && rawVerifList !== null) {
         Object.entries(rawVerifList).forEach(([id, vResp]: [string, any]) => {
            if (vResp) vMap[id] = vResp;
         });
      }

      // 4. Construct unified 158-item side-by-side array
      //    Always use master elements as the base so ALL items appear and labStats counts are correct.

      // Index verification snapshot items by checklist_item_id
      const vaSnapMap = new Map<string, any>();
      rawSnapItems.forEach((snapItem: any) => {
         if (snapItem.checklist_item_id) {
            vaSnapMap.set(snapItem.checklist_item_id, snapItem);
         }
      });

      const hasMasterElements = elements && elements.length > 0 &&
         (elements || []).some((el: any) => (el.items || el.checklist_items || []).length > 0);

      let items: any[] = [];

      if (hasMasterElements) {
         // Use master elements as base — guarantees all 158 items appear
         items = (elements || []).flatMap((el: any) =>
            (el.items || el.checklist_items || []).map((item: any) => {
               const snapItem = vaSnapMap.get(item.checklist_item_id);

               // Normalize self_response
               const rawSelf = snapItem?.self_response || sMap[item.checklist_item_id] || null;
               let sResp: any = null;
               if (typeof rawSelf === 'object' && rawSelf !== null) {
                  sResp = rawSelf;
               } else if (typeof rawSelf === 'string' && rawSelf.trim()) {
                  sResp = { audit_response: rawSelf, checklist_item_id: item.checklist_item_id } as any;
               }
               if (!sResp) sResp = sMap[item.checklist_item_id] || null;

               // Normalize verification_response
               const rawVerif = snapItem?.verification_response || vMap[item.checklist_item_id] || null;
               let vResp: any = null;
               if (typeof rawVerif === 'object' && rawVerif !== null) {
                  vResp = { ...rawVerif };
               } else if (typeof rawVerif === 'string' && rawVerif.trim()) {
                  vResp = {
                     audit_response: rawVerif,
                     audit_evidence_url: snapItem?.evidence_url || snapItem?.audit_evidence_url || null,
                     remark: snapItem?.remark || null,
                  } as any;
               }
               if (!vResp) {
                  const mapV = vMap[item.checklist_item_id];
                  if (mapV) vResp = typeof mapV === 'object' ? { ...mapV } : { audit_response: mapV } as any;
               }

               const selfRtp = findSelfAuditRtp(item.checklist_item_id, sResp);
               const itemRtp = findRtp(item.checklist_item_id, item.item_number, vResp);

               const normalizedSelfResponse = sResp
                  ? {
                       ...sResp,
                       rtp: selfRtp,
                    }
                  : sResp;

               return {
                  ...item,
                  element_code: el.element_code,
                  element_name: el.element_name,
                  element_id: el.element_id,
                  weightage: el.weightage,
                  total_original_list: el.total_original_list || el.items?.length || el.checklist_items?.length || 0,
                  item_number: item.item_number || snapItem?.item_number || '',
                  sub_element_title: item.sub_element_title || snapItem?.sub_element_title || '',
                  checklist_item: item.checklist_item || snapItem?.checklist_item || '',
                  self_response: normalizedSelfResponse,
                  verification_response: vResp
                     ? {
                          ...vResp,
                          rtp: itemRtp,
                       }
                     : null,
               };
            })
         );
      } else if (rawSnapItems.length > 0) {
         // No master elements — use verification_snapshot as base (legacy fallback)
         items = rawSnapItems.map((snapItem: any) => {
            const sResp = snapItem.self_response || sMap[snapItem.checklist_item_id] || null;
            const rawV = snapItem.verification_response || vMap[snapItem.checklist_item_id] || null;
            let vResp: any = null;
            if (typeof rawV === 'object' && rawV !== null) {
               vResp = { ...rawV };
            } else if (typeof rawV === 'string' && rawV.trim()) {
               vResp = { audit_response: rawV, remark: snapItem.remark } as any;
            }

            const selfRtp = findSelfAuditRtp(snapItem.checklist_item_id, sResp);
            const itemRtp = findRtp(snapItem.checklist_item_id, snapItem.item_number, vResp);

            const normalizedSelfResponse = sResp
            ? {
                 ...sResp,
                 rtp: selfRtp,
              }
            : sResp;

            return {
               checklist_item_id: snapItem.checklist_item_id,
               element_id: '',
               element_code: (snapItem.item_number || '').replace(/[0-9.]/g, '') || '',
               element_name: '',
               weightage: 0,
               item_number: snapItem.item_number || '',
               sub_element_title: snapItem.sub_element_title || '',
               checklist_item: snapItem.checklist_item || '',
               expected_evidence: snapItem.expected_evidence || [],
               self_response: normalizedSelfResponse,
               verification_response: vResp
                  ? {
                       ...vResp,
                       rtp: itemRtp,
                    }
                  : null,
            };
         });
      } else {
         // No verification snapshot at all — build from self_audit_snapshot via sMap
         items = (elements || []).flatMap((el: any) =>
            (el.items || el.checklist_items || []).map((item: any) => {
               const sResp = sMap[item.checklist_item_id] || null;

               return {
                  ...item,
                  element_code: el.element_code,
                  element_name: el.element_name,
                  element_id: el.element_id,
                  weightage: el.weightage,
                  total_original_list: el.total_original_list || el.items?.length || el.checklist_items?.length || 0,
                  self_response: sResp,
                  verification_response: null,
               };
            })
         );
      }

      return { snapshotResponsesMap: sMap, snapshotVerifMap: vMap, snapshotItems: items };
   }, [activeSnapshot, elements]);

   // Calculate Self-Audit scores strictly from self-audit snapshot responses
   const calculatedSelfAuditScores = useMemo(() => {
      if (!elements || elements.length === 0) {
         return {
            scores: [] as StarElementScoreInfo[],
            star_rating: 0,
            total_contribution: 0,
         };
      }

      const calculateTier = (percentageYes: number): number => {
         if (percentageYes >= 90) return 6;
         if (percentageYes >= 80) return 5;
         if (percentageYes >= 70) return 4;
         if (percentageYes >= 60) return 3;
         if (percentageYes >= 30) return 2;
         return 1;
      };

      const scores: StarElementScoreInfo[] = elements.map((el: any) => {
         const items = el.checklist_items || el.items || [];
         const totalOriginal = el.total_original_list || items.length;

         let numOfNa = 0;
         let numYesOnly = 0;

         items.forEach((it: any) => {
            const resp = snapshotResponsesMap[it.checklist_item_id];
            const ans = resp?.audit_response;
            if (ans === 'N/A') numOfNa++;
            else if (ans === 'YES') numYesOnly++;
         });

         const totalAfterDeductNa = Math.max(0, totalOriginal - numOfNa);
         const percentageYes =
            totalAfterDeductNa > 0
               ? Number(((numYesOnly / totalAfterDeductNa) * 100).toFixed(2))
               : 0;
         const rating = calculateTier(percentageYes);
         const contributionRating = Number((rating * Number(el.weightage)).toFixed(4));

         return {
            element_id: el.element_id,
            element_code: el.element_code,
            element_name: el.element_name,
            weightage: Number(el.weightage),
            total_original_list: totalOriginal,
            num_of_na: numOfNa,
            total_list_after_deduct_na: totalAfterDeductNa,
            num_yes_only: numYesOnly,
            percentage_yes: percentageYes,
            rating,
            contribution_rating: contributionRating,
         };
      });

      const totalContribution = scores.reduce((acc, s) => acc + s.contribution_rating, 0);
      const starRating = Number(totalContribution.toFixed(2));

      return {
         scores,
         star_rating: starRating,
         total_contribution: starRating,
      };
   }, [elements, snapshotResponsesMap]);

   // Computed snapshot statistics from Self-Audit responses
   const labStats = useMemo(() => {
      const total = snapshotItems.length;
      let answered = 0;
      let yes = 0;
      let no = 0;
      let na = 0;

      snapshotItems.forEach((item) => {
         const resp = snapshotResponsesMap[item.checklist_item_id] || item.self_response;
         const ans = resp?.audit_response;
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
         yes,
         no,
         na,
      };
   }, [snapshotItems, snapshotResponsesMap]);

   // Computed snapshot statistics from Auditor Verification responses
   const auditorStats = useMemo(() => {
      let discrepancies = 0;
      let yes = 0;
      let no = 0;
      let na = 0;

      snapshotItems.forEach((item) => {
         const sResp = snapshotResponsesMap[item.checklist_item_id] || item.self_response;
         const vResp = snapshotVerifMap[item.checklist_item_id] || item.verification_response;
         const sAns = sResp?.audit_response;
         const vAns = vResp?.audit_response;

         if (sAns && vAns && sAns !== vAns) {
            discrepancies++;
         }
         if (vAns === 'YES') yes++;
         else if (vAns === 'NO') no++;
         else if (vAns === 'N/A') na++;
      });

      return {
         discrepancies,
         yes,
         no,
         na,
      };
   }, [snapshotItems, snapshotResponsesMap, snapshotVerifMap]);

   // Filtered checklist items using single grouped response filter
   const filteredItems = useMemo(() => {
      let result = snapshotItems;

      if (selectedElement !== 'ALL') {
         result = result.filter(
            (item) => item.element_code === selectedElement || item.element_id === selectedElement || item.item_number?.startsWith(selectedElement)
         );
      }

      if (responseFilter !== 'ALL') {
         if (responseFilter === 'LAB_YES') {
            result = result.filter(
               (item) =>
                  (snapshotResponsesMap[item.checklist_item_id]?.audit_response ||
                     item.self_response?.audit_response) === 'YES'
            );
         } else if (responseFilter === 'LAB_NO') {
            result = result.filter(
               (item) =>
                  (snapshotResponsesMap[item.checklist_item_id]?.audit_response ||
                     item.self_response?.audit_response) === 'NO'
            );
         } else if (responseFilter === 'LAB_NA') {
            result = result.filter(
               (item) =>
                  (snapshotResponsesMap[item.checklist_item_id]?.audit_response ||
                     item.self_response?.audit_response) === 'N/A'
            );
         } else if (responseFilter === 'AUDITOR_REVISED') {
            result = result.filter((item) => {
               const sResp =
                  snapshotResponsesMap[item.checklist_item_id] || item.self_response;
               const vResp =
                  snapshotVerifMap[item.checklist_item_id] || item.verification_response;
               const sAns = sResp?.audit_response;
               const vAns = vResp?.audit_response;
               return sAns && vAns && sAns !== vAns;
            });
         } else if (responseFilter === 'AUDITOR_YES') {
            result = result.filter(
               (item) =>
                  (snapshotVerifMap[item.checklist_item_id]?.audit_response ||
                     item.verification_response?.audit_response) === 'YES'
            );
         } else if (responseFilter === 'AUDITOR_NO') {
            result = result.filter(
               (item) =>
                  (snapshotVerifMap[item.checklist_item_id]?.audit_response ||
                     item.verification_response?.audit_response) === 'NO'
            );
         } else if (responseFilter === 'AUDITOR_NA') {
            result = result.filter(
               (item) =>
                  (snapshotVerifMap[item.checklist_item_id]?.audit_response ||
                     item.verification_response?.audit_response) === 'N/A'
            );
         }
      }

      if (searchQuery.trim()) {
         const q = searchQuery.toLowerCase();
         result = result.filter(
            (item) =>
               item.item_number?.toLowerCase().includes(q) ||
               item.checklist_item?.toLowerCase().includes(q) ||
               (item.sub_element_title && item.sub_element_title.toLowerCase().includes(q))
         );
      }

      return result.slice().sort((a, b) =>
         (a.item_number || '').localeCompare(b.item_number || '', undefined, { numeric: true, sensitivity: 'base' })
      );
   }, [snapshotItems, selectedElement, responseFilter, searchQuery, snapshotResponsesMap, snapshotVerifMap]);

   const submittedDateStr = useMemo(() => {
      if (!activeSnapshot) return null;
      if (!isSnapshotSaSubmitted) {
         return activeSnapshot.reaudit_requested_at || activeSnapshot.submitted_at || activeSnapshot.created_at;
      }
      if (Array.isArray(activeSnapshot.self_audit_snapshot)) {
         const explicit = activeSnapshot.self_audit_snapshot.find((i: any) => i.submitted_at)?.submitted_at;
         if (explicit) return explicit;

         const answeredItems = activeSnapshot.self_audit_snapshot
            .filter((i: any) => i.answered_at)
            .sort((a: any, b: any) => new Date(b.answered_at).getTime() - new Date(a.answered_at).getTime());
         if (answeredItems.length > 0 && answeredItems[0]?.answered_at) {
            return answeredItems[0].answered_at;
         }

         const legacyResp = activeSnapshot.self_audit_snapshot.find(
            (i: any) => i.response?.submitted_at || i.response?.answered_at || i.response?.updated_at
         );
         if (legacyResp) {
            return legacyResp.response?.submitted_at || legacyResp.response?.answered_at || legacyResp.response?.updated_at;
         }
      } else if (activeSnapshot.self_audit_snapshot?.submitted_at) {
         return activeSnapshot.self_audit_snapshot.submitted_at;
      }
      return activeSnapshot.submitted_at || activeSnapshot.reaudit_requested_at || activeSnapshot.created_at || null;
   }, [activeSnapshot, isSnapshotSaSubmitted]);

   if (!isOpen || !activeSnapshot) return null;

   return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in">
         <div className="w-full max-w-7xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-light-gray">
            {/* Modal Header Banner */}
            <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
               <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs">
                     <FileClock size={15} />
                  </div>
                  <div>
                     <h2 className="text-lg font-bold text-primary">
                        {t('star.self_audit.archived_attempt_modal_title', 'Archived Self-Audit Attempt')}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Dedicated Archived Attempts Tab Bar */}
            {historySnapshots.length > 0 && (
               <div className="px-6 py-2.5 bg-primary/5 border-b border-light-gray/80 flex items-center gap-3 shrink-0 overflow-x-auto">
                  <span className="text-xs font-bold text-secondary tracking-wider shrink-0">
                     {t('star.common.select_attempt', 'Archived Attempts')}:
                  </span>
                  <div className="flex items-center gap-1.5 bg-field p-1 rounded-xl border border-light-gray/60 shrink-0">
                     {historySnapshots.map((snap) => (
                        <button
                           key={snap.history_id || snap.attempt}
                           type="button"
                           onClick={() => setSelectedAttempt(snap.attempt)}
                           className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                              selectedAttempt === snap.attempt
                                 ? 'bg-primary text-white shadow-xs'
                                 : 'text-secondary hover:text-primary hover:bg-white/80'
                           }`}
                        >
                           {t('star.common.attempt', 'Attempt')} {snap.attempt}
                        </button>
                     ))}
                  </div>
               </div>
            )}

            {/* Modal Content Scrollable Area */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
               {activeSnapshot?.reaudit_stage === 'SAFETY_COMPLIANCE' ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Lock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.self_audit.not_started_title', 'Self-Audit not started')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star.self_audit.not_started_desc', 'This attempt was archived before reaching the Self-Audit stage.')}
                     </p>
                  </div>
               ) : (
                  <>
                     {/* Executive Metric Banner */}
                     <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        {/* Zone 1: Status & Submission Date */}
                        <div className="flex items-center gap-2.5 min-w-[220px]">
                           <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              !isSnapshotSaSubmitted ? 'bg-light-orange text-orange border-orange/20' : 'bg-light-green text-green border-green/20'
                           }`}>
                              {!isSnapshotSaSubmitted ? <Clock size={18} className="stroke-[2.2]" /> : <FileCheck size={18} className="stroke-[2.2]" />}
                           </div>
                           <div>
                              <div className="flex items-center gap-2">
                                 <span className="text-xs font-bold text-primary">
                                    {!isSnapshotSaSubmitted ? t('star.self_audit.incomplete_title', 'Self-Audit Incomplete') : t('star.self_audit.submitted_title', 'Self-Audit Submitted')}
                                 </span>
                              </div>
                              <p className="text-xs text-secondary mt-0.5">
                                 {submittedDateStr
                                    ? `${!isSnapshotSaSubmitted ? `${t('star.common.archived_on', 'Archived on')}: ` : ''}${formatDatetime(submittedDateStr)}`
                                    : '—'}
                              </p>
                           </div>
                        </div>

                        {/* Zone 2: Compliance Metrics Counter Badges */}
                        <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 shrink-0">
                           {/* Total Items */}
                           <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                              <span className="text-secondary font-medium">{t('star.common.total', 'Total')}:</span>
                              <span className="font-bold text-primary">
                                 {!isSnapshotSaSubmitted
                                    ? t('star.common.items_answered_count', { answered: labStats.answered, total: labStats.total })
                                    : `${labStats.total} ${t('star.common.items', 'Items')}`}
                              </span>
                           </div>

                           <div className="h-3.5 w-px bg-light-gray/80" />

                           {/* Yes */}
                           <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                              <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                              <span>{labStats.yes}</span>
                           </div>

                           {/* No */}
                           <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                              <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                              <span>{labStats.no}</span>
                           </div>

                           {/* N/A */}
                           <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                              <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                              <span className="text-primary">{labStats.na}</span>
                           </div>
                        </div>

                        {/* Zone 3: Self-Audit Rating & Score Breakdown Button */}
                        <div className="flex items-center gap-2 shrink-0">
                           <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                              <span className="text-secondary font-medium text-[11px]">{t('star.common.self_audit_rating', 'Self-Audit Rating')}:</span>
                              {!isSnapshotSaSubmitted ? (
                                 <span className="text-secondary font-extrabold text-xs">—</span>
                              ) : (
                                 <>
                                    <Star size={13} className="text-yellow fill-yellow shrink-0" />
                                    <span className="text-amber-950 font-extrabold text-xs">
                                       {calculatedSelfAuditScores.star_rating.toFixed(2)}
                                    </span>
                                 </>
                              )}
                           </div>

                           {isSnapshotSaSubmitted && (
                              <button
                                 type="button"
                                 onClick={() => setIsScoreModalOpen(true)}
                                 className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                              >
                                 <Calculator size={13} />
                                 <span>{t('star.common.rating_breakdown', 'Rating Breakdown')}</span>
                              </button>
                           )}
                        </div>
                     </div>

               {/* Filter Toolbar */}
               <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
                  {/* Search Input */}
                  <div className="relative min-w-[200px] flex-[1.5] flex">
                     <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                        <Search size={15} />
                     </span>
                     <input
                        type="text"
                        placeholder={t('star.common.search_checklist_placeholder', 'Search checklist items, clauses...')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-1.5 text-primary text-xs focus:border-primary focus:outline-none transition"
                     />
                     {searchQuery && (
                        <button
                           type="button"
                           onClick={() => setSearchQuery('')}
                           className="absolute inset-y-0 right-3 flex items-center text-secondary hover:text-primary cursor-pointer"
                        >
                           <X size={14} />
                        </button>
                     )}
                  </div>

                  {/* Element Filter */}
                  <div className="relative flex-1 min-w-[160px] flex">
                     <select
                        value={selectedElement}
                        onChange={(e) => setSelectedElement(e.target.value)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-1.5 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">{t('star.common.all_10_elements', 'All 10 Elements')}</option>
                        {elements.map((el: any) => (
                           <option key={el.element_id} value={el.element_code || el.element_id}>
                              {el.element_code}: {el.element_name} ({Number(el.weightage) * 100}%)
                           </option>
                        ))}
                     </select>
                     <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Grouped Response Filter (<optgroup>) */}
                  <div className="relative flex-1 min-w-[180px] flex">
                     <select
                        value={responseFilter}
                        onChange={(e) => setResponseFilter(e.target.value as any)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-1.5 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                        <optgroup label={t('star.common.lab_self_audit', 'Lab Self-Audit')}>
                           <option value="LAB_YES">{t('star.common.lab_yes_count', { count: labStats.yes })}</option>
                           <option value="LAB_NO">{t('star.common.lab_no_count', { count: labStats.no })}</option>
                           <option value="LAB_NA">{t('star.common.lab_na_count', { count: labStats.na })}</option>
                        </optgroup>
                        <optgroup label={t('star.common.auditor_assessment', 'Auditor Assessment')}>
                           <option value="AUDITOR_REVISED">{t('star.common.auditor_revised_count', { count: auditorStats.discrepancies })}</option>
                           <option value="AUDITOR_YES">{t('star.common.auditor_yes_count', { count: auditorStats.yes })}</option>
                           <option value="AUDITOR_NO">{t('star.common.auditor_no_count', { count: auditorStats.no })}</option>
                           <option value="AUDITOR_NA">{t('star.common.auditor_na_count', { count: auditorStats.na })}</option>
                        </optgroup>
                     </select>
                     <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Reset Filters */}
                  {(selectedElement !== 'ALL' || responseFilter !== 'ALL' || searchQuery !== '') && (
                     <button
                        type="button"
                        onClick={() => {
                           setSelectedElement('ALL');
                           setResponseFilter('ALL');
                           setSearchQuery('');
                        }}
                        className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0">
                        {t('common.reset', 'Reset')}
                     </button>
                  )}
               </div>

               {/* 158-Item Side-by-Side Table (Lab Self-Audit vs Auditor Assessment & Findings) */}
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
                  <VerificationAuditTable
                     items={filteredItems as VerificationAuditItem[]}
                     responses={snapshotVerifMap}
                     readOnly={true}
                     onViewRtp={(rtp, itemNumber, itemText) =>
                        setSelectedRtp({
                           ...rtp,
                           statement_code: itemNumber || rtp?.statement_code,
                           statement_text: itemText || rtp?.statement_text,
                        })
                     }
                  />
               )}
            </>
         )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-light-gray bg-field flex items-center justify-end shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 rounded-xl bg-primary text-white text-xs font-bold shadow-xs hover:bg-selected transition active:scale-95 cursor-pointer"
               >
                  {t('common.close', 'Close')}
               </button>
            </div>
         </div>

         {/* Score Modal for Archived Attempt */}
         {isScoreModalOpen && (
            <SelfAuditScoreModal
               isOpen={isScoreModalOpen}
               onClose={() => setIsScoreModalOpen(false)}
               elementScores={calculatedSelfAuditScores.scores}
               totalContribution={calculatedSelfAuditScores.total_contribution}
               starRating={calculatedSelfAuditScores.star_rating}
               starTier={`${calculatedSelfAuditScores.star_rating.toFixed(2)} ★`}
               title={t('star.common.self_audit_breakdown_title', 'Self-Audit Rating Breakdown')}
               ratingLabel={t('star.common.self_audit_rating', 'Self-Audit Rating')}
               ratingHint={t(
                  'star.common.self_audit_rating_hint',
                  'Calculated based on the current self-audit responses and subject to audit verification and committee approval.'
               )}
            />
         )}

         {/* RTP Modal */}
         {selectedRtp && (
            <RtpModal
               isOpen={Boolean(selectedRtp)}
               onClose={() => setSelectedRtp(null)}
               rtp={selectedRtp}
               labId=""
               statementCode={selectedRtp.statement_code || ''}
               statementText={selectedRtp.statement_text || ''}
               readOnly={true}
            />
         )}
      </div>
   );
};

export default SelfAuditHistoryModal;
