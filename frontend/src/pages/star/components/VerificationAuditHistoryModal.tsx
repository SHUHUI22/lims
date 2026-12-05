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
   ShieldAlert,
   Star,
   UserCheck,
   X,
} from 'lucide-react';
import {
   type StarAuditHistoryItem,
   type VerificationAuditElement,
   type SelfAuditResponseItem,
   type StarElementScoreInfo,
} from '../../../services/star';
import { VerificationAuditTable } from './VerificationAuditTable';
import { SelfAuditScoreModal } from './SelfAuditScoreModal';
import RtpModal from './RtpModal';
import { formatDatetime } from '../../../utils/dateUtils';

interface VerificationAuditHistoryModalProps {
   isOpen: boolean;
   onClose: () => void;
   historySnapshots: StarAuditHistoryItem[];
   elements?: VerificationAuditElement[] | any[];
   initialAttempt?: number;
   labName?: string;
}

export const VerificationAuditHistoryModal: React.FC<VerificationAuditHistoryModalProps> = ({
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
   const [responseFilter, setResponseFilter] = useState<'ALL' | 'DISCREPANCIES' | 'YES' | 'NO' | 'N/A'>('ALL');
   const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);
   const [selectedRtp, setSelectedRtp] = useState<any | null>(null);

   const activeSnapshot = useMemo(() => {
      return (
         historySnapshots.find((s) => s.attempt === selectedAttempt) ||
         historySnapshots[0] ||
         null
      );
   }, [historySnapshots, selectedAttempt]);

   // Parse both self_audit_snapshot and verification_snapshot
   const { snapshotItems, selfRespMap, verifRespMap } = useMemo(() => {
      const sMap: Record<string, SelfAuditResponseItem> = {};
      const vMap: Record<string, SelfAuditResponseItem> = {};
      const rtpsList: any[] = activeSnapshot?.rtps_snapshot || [];

      // Build lookup maps from elements (supporting both el.items and el.checklist_items)
      const masterItemMap = new Map<string, any>();
      const masterElementMap = new Map<string, any>();
      (elements || []).forEach((el: any) => {
         masterElementMap.set(el.element_id, el);
         const list = el.items || el.checklist_items || [];
         list.forEach((it: any) => {
            masterItemMap.set(it.checklist_item_id, { item: it, element: el });
         });
      });

      let rawSaList = activeSnapshot?.self_audit_snapshot;
      if (typeof rawSaList === 'string') {
         try {
            rawSaList = JSON.parse(rawSaList);
         } catch {
            rawSaList = [];
         }
      }

      // 1. Parse Self-Audit Snapshot (Pure Lab responses)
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

               const matchedRtp =
                  parsedResp.rtp ||
                  rtpsList.find(
                     (r: any) =>
                        r.audit_response?.checklist_item_id === id ||
                        r.checklist_item_id === id ||
                        r.statement_code === snapItem.item_number
                  ) ||
                  null;

               sMap[id] = {
                  ...parsedResp,
                  checklist_item_id: id,
                  rtp: matchedRtp,
               };
            });
         } else if (typeof rawSaList === 'object' && rawSaList !== null) {
            Object.entries(rawSaList).forEach(([id, rawResp]: [string, any]) => {
               if (typeof rawResp === 'object' && rawResp !== null) {
                  sMap[id] = { ...rawResp, checklist_item_id: id };
               }
            });
         }
      }

      // 2. Parse Verification Snapshot (Auditor evaluations)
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
                     sMap[it.checklist_item_id] = rawS;
                  } else if (typeof rawS === 'string' && rawS.trim()) {
                     sMap[it.checklist_item_id] = {
                        audit_response: rawS,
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

      // 3. Build unified items list — always show ALL checklist items (from master elements),
      //    merging in snapshot data from verification_snapshot and self_audit_snapshot.
      //    This ensures the table shows all 158 items even when verification was in-progress.

      // Index verification snapshot items by checklist_item_id
      const vaSnapMap = new Map<string, any>();
      rawSnapItems.forEach((snapItem: any) => {
         if (snapItem.checklist_item_id) {
            vaSnapMap.set(snapItem.checklist_item_id, snapItem);
         }
      });

      // Determine base items: prefer master elements (full 158), fall back to snapshot data
      const hasMasterElements = elements && elements.length > 0 &&
         (elements || []).some((el: any) => (el.items || el.checklist_items || []).length > 0);

      let items: any[] = [];

      if (hasMasterElements) {
         // Use master elements as base — guarantees all items appear
         items = (elements || []).flatMap((el: any) =>
            (el.items || el.checklist_items || []).map((item: any) => {
               const snapItem = vaSnapMap.get(item.checklist_item_id);
               const rawSelf = snapItem?.self_response || sMap[item.checklist_item_id] || null;
               const rawVerif = snapItem?.verification_response || vMap[item.checklist_item_id] || null;

               // Normalize self_response
               let sResp: any = null;
               if (typeof rawSelf === 'object' && rawSelf !== null) {
                  sResp = rawSelf;
               } else if (typeof rawSelf === 'string' && rawSelf.trim()) {
                  sResp = { audit_response: rawSelf, checklist_item_id: item.checklist_item_id } as any;
               }
               if (!sResp) sResp = sMap[item.checklist_item_id] || null;

               // Normalize verification_response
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

               const itemRtp =
                  vResp?.rtp ||
                  sResp?.rtp ||
                  rtpsList.find(
                     (r: any) =>
                        r.audit_response_id === vResp?.audit_response_id ||
                        r.checklist_item_id === item.checklist_item_id ||
                        r.statement_code === item.item_number
                  ) ||
                  null;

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
                  self_response: sResp
                     ? {
                          ...sResp,
                          rtp: itemRtp,
                       }
                     : null,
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

            const itemRtp =
               vResp?.rtp ||
               sResp?.rtp ||
               rtpsList.find(
                  (r: any) =>
                     r.audit_response_id === vResp?.audit_response_id ||
                     r.checklist_item_id === snapItem.checklist_item_id ||
                     r.statement_code === snapItem.item_number
               ) ||
               null;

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
               self_response:
                  sResp && typeof sResp === 'object'
                     ? {
                          ...sResp,
                          rtp: itemRtp,
                       }
                     : sResp,
               verification_response: vResp
                  ? {
                       ...vResp,
                       rtp: itemRtp,
                    }
                  : null,
            };
         });
      }

      return { snapshotItems: items, selfRespMap: sMap, verifRespMap: vMap };
   }, [activeSnapshot, elements]);

   // Calculate Verification scores based on auditor verification responses
   const calculatedVerificationScores = useMemo(() => {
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
         const items = el.items || el.checklist_items || [];
         const totalOriginal = el.total_original_list || items.length;

         let numOfNa = 0;
         let numYesOnly = 0;

         items.forEach((it: any) => {
            const resp = verifRespMap[it.checklist_item_id];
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
   }, [elements, verifRespMap]);

   // Compute statistics strictly from the Verification responses to match RFaC Tab 4
   const { snapTotal, snapYes, snapNo, snapNa, snapDiscrepancies } = useMemo(() => {
      const snapTotal = snapshotItems.length;
      let snapYes = 0;
      let snapNo = 0;
      let snapNa = 0;
      let snapDiscrepancies = 0;

      snapshotItems.forEach((item) => {
         const vResp = verifRespMap[item.checklist_item_id] || item.verification_response;
         const sResp = item.self_response || selfRespMap[item.checklist_item_id];
         const vAns = typeof vResp === 'object' && vResp !== null ? vResp.audit_response : vResp;
         const sAns = typeof sResp === 'object' && sResp !== null ? sResp.audit_response : sResp;

         if (vAns === 'YES') snapYes++;
         else if (vAns === 'NO') snapNo++;
         else if (vAns === 'N/A') snapNa++;

         if (sAns && vAns && sAns !== vAns) {
            snapDiscrepancies++;
         }
      });

      return { snapTotal, snapYes, snapNo, snapNa, snapDiscrepancies };
   }, [snapshotItems, selfRespMap, verifRespMap]);
   const snapAnswered = snapYes + snapNo + snapNa;

   // Filter items based on Element, Response Filter, and Search Query (same as RFaC Tab 4)
   const filteredItems = useMemo(() => {
      let result = snapshotItems;

      if (selectedElement !== 'ALL') {
         result = result.filter(
            (item) => item.element_code === selectedElement || item.element_id === selectedElement || item.item_number?.startsWith(selectedElement)
         );
      }

      if (responseFilter === 'DISCREPANCIES') {
         result = result.filter((item) => {
            const vResp = verifRespMap[item.checklist_item_id] || item.verification_response;
            const sResp = item.self_response || selfRespMap[item.checklist_item_id];
            return sResp?.audit_response && vResp?.audit_response && sResp.audit_response !== vResp.audit_response;
         });
      } else if (responseFilter !== 'ALL') {
         result = result.filter((item) => {
            const vResp = verifRespMap[item.checklist_item_id] || item.verification_response;
            return vResp?.audit_response === responseFilter;
         });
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
   }, [snapshotItems, selectedElement, responseFilter, searchQuery, selfRespMap, verifRespMap]);

   if (!isOpen || !activeSnapshot) return null;

   const isVerificationConducted = useMemo(() => {
      if (!activeSnapshot) return false;
      if (
         activeSnapshot.reaudit_stage === 'SAFETY_COMPLIANCE' ||
         activeSnapshot.reaudit_stage === 'SELF_AUDIT'
      ) {
         return false;
      }
      return (
         Array.isArray(activeSnapshot.verification_snapshot) &&
         activeSnapshot.verification_snapshot.length > 0
      );
   }, [activeSnapshot]);

   const isVerified = isVerificationConducted && Boolean(activeSnapshot.verification_submitted) && snapTotal > 0 && snapAnswered === snapTotal;
   const isVerificationIncomplete = isVerificationConducted && !isVerified;
   const starRating =
      activeSnapshot.star_rating !== undefined && activeSnapshot.star_rating !== null
         ? Number(activeSnapshot.star_rating)
         : calculatedVerificationScores.star_rating;
   const submittedDateStr = isVerificationIncomplete
      ? activeSnapshot.reaudit_requested_at || activeSnapshot.submitted_at || activeSnapshot.created_at
      : activeSnapshot.submitted_at || activeSnapshot.created_at;

   const elementScores =
      activeSnapshot.scores_snapshot && Array.isArray(activeSnapshot.scores_snapshot) && activeSnapshot.scores_snapshot.length > 0
         ? activeSnapshot.scores_snapshot
         : calculatedVerificationScores.scores;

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
                        {t('star.verification.archived_findings_modal_title', 'Archived Verification Findings')}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Dedicated Archived Attempts Tab Bar (Pinned at top) */}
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
               {!isVerificationConducted ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Lock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.verification.not_started_title', 'Audit Verification not started')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star.verification.not_started_desc', 'This attempt was archived before reaching the Audit Verification stage.')}
                     </p>
                  </div>
               ) : (
                  <>
                     {/* Executive Unified Header for Snapshot (Exact Match to RFaC Tab 4) */}
                     <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                        <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                           {/* Zone 1: Status & Outcome */}
                           <div className="flex items-center gap-2.5 min-w-[220px]">
                              <div
                                 className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                                    isVerified
                                       ? 'bg-light-green text-green border-green/20'
                                       : isVerificationIncomplete
                                          ? 'bg-light-orange text-orange border-orange/20'
                                          : 'bg-light-red text-red border-red/20'
                                 }`}
                              >
                                 {isVerified ? <UserCheck size={18} /> : isVerificationIncomplete ? <Clock size={18} /> : <ShieldAlert size={18} />}
                              </div>
                              <div>
                                 <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-primary">
                                       {isVerified
                                          ? t('star.common.audit_verified', 'Audit Verified')
                                          : isVerificationIncomplete
                                             ? t('star.verification.incomplete_title', 'Audit Verification Incomplete')
                                             : t('star.common.audit_verification_failed', 'Audit Verification Failed')}
                                    </span>
                                 </div>
                                 <p className="text-xs text-secondary mt-0.5">
                                    {submittedDateStr
                                       ? `${isVerificationIncomplete ? `${t('star.common.archived_on', 'Archived on')}: ` : ''}${formatDatetime(submittedDateStr)}`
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
                              {isVerificationIncomplete
                                 ? t('star.common.items_answered_count', { answered: snapAnswered, total: snapTotal })
                                 : `${snapTotal} ${t('star.common.items', 'Items')}`}
                           </span>
                        </div>

                        <div className="h-3.5 w-px bg-light-gray/80" />

                        {/* Yes Compliant */}
                        <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                           <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                           <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                           <span>{snapYes}</span>
                        </div>

                        {/* No */}
                        <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                           <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                           <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                           <span>{snapNo}</span>
                        </div>

                        {/* N/A */}
                        <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                           <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                           <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                           <span className="text-primary">{snapNa}</span>
                        </div>

                        {/* Revised if any */}
                        {snapDiscrepancies > 0 && (
                           <>
                              <div
                                 className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap"
                                 title={t('star.common.revised_tooltip', "Auditor's answer differs from the lab's self-audit answer")}
                              >
                                 <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                                 <span className="font-medium text-secondary">{t('star.common.revised', 'Revised')}:</span>
                                 <span>{snapDiscrepancies}</span>
                              </div>
                           </>
                        )}
                     </div>

                     {/* Zone 3: Auditor-Verified Rating & Rating Breakdown Button */}
                     <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                           <span className="text-secondary font-medium text-[11px]">
                              {t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}:
                           </span>
                           {isVerificationIncomplete ? (
                              <span className="text-secondary font-extrabold text-xs">—</span>
                           ) : (
                              <>
                                 <Star size={13} className="text-yellow fill-yellow shrink-0" />
                                 <span className="text-amber-950 font-extrabold text-xs">
                                    {starRating.toFixed(2)}
                                 </span>
                              </>
                           )}
                        </div>

                        {!isVerificationIncomplete && (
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

               </div>

               {/* Filter Options Toolbar (Matching RFaC Tab 4) */}
               <div className="bg-white p-4 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
                  {/* Search Input */}
                  <div className="relative min-w-[240px] flex-[1.5] flex">
                     <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                        <Search size={16} />
                     </span>
                     <input
                        type="text"
                        placeholder={t('star.monitoring.search_verification_findings_placeholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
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
                  <div className="relative flex-1 min-w-[200px] flex">
                     <select
                        value={selectedElement}
                        onChange={(e) => setSelectedElement(e.target.value)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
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

                  {/* Response Filter */}
                  <div className="relative flex-1 min-w-[140px] flex">
                     <select
                        value={responseFilter}
                        onChange={(e) => setResponseFilter(e.target.value as any)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                        <option value="DISCREPANCIES">{t('star.common.revised', 'Revised')} ({snapDiscrepancies})</option>
                        <option value="NO">{t('star.common.no', 'No')} ({snapNo})</option>
                        <option value="YES">{t('star.common.yes', 'Yes')} ({snapYes})</option>
                        <option value="N/A">{t('common.not_applicable', 'N/A')} ({snapNa})</option>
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
                        className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0">
                        {t('common.reset', 'Reset')}
                     </button>
                  )}
               </div>

               {/* Verification Table */}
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
                     items={filteredItems}
                     responses={verifRespMap}
                     readOnly={true}
                     onViewRtp={(rtp) => setSelectedRtp(rtp)}
                  />
               )}
            </>
         )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-light-gray bg-field flex items-center justify-end shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary hover:bg-selected px-5 py-2 text-sm font-bold text-white transition cursor-pointer shadow-sm active:scale-95"
               >
                  <span>{t('common.close', 'Close')}</span>
               </button>
            </div>
         </div>

         {/* Score Modal for Auditor-Verified Rating */}
         {isScoreModalOpen && (
            <SelfAuditScoreModal
               isOpen={isScoreModalOpen}
               onClose={() => setIsScoreModalOpen(false)}
               elementScores={elementScores}
               totalContribution={starRating}
               starRating={starRating}
               starTier={`${starRating.toFixed(2)} ★`}
               title={t('star.common.rating_breakdown', 'Rating Breakdown')}
               ratingLabel={t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}
               ratingHint={t(
                  'star.common.auditor_verified_rating_hint',
                  'Calculated based on the archived Auditor Verification responses for this attempt.'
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

export default VerificationAuditHistoryModal;
