import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   ExternalLink,
   FileClock,
   MessageSquare,
   Paperclip,
   ShieldCheck,
} from 'lucide-react';
import {
   resolveAssetUrl,
   parseEvidenceFile,
   type StarAuditHistoryItem,
} from '../../../services/star';

interface ScAuditHistoryModalProps {
   isOpen: boolean;
   onClose: () => void;
   historySnapshots: StarAuditHistoryItem[];
   initialAttempt?: number;
   labName?: string;
}

const cleanRemark = (str?: string | null) => {
   if (!str) return '';
   return str.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim();
};

export const ScAuditHistoryModal: React.FC<ScAuditHistoryModalProps> = ({
   isOpen,
   onClose,
   historySnapshots,
   initialAttempt,
   labName: _labName,
}) => {
   const { t, i18n } = useTranslation();

   const [selectedAttempt, setSelectedAttempt] = useState<number>(
      initialAttempt || historySnapshots[0]?.attempt || 1
   );

   const activeSnapshot = useMemo(() => {
      return (
         historySnapshots.find((s) => s.attempt === selectedAttempt) ||
         historySnapshots[0] ||
         null
      );
   }, [historySnapshots, selectedAttempt]);

   const isBm = i18n.language === 'ms' || i18n.language === 'bm' || i18n.language?.startsWith('ms');

   const snapshotItems: any[] = useMemo(() => {
      if (!activeSnapshot?.sc_snapshot) return [];
      if (Array.isArray(activeSnapshot.sc_snapshot)) return activeSnapshot.sc_snapshot;
      return [];
   }, [activeSnapshot]);

   const metrics = useMemo(() => {
      let complied = 0;
      let violated = 0;
      snapshotItems.forEach((item) => {
         if (item.is_violate === false) complied++;
         else if (item.is_violate === true) violated++;
      });
      return {
         total: snapshotItems.length,
         complied,
         violated,
      };
   }, [snapshotItems]);

   const passedDateStr = useMemo(() => {
      if (!activeSnapshot) return null;
      if (Array.isArray(activeSnapshot.sc_snapshot)) {
         const withTime = activeSnapshot.sc_snapshot.find((i: any) => i.submitted_at);
         if (withTime?.submitted_at) return withTime.submitted_at;
         const withUpdated = activeSnapshot.sc_snapshot.find((i: any) => i.updated_at);
         if (withUpdated?.updated_at) return withUpdated.updated_at;
         const withCreated = activeSnapshot.sc_snapshot.find((i: any) => i.created_at);
         if (withCreated?.created_at) return withCreated.created_at;
      } else if (activeSnapshot.sc_snapshot?.submitted_at) {
         return activeSnapshot.sc_snapshot.submitted_at;
      }
      return null;
   }, [activeSnapshot]);

   if (!isOpen || !activeSnapshot) return null;

   return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in">
         <div className="w-full max-w-7xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-light-gray">
            {/* Modal Header Banner (Same style as Rating Breakdown modal) */}
            <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
               <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs">
                     <FileClock size={15} />
                  </div>
                  <div>
                     <h2 className="text-lg font-bold text-primary">
                        {t('star_sc_archived_attempt_modal_title', 'Archived Safety Compliance Attempt')}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Dedicated Archived Attempts Tab Bar */}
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
                           className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${selectedAttempt === snap.attempt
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
               {/* Executive Metric Banner (Exact same as RFaC SC tab metric banner) */}
               <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Zone 1: Status & Submission Metadata */}
                  <div className="flex items-center gap-2.5 min-w-[220px]">
                     <div className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border bg-light-green text-green border-green/20">
                        <ShieldCheck size={18} className="stroke-[2.2]" />
                     </div>
                     <div>
                        <div className="flex items-center gap-2">
                           <span className="text-xs font-bold text-primary">
                              {t('star_sc_submitted_title', 'Safety Compliance Submitted')}
                           </span>
                        </div>
                        <p className="text-[11px] text-secondary font-medium">
                           {passedDateStr
                              ? `${new Date(passedDateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date(passedDateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                              : '15 Safety Compliance Items Compliant'}
                        </p>
                     </div>
                  </div>

                  {/* Zone 2: Compliance Metrics Counter Badges */}
                  <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                     {/* Total Items */}
                     <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                        <span className="text-secondary font-medium">Total:</span>
                        <span className="font-bold text-primary">{metrics.total} Items</span>
                     </div>

                     <div className="h-3.5 w-px bg-light-gray/80" />

                     {/* Compliant */}
                     <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-green text-green text-xs font-bold border border-green/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-green" />
                        <span className="font-medium text-secondary">Compliant:</span>
                        <span>{metrics.complied}</span>
                     </div>

                     {/* Violations */}
                     <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-red text-red text-xs font-bold border border-red/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-red" />
                        <span className="font-medium text-secondary">Violations:</span>
                        <span>{metrics.violated}</span>
                     </div>
                  </div>
               </div>

               {/* 15 Safety Compliance Evaluation Table (Exact same style as RFaC Monitoring SC Tab) */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                     <table className="w-full text-left border-collapse min-w-[850px]">
                        {/* Table Header */}
                        <thead>
                           <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                              <th className="py-3.5 px-3 w-12 text-center">{t('star_th_no', 'No.')}</th>
                              <th className="py-3.5 px-4 border-l border-light-gray/50">
                                 {t('star_th_sc_item', 'Safety Compliance Item')}
                              </th>
                              <th className="py-3.5 px-3 w-[150px] min-w-[140px] text-center border-l border-light-gray/50">
                                 {t('star_th_evaluation', 'Evaluation')}
                              </th>
                              <th className="py-3.5 px-3.5 min-w-[260px] border-l border-light-gray/50">
                                 {t('star_th_evidence_remark', 'Evidence & Remark')}
                              </th>
                           </tr>
                        </thead>

                        {/* Table Body */}
                        <tbody className="divide-y divide-light-gray/60 text-xs">
                           {snapshotItems.length === 0 ? (
                              <tr>
                                 <td colSpan={4} className="py-8 text-center text-secondary font-medium">
                                    No evaluation snapshot found for this attempt.
                                 </td>
                              </tr>
                           ) : (
                              snapshotItems.map((item: any, index: number) => {
                                 const criterionText = isBm
                                    ? item.sc_item || item.sc_item_en
                                    : item.sc_item_en || item.sc_item;
                                 const hasViolation = item.is_violate === true;
                                 const isNoViolation = item.is_violate === false;

                                 const parsedEv = parseEvidenceFile(item.evidence_url);
                                 const clean = cleanRemark(item.remark);

                                 return (
                                    <tr key={item.sc_item_id || item.sc_code || index} className="hover:bg-slate-50/50 transition">
                                       {/* 1. Item Index */}
                                       <td className="py-3.5 px-3 align-top text-center font-bold text-primary tabular-nums w-12">
                                          {index + 1}
                                       </td>

                                       {/* 2. Safety Compliance Item Text */}
                                       <td className="py-3.5 px-4 align-top border-l border-light-gray/50">
                                          <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                             {criterionText}
                                          </p>
                                       </td>

                                       {/* 3. Evaluation Status Pill */}
                                       <td className="py-3.5 px-3 align-top text-center w-[150px] min-w-[140px] border-l border-light-gray/50">
                                          <div className="flex items-center justify-center">
                                             {hasViolation ? (
                                                <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-[120px] py-1 rounded-full text-xs border border-red/20 whitespace-nowrap">
                                                   <span>{t('star_violation', 'Violation')}</span>
                                                </span>
                                             ) : isNoViolation ? (
                                                <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-[120px] py-1 rounded-full text-xs border border-green/20 whitespace-nowrap">
                                                   <span>{t('star_no_violation', 'No Violation')}</span>
                                                </span>
                                             ) : (
                                                <span className="text-xs text-secondary/40 font-medium">—</span>
                                             )}
                                          </div>
                                       </td>

                                       {/* 4. Evidence & Remark */}
                                       <td className="py-3.5 px-3.5 align-top min-w-[260px] border-l border-light-gray/50">
                                          {(() => {
                                             if (!parsedEv?.url && !clean) {
                                                return (
                                                   <div className="text-center">
                                                      <span className="text-xs text-secondary/40 font-medium">—</span>
                                                   </div>
                                                );
                                             }

                                             return (
                                                <div className="space-y-2 w-full max-w-full min-w-0">
                                                   {/* Uploaded Evidence File */}
                                                   {parsedEv?.url && (
                                                      <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                                         <div className="group flex items-center justify-between gap-1 rounded-lg border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-2 py-1 text-xs text-primary transition shadow-2xs w-full min-w-0">
                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                                                               <Paperclip size={12} className="shrink-0 text-primary" />
                                                               <a
                                                                  href={resolveAssetUrl(parsedEv.url)}
                                                                  target="_blank"
                                                                  rel="noreferrer"
                                                                  className="font-medium truncate hover:underline hover:text-selected text-[11.5px] block min-w-0 flex-1"
                                                                  title={parsedEv.name}
                                                               >
                                                                  {parsedEv.name}
                                                               </a>
                                                            </div>
                                                            <a
                                                               href={resolveAssetUrl(parsedEv.url)}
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
                                                      <div
                                                         className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${parsedEv?.url ? 'mt-1.5' : ''
                                                            }`}
                                                      >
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
                                    </tr>
                                 );
                              })
                           )}
                        </tbody>
                     </table>
                  </div>
               </div>
            </div>

            {/* Modal Footer (Same style as Rating Breakdown modal) */}
            <div className="p-5 border-t border-light-gray bg-field flex items-center justify-end shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary hover:bg-selected px-5 py-2 text-sm font-bold text-white transition cursor-pointer shadow-sm active:scale-95"
               >
                  <span>{t('close', 'Close')}</span>
               </button>
            </div>
         </div>
      </div>
   );
};

export default ScAuditHistoryModal;
