import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Calculator,
   ChevronDown,
   FileClock,
   Inbox,
   RotateCcw,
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
                  vMap[it.checklist_item_id] = it.verification_response;
               }
               if (!sMap[it.checklist_item_id] && it.self_response) {
                  sMap[it.checklist_item_id] = it.self_response;
               }
            }
         });
      } else if (typeof rawVerifList === 'object' && rawVerifList !== null) {
         Object.entries(rawVerifList).forEach(([id, vResp]: [string, any]) => {
            if (vResp) vMap[id] = vResp;
         });
      }

      // 3. Build unified items list
      let items: any[] = [];

      if (rawSnapItems.length > 0) {
         items = rawSnapItems.map((snapItem: any) => {
            const master = masterItemMap.get(snapItem.checklist_item_id);
            const itemObj = master?.item || {
               checklist_item_id: snapItem.checklist_item_id,
               item_number: snapItem.item_number || '',
               checklist_item: snapItem.checklist_item || '',
               sub_element_title: snapItem.sub_element_title || '',
               expected_evidence: snapItem.expected_evidence || [],
            };
            const elementObj = master?.element || {
               element_id: master?.item?.element_id || '',
               element_code: master?.element?.element_code || (snapItem.item_number || itemObj.item_number || '').replace(/[0-9]/g, '') || '',
               element_name: '',
               weightage: 0,
            };

            const sResp = snapItem.self_response || sMap[snapItem.checklist_item_id] || null;
            const vResp = snapItem.verification_response || vMap[snapItem.checklist_item_id] || null;
            const itemRtp =
               vResp?.rtp ||
               sResp?.rtp ||
               rtpsList.find(
                  (r: any) =>
                     r.audit_response_id === vResp?.audit_response_id ||
                     r.checklist_item_id === snapItem.checklist_item_id ||
                     r.statement_code === (snapItem.item_number || itemObj.item_number)
               ) ||
               null;

            return {
               checklist_item_id: snapItem.checklist_item_id,
               element_id: elementObj.element_id,
               element_code: elementObj.element_code,
               element_name: elementObj.element_name,
               weightage: elementObj.weightage,
               item_number: snapItem.item_number || itemObj.item_number,
               sub_element_title: itemObj.sub_element_title || snapItem.sub_element_title || '',
               checklist_item: snapItem.checklist_item || itemObj.checklist_item,
               expected_evidence: itemObj.expected_evidence || snapItem.expected_evidence || [],
               self_response: sResp,
               verification_response: vResp
                  ? {
                       ...vResp,
                       rtp: itemRtp,
                    }
                  : null,
            };
         });
      } else {
         // Fallback from elements (el.items or el.checklist_items)
         items = (elements || []).flatMap((el: any) =>
            (el.items || el.checklist_items || []).map((item: any) => {
               const sResp = sMap[item.checklist_item_id] || item.self_response || null;
               const vResp = vMap[item.checklist_item_id] || item.verification_response || null;
               const itemRtp =
                  vResp?.rtp ||
                  sResp?.rtp ||
                  rtpsList.find(
                     (r: any) =>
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
                  self_response: sResp,
                  verification_response: vResp
                     ? {
                          ...vResp,
                          rtp: itemRtp,
                       }
                     : null,
               };
            })
         );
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
         const vAns = vResp?.audit_response;
         const sAns = sResp?.audit_response;

         if (vAns === 'YES') snapYes++;
         else if (vAns === 'NO') snapNo++;
         else if (vAns === 'N/A') snapNa++;

         if (sAns && vAns && sAns !== vAns) {
            snapDiscrepancies++;
         }
      });

      return { snapTotal, snapYes, snapNo, snapNa, snapDiscrepancies };
   }, [snapshotItems, selfRespMap, verifRespMap]);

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

   const isVerified = activeSnapshot.outcome === 'VERIFIED';
   const returnReason = activeSnapshot.return_reason;
   const assignedAuditor = activeSnapshot.submitter;
   const starRating =
      activeSnapshot.star_rating !== undefined && activeSnapshot.star_rating !== null
         ? Number(activeSnapshot.star_rating)
         : calculatedVerificationScores.star_rating;
   const submittedDateStr = activeSnapshot.submitted_at || activeSnapshot.created_at;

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
                        {t('star_va_archived_findings_modal_title', 'Archived Verification Findings')}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Dedicated Archived Attempts Tab Bar (Pinned at top) */}
            {historySnapshots.length > 0 && (
               <div className="px-6 py-2.5 bg-primary/5 border-b border-light-gray/80 flex items-center gap-3 shrink-0 overflow-x-auto">
                  <span className="text-xs font-bold text-secondary tracking-wider shrink-0">
                     {t('star_select_attempt', 'Archived Attempts')}:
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
                           Attempt {snap.attempt}
                        </button>
                     ))}
                  </div>
               </div>
            )}

            {/* Modal Content Scrollable Area */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
               {/* Executive Unified Header for Snapshot (Exact Match to RFaC Tab 4) */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                  <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                     {/* Zone 1: Status & Outcome */}
                     <div className="flex items-center gap-2.5 min-w-[220px]">
                        <div
                           className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              isVerified
                                 ? 'bg-light-green text-green border-green/20'
                                 : 'bg-light-red text-red border-red/20'
                           }`}
                        >
                           {isVerified ? <UserCheck size={18} /> : <ShieldAlert size={18} />}
                        </div>
                        <div>
                           <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-primary">
                                 {isVerified
                                    ? t('star_audit_verified', 'Audit Verified')
                                    : t('star_audit_verification_failed', 'Audit Verification Failed')}
                              </span>
                           </div>
                           <p className="text-[11px] text-secondary font-medium">
                              {submittedDateStr
                                 ? `${new Date(submittedDateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date(submittedDateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                                 : '—'}
                           </p>
                        </div>
                     </div>

                     {/* Zone 2: Compliance Metrics Counter Badges */}
                     <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 shrink-0">
                        {/* Total Items */}
                        <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                           <span className="text-secondary font-medium">{t('total', 'Total')}:</span>
                           <span className="font-bold text-primary">{snapTotal} Items</span>
                        </div>

                        <div className="h-3.5 w-px bg-light-gray/80" />

                        {/* Yes Compliant */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-green text-green text-xs font-bold border border-green/20">
                           <span className="w-1.5 h-1.5 rounded-full bg-green" />
                           <span className="font-medium text-secondary">Yes:</span>
                           <span>{snapYes}</span>
                        </div>

                        {/* No */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-red text-red text-xs font-bold border border-red/20">
                           <span className="w-1.5 h-1.5 rounded-full bg-red" />
                           <span className="font-medium text-secondary">No:</span>
                           <span>{snapNo}</span>
                        </div>

                        {/* N/A */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white text-secondary text-xs font-bold border border-light-gray">
                           <span className="w-1.5 h-1.5 rounded-full bg-secondary/60" />
                           <span className="font-medium text-secondary">N/A:</span>
                           <span className="text-primary">{snapNa}</span>
                        </div>

                        {/* Revised if any */}
                        {snapDiscrepancies > 0 && (
                           <>
                              <div className="h-3.5 w-px bg-light-gray/80" />
                              <div
                                 className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-orange text-orange text-xs font-bold border border-orange/20"
                                 title={t('star_revised_tooltip', "Auditor's answer differs from the lab's self-audit answer")}
                              >
                                 <span className="w-1.5 h-1.5 rounded-full bg-orange" />
                                 <span className="font-medium text-secondary">{t('star_revised_title', 'Revised')}:</span>
                                 <span>{snapDiscrepancies}</span>
                              </div>
                           </>
                        )}
                     </div>

                     {/* Zone 3: Auditor-Verified Rating & Rating Breakdown Button */}
                     <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                           <span className="text-secondary font-medium text-[11px]">
                              {t('star_auditor_verified_rating', 'Auditor-Verified Rating')}:
                           </span>
                           <Star size={13} className="text-yellow fill-yellow shrink-0" />
                           <span className="text-amber-950 font-extrabold text-xs">
                              {starRating.toFixed(2)}
                           </span>
                        </div>

                        <button
                           type="button"
                           onClick={() => setIsScoreModalOpen(true)}
                           className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                        >
                           <Calculator size={13} />
                           <span>{t('star_view_scores_btn', 'Rating Breakdown')}</span>
                        </button>
                     </div>
                  </div>

                  {/* Integrated Auditor Return Reason Bar if failed */}
                  {returnReason && (
                     <div className="border-t border-red/20 bg-light-red/40 px-4 py-3 flex items-start gap-2.5 text-xs">
                        <div className="w-9 flex items-center justify-center shrink-0 pt-0.5">
                           <div className="h-6 w-6 rounded-lg bg-red text-white flex items-center justify-center shadow-2xs">
                              <RotateCcw size={13} />
                           </div>
                        </div>
                        <div className="flex-1 space-y-0.5">
                           <div className="flex items-center gap-2">
                              <span className="font-bold text-red text-xs">
                                 {t('star_re_audit_requested', 'Re-Audit Requested')}
                              </span>
                              {assignedAuditor?.full_name && (
                                 <span className="text-[11px] text-secondary font-medium">
                                    • by {assignedAuditor.full_name}
                                    {assignedAuditor.email ? ` (${assignedAuditor.email})` : ''}
                                 </span>
                              )}
                           </div>
                           <p className="text-[11px] text-secondary font-medium leading-relaxed">
                              <span className="mr-1">{t('star_auditor_remark_prefix', 'Auditor Remark:')}</span>
                              <span>{returnReason}</span>
                           </p>
                        </div>
                     </div>
                  )}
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
                        placeholder="Search checklist items, clauses, findings..."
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
                        <option value="ALL">All 10 Elements</option>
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
                        <option value="ALL">All Responses</option>
                        <option value="DISCREPANCIES">{t('star_revised_title', 'Revised')} ({snapDiscrepancies})</option>
                        <option value="NO">No ({snapNo})</option>
                        <option value="YES">Yes ({snapYes})</option>
                        <option value="N/A">N/A ({snapNa})</option>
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
                        {t('reset', 'Reset')}
                     </button>
                  )}
               </div>

               {/* Verification Table */}
               {filteredItems.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-xs border border-light-gray">
                     <Inbox size={48} className="mb-4 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-primary">
                        {t('no_checklist_items_match', 'No checklist items match the filter criteria.')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                        {t('try_clearing_filters', 'Try clearing filters or changing your search term.')}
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
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-light-gray bg-field flex items-center justify-end shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary hover:bg-selected px-5 py-2 text-sm font-bold text-white transition cursor-pointer shadow-sm active:scale-95"
               >
                  <span>{t('close', 'Close')}</span>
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
               title={t('star_rating_breakdown', 'Rating Breakdown')}
               ratingLabel={t('star_auditor_verified_rating', 'Auditor-Verified Rating')}
               ratingHint={t(
                  'star_auditor_verified_rating_hint',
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
