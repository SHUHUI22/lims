import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Paperclip,
   Upload,
   X,
   Loader2,
   CheckCircle2,
   XCircle,
   MinusCircle,
   ExternalLink,
   MessageSquare,
   Eye,
} from 'lucide-react';
import {
   type VerificationAuditItem,
   type SelfAuditResponseItem,
   resolveAssetUrl,
} from '../../../services/star';
import { DOCUMENT_ACCEPT } from '../../../utils/validationRules';

interface VerificationAuditTableProps {
   items: VerificationAuditItem[];
   responses: Record<string, SelfAuditResponseItem>;
   readOnly?: boolean;
   onAnswer?: (itemId: string, answer: 'YES' | 'NO' | 'N/A') => void;
   onUploadFile?: (itemId: string, itemNumber: string, file: File) => void;
   onRemoveFile?: (itemId: string, fileIndex: number) => void;
   onRemarkChange?: (itemId: string, remark: string) => void;
   onViewRtp?: (rtp: any, itemNumber: string, itemText: string) => void;
   uploadingItemId?: string | null;
}

export const VerificationAuditTable: React.FC<VerificationAuditTableProps> = ({
   items,
   responses,
   readOnly = false,
   onAnswer,
   onUploadFile,
   onRemoveFile,
   onRemarkChange,
   onViewRtp,
   uploadingItemId,
}) => {
   const { t } = useTranslation();
   const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

   // Precompute rowSpan for sub_element_title column
   const subElementSpans = useMemo(() => {
      const spans: Record<number, number> = {};
      let i = 0;
      while (i < items.length) {
         const item = items[i];
         const title = (item.sub_element_title || '').trim().toLowerCase();
         let j = i + 1;
         while (
            j < items.length &&
            (items[j].sub_element_title || '').trim().toLowerCase() === title
         ) {
            j++;
         }
         const count = j - i;
         spans[i] = count;
         for (let k = i + 1; k < j; k++) {
            spans[k] = 0;
         }
         i = j;
      }
      return spans;
   }, [items]);

   return (
      <div className="w-full rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden">
         <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
               {/* Clean Single-Tier Table Header */}
               <thead className="bg-field">
                  <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                     <th className="bg-field py-3.5 pl-3 pr-2 w-12 text-center border-r border-light-gray/40">
                        {t('star.table.no', 'No.')}
                     </th>
                     <th className="bg-field py-3.5 px-2.5 w-[98px] min-w-[90px] max-w-[108px] border-r border-light-gray/40">
                        {t('star.table.sub_element', 'Sub-Element')}
                     </th>
                     <th className="bg-field py-3.5 pl-2 pr-3 min-w-[175px] max-w-[245px] border-r border-light-gray/50">
                        {t('star.table.checklist_item', 'Checklist Item')}
                     </th>
                     <th className="bg-field py-3.5 px-4 min-w-[230px] max-w-[300px] border-r border-light-gray/50">
                        {t('star.common.lab_self_audit', 'Lab Self-Audit')}
                     </th>
                     <th className="bg-field py-3.5 px-4 min-w-[320px] max-w-[440px]">
                        {t('star.table.auditor_assessment_findings', 'Auditor Assessment & Findings')}
                     </th>
                  </tr>
               </thead>

               {/* Table Body */}
               <tbody className="divide-y divide-light-gray/70 text-xs">
                  {items.map((item, index) => {
                     const selfResp = item.self_response;
                     const labAnswer = (typeof selfResp === 'object' && selfResp !== null ? selfResp.audit_response : selfResp) || null;
                     const rawLabEvidence = selfResp?.audit_evidence_url || (selfResp as any)?.evidence_url;
                     const labEvidenceList: Array<{ file_url: string; original_name: string }> = Array.isArray(
                        rawLabEvidence
                     )
                        ? rawLabEvidence
                        : rawLabEvidence &&
                           typeof rawLabEvidence === 'object' &&
                           (rawLabEvidence as any).file_url
                           ? [rawLabEvidence as any]
                           : [];

                     const auditorResp = responses[item.checklist_item_id] || item.verification_response;
                     const auditorAnswer = (typeof auditorResp === 'object' && auditorResp !== null ? auditorResp.audit_response : auditorResp) || null;
                     const isYes = auditorAnswer === 'YES';
                     const isNo = auditorAnswer === 'NO';
                     const isNa = auditorAnswer === 'N/A';

                     const rawAuditorEvidence = auditorResp?.audit_evidence_url || (auditorResp as any)?.evidence_url || (item as any)?.evidence_url;
                     const auditorEvidenceList: Array<{ file_url: string; original_name: string }> = Array.isArray(
                        rawAuditorEvidence
                     )
                        ? rawAuditorEvidence
                        : rawAuditorEvidence &&
                           typeof rawAuditorEvidence === 'object' &&
                           (rawAuditorEvidence as any).file_url
                           ? [rawAuditorEvidence as any]
                           : [];

                     let revisionBgClass = 'hover:bg-slate-50/60';
                     let revisionBarColor: string | null = null;
                     let revisionTooltip: string | undefined = undefined;

                     if (labAnswer && auditorAnswer && labAnswer !== auditorAnswer) {
                        if (auditorAnswer === 'NO') {
                           // 🔴 Red: Yes→No & N/A→No
                           revisionBgClass = 'bg-red-50/25 hover:bg-red-50/40';
                           revisionBarColor = 'bg-red';
                           revisionTooltip = t('star.verification.tooltip_revised_to_no', 'Lab claimed {{labAns}}, but auditor found an issue (NO)', { labAns: labAnswer });
                        } else if (labAnswer === 'NO' && auditorAnswer === 'YES') {
                           // 🟢 Teal: No→Yes
                           revisionBgClass = 'bg-teal/5 hover:bg-teal/10';
                           revisionBarColor = 'bg-teal';
                           revisionTooltip = t('star.verification.tooltip_revised_to_yes', 'Lab reported NO, auditor verified compliance (YES)');
                        } else {
                           // 🟣 Indigo: N/A cases (N/A→Yes, Yes→N/A, No→N/A)
                           revisionBgClass = 'bg-indigo-50/40 hover:bg-indigo-50/60';
                           revisionBarColor = 'bg-indigo';
                           revisionTooltip = t('star.verification.tooltip_revised_na', 'Applicability changed ({{labAns}} → {{auditorAns}})', { labAns: labAnswer, auditorAns: auditorAnswer });
                        }
                     }

                     const subElementSpanCount = subElementSpans[index] ?? 1;

                     return (
                        <tr
                           key={item.checklist_item_id}
                           title={revisionTooltip}
                           className={`transition-colors duration-150 ${revisionBgClass}`}
                        >
                           {/* 1. Item Number */}
                           <td className="relative py-3.5 pl-3 pr-2 align-top text-center font-bold text-primary tabular-nums w-12 border-r border-light-gray/30">
                              {revisionBarColor && (
                                 <span
                                    className={`absolute left-0 top-0 bottom-0 w-1 ${revisionBarColor}`}
                                    aria-hidden="true"
                                 />
                              )}
                              <span className="text-xs">{item.item_number}</span>
                           </td>

                           {/* 2. Sub-Element (Subtly minimized width) */}
                           {subElementSpanCount > 0 && (
                              <td
                                 rowSpan={subElementSpanCount}
                                 className="py-3.5 px-2.5 align-top font-bold text-[11.5px] text-primary border-r border-light-gray/40 w-[98px] min-w-[90px] max-w-[108px] bg-white"
                              >
                                 <div className="sticky top-2 leading-snug break-words">
                                    {item.sub_element_title || '—'}
                                 </div>
                              </td>
                           )}

                           {/* 3. Checklist Item Text (Subtly minimized width) */}
                           <td className="py-3.5 pl-2 pr-3 align-top border-r border-light-gray/50 min-w-[175px] max-w-[245px]">
                              <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                 {item.checklist_item}
                              </p>
                           </td>

                           {/* 4. Lab Self-Audit */}
                           <td className="py-3.5 px-4 align-top border-r border-light-gray/50 min-w-[230px] max-w-[300px]">
                              <div className="space-y-2.5">
                                 {/* Lab Answer Badge (Same style as RFaC Monitoring Self-Audit tab) */}
                                 <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-medium text-secondary">
                                       {t('star.common.answer', 'Answer')}:
                                    </span>
                                    {labAnswer === 'YES' && (
                                       <div className="inline-flex items-center gap-1.5 flex-wrap">
                                          <span className="inline-flex items-center justify-center font-bold text-green bg-light-green px-2.5 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                             <span>{t('star.common.yes', 'Yes')}</span>
                                          </span>
                                          {selfResp?.rtp && (
                                             <button
                                                type="button"
                                                onClick={() => onViewRtp?.(selfResp.rtp, item.item_number, item.checklist_item)}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold text-teal bg-teal/10 border border-teal/30 hover:bg-teal/20 transition cursor-pointer shadow-2xs active:scale-95"
                                                title={t('star.verification.view_rtp_tooltip', 'Click to view Lab Corrective Action Plan (RTP)')}
                                             >
                                                <Eye size={11} className="shrink-0" />
                                                <span>{t('star.common.view_rtp', 'View RTP')}</span>
                                             </button>
                                          )}
                                       </div>
                                    )}
                                    {labAnswer === 'NO' && (
                                       <div className="inline-flex items-center gap-1.5 flex-wrap">
                                          <span className="inline-flex items-center justify-center font-bold text-red bg-light-red px-2.5 py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
                                             <span>{t('star.common.no', 'No')}</span>
                                          </span>
                                          {selfResp?.rtp && (
                                             <button
                                                type="button"
                                                onClick={() => onViewRtp?.(selfResp.rtp, item.item_number, item.checklist_item)}
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold text-orange bg-light-orange border border-orange/30 hover:bg-orange/20 transition cursor-pointer shadow-2xs active:scale-95"
                                                title={t('star.verification.view_rtp_tooltip', 'Click to view Lab Corrective Action Plan (RTP)')}
                                             >
                                                <Eye size={11} className="shrink-0" />
                                                <span>{t('star.common.view_rtp', 'View RTP')}</span>
                                             </button>
                                          )}
                                       </div>
                                    )}
                                    {labAnswer === 'N/A' && (
                                       <span className="inline-flex items-center justify-center font-bold text-secondary bg-slate-100 px-2.5 py-1.5 leading-none rounded-full text-xs border border-slate-200 whitespace-nowrap">
                                          <span>{t('common.not_applicable', 'N/A')}</span>
                                       </span>
                                    )}
                                    {!labAnswer && (
                                       <span className="text-secondary/40 font-medium">—</span>
                                    )}
                                 </div>

                                 {/* Lab Uploaded Evidence */}
                                 {labEvidenceList.length > 0 && (
                                    <div className="space-y-1">
                                       <span className="text-[10.5px] font-semibold text-secondary block">
                                          {t('star.verification.lab_evidence', 'Attached Evidence')}:
                                       </span>
                                       <div className="flex flex-wrap gap-1.5">
                                          {labEvidenceList.map((file, fIdx) => (
                                             <a
                                                key={fIdx}
                                                href={resolveAssetUrl(file.file_url)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-light-gray bg-white text-[11px] font-medium text-primary hover:text-selected hover:border-primary/40 hover:shadow-xs transition shadow-2xs max-w-[200px]"
                                                title={file.original_name}
                                             >
                                                <Paperclip size={11} className="text-secondary group-hover:text-primary shrink-0 transition" />
                                                <span className="truncate group-hover:underline">{file.original_name || `Evidence ${fIdx + 1}`}</span>
                                                <ExternalLink size={11} className="text-secondary/70 group-hover:text-primary shrink-0 transition" />
                                             </a>
                                          ))}
                                       </div>
                                    </div>
                                 )}

                                 {/* Lab Remarks Callout */}
                                 {selfResp?.remark && (
                                    <div className="text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs">
                                       <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                          <MessageSquare size={11} className="text-slate-600" />
                                          <span>{t('common.remark', 'Remark')}:</span>
                                       </div>
                                       <p className="text-secondary pl-3">{selfResp.remark}</p>
                                    </div>
                                 )}
                              </div>
                           </td>

                           {/* 5. Auditor Assessment & Findings */}
                           <td className="py-3.5 px-4 align-top min-w-[230px] max-w-[320px]">
                              {readOnly ? (
                                 <div className="space-y-2.5">
                                    {/* Verified Answer Badge */}
                                    <div className="flex items-center gap-2">
                                       <span className="text-[11px] font-medium text-secondary">
                                          {t('star.common.answer', 'Answer')}:
                                       </span>
                                       {auditorAnswer === 'YES' && (
                                          <span className="inline-flex items-center justify-center font-bold text-green bg-light-green px-2.5 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                             <span>{t('star.common.yes', 'Yes')}</span>
                                          </span>
                                       )}
                                       {auditorAnswer === 'NO' && (
                                          <span className="inline-flex items-center justify-center font-bold text-red bg-light-red px-2.5 py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
                                             <span>{t('star.common.no', 'No')}</span>
                                          </span>
                                       )}
                                       {auditorAnswer === 'N/A' && (
                                          <span className="inline-flex items-center justify-center font-bold text-secondary bg-slate-100 px-2.5 py-1.5 leading-none rounded-full text-xs border border-slate-200 whitespace-nowrap">
                                             <span>{t('common.not_applicable', 'N/A')}</span>
                                          </span>
                                       )}
                                       {!auditorAnswer && (
                                          <span className="text-secondary/40 font-medium">—</span>
                                       )}
                                    </div>

                                    {/* Auditor Uploaded Evidence */}
                                    {auditorEvidenceList.length > 0 && (
                                       <div className="space-y-1">
                                          <span className="text-[10.5px] font-semibold text-secondary block">
                                             {t('star.verification.lab_evidence', 'Attached Evidence')}:
                                          </span>
                                          <div className="flex flex-wrap gap-1.5">
                                             {auditorEvidenceList.map((file, fIdx) => (
                                                <a
                                                   key={fIdx}
                                                   href={resolveAssetUrl(file.file_url)}
                                                   target="_blank"
                                                   rel="noopener noreferrer"
                                                   className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-light-gray bg-white text-[11px] font-medium text-primary hover:text-selected hover:border-primary/40 hover:shadow-xs transition shadow-2xs max-w-[200px]"
                                                   title={file.original_name}
                                                >
                                                   <Paperclip size={11} className="text-secondary group-hover:text-primary shrink-0 transition" />
                                                   <span className="truncate group-hover:underline">{file.original_name || `Evidence ${fIdx + 1}`}</span>
                                                   <ExternalLink size={11} className="text-secondary/70 group-hover:text-primary shrink-0 transition" />
                                                </a>
                                             ))}
                                          </div>
                                       </div>
                                    )}

                                    {/* Auditor Remarks Callout */}
                                    {(auditorResp?.remark || (item as any)?.remark) && (
                                       <div className="text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs">
                                          <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                             <MessageSquare size={11} className="text-slate-600" />
                                             <span>{t('common.remark', 'Remark')}:</span>
                                          </div>
                                          <p className="text-secondary pl-3">{auditorResp?.remark || (item as any)?.remark}</p>
                                       </div>
                                    )}
                                 </div>
                              ) : (
                                 <div className="h-full flex flex-col space-y-2.5">
                                    {/* 1. Answer Selector Control (bg-field matching Lab view) */}
                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                       <div className="inline-flex items-center rounded-lg border border-light-gray bg-field p-0.5 shadow-2xs gap-0.5">
                                          {/* YES */}
                                          <button
                                             type="button"
                                             onClick={() => onAnswer?.(item.checklist_item_id, 'YES')}
                                             className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${isYes
                                                ? 'bg-green text-white shadow-xs'
                                                : 'text-secondary hover:text-green hover:bg-light-green/50'
                                                }`}
                                             title={t('star.common.answer_yes_tooltip')}
                                          >
                                             <CheckCircle2 size={13} />
                                             <span>{t('star.common.yes', 'Yes')}</span>
                                          </button>

                                          {/* NO */}
                                          <button
                                             type="button"
                                             onClick={() => onAnswer?.(item.checklist_item_id, 'NO')}
                                             className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${isNo
                                                ? 'bg-red text-white shadow-xs'
                                                : 'text-secondary hover:text-red hover:bg-light-red/50'
                                                }`}
                                             title={t('star.verification.answer_no_tooltip')}
                                          >
                                             <XCircle size={13} />
                                             <span>{t('star.common.no', 'No')}</span>
                                          </button>

                                          {/* N/A */}
                                          <button
                                             type="button"
                                             onClick={() => onAnswer?.(item.checklist_item_id, 'N/A')}
                                             className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${isNa
                                                ? 'bg-secondary text-white shadow-xs'
                                                : 'text-secondary hover:text-primary hover:bg-slate-200/60'
                                                }`}
                                             title={t('star.verification.answer_na_tooltip')}
                                          >
                                             <MinusCircle size={13} />
                                             <span>{t('common.not_applicable', 'N/A')}</span>
                                          </button>
                                       </div>
                                    </div>

                                    {/* 2. Upload Evidence (White bg) */}
                                    <div className="space-y-1.5 w-full max-w-full min-w-0 shrink-0">
                                       <input
                                          type="file"
                                          ref={(el) => {
                                             fileInputRefs.current[item.checklist_item_id] = el;
                                          }}
                                          onChange={(e) => {
                                             const file = e.target.files?.[0];
                                             if (file) {
                                                onUploadFile?.(item.checklist_item_id, item.item_number, file);
                                                e.target.value = '';
                                             }
                                          }}
                                          accept={DOCUMENT_ACCEPT}
                                          className="hidden"
                                       />

                                       <button
                                          type="button"
                                          disabled={uploadingItemId === item.checklist_item_id}
                                          onClick={() => fileInputRefs.current[item.checklist_item_id]?.click()}
                                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-light-gray hover:border-primary bg-slate-50/50 hover:bg-slate-100/50 px-2.5 py-1.5 text-xs font-semibold text-secondary hover:text-primary transition cursor-pointer shadow-2xs disabled:opacity-50"
                                          title={t('star.common.upload_evidence', 'Upload Evidence')}
                                       >
                                          {uploadingItemId === item.checklist_item_id ? (
                                             <Loader2 size={12} className="animate-spin text-primary shrink-0" />
                                          ) : (
                                             <Upload size={12} className="shrink-0" />
                                          )}
                                          <span className="truncate">{t('star.common.upload_evidence', 'Upload Evidence')}</span>
                                          {auditorEvidenceList.length > 0 && (
                                             <span className="rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-bold text-primary shrink-0">
                                                {auditorEvidenceList.length}
                                             </span>
                                          )}
                                       </button>

                                       {/* Uploaded File List Cards (White bg) */}
                                       {auditorEvidenceList.length > 0 && (
                                          <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                             {auditorEvidenceList.map((file, fIdx) => (
                                                <div
                                                   key={fIdx}
                                                   className="group flex items-center justify-between gap-1 rounded-lg border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-2 py-1 text-xs text-primary transition shadow-2xs w-full min-w-0"
                                                >
                                                   <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                                                      <Paperclip size={12} className="shrink-0 text-primary" />
                                                      <a
                                                         href={resolveAssetUrl(file.file_url)}
                                                         target="_blank"
                                                         rel="noreferrer"
                                                         className="font-medium truncate hover:underline hover:text-selected text-[11.5px] block min-w-0 flex-1"
                                                         title={file.original_name}
                                                      >
                                                         {file.original_name}
                                                      </a>
                                                   </div>
                                                   <div className="flex items-center gap-0.5 shrink-0">
                                                      <button
                                                         type="button"
                                                         onClick={() => onRemoveFile?.(item.checklist_item_id, fIdx)}
                                                         className="text-secondary/50 hover:text-red transition shrink-0 p-0.5 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                                                         title={t('common.remove', 'Remove File')}
                                                      >
                                                         <X size={12} />
                                                      </button>
                                                   </div>
                                                </div>
                                             ))}
                                          </div>
                                       )}
                                    </div>

                                    {/* 3. Remarks (Grows dynamically with row height, min 60px with scrollbar) */}
                                    <div className="relative w-full flex-1 min-h-[60px] flex flex-col justify-start group">
                                       <MessageSquare
                                          size={12}
                                          className={`absolute left-2.5 top-2.5 pointer-events-none shrink-0 transition ${auditorResp?.remark?.trim()
                                             ? 'text-primary'
                                             : 'text-slate-400 group-focus-within:text-primary'
                                             }`}
                                       />
                                       <textarea
                                          value={auditorResp?.remark || ''}
                                          onChange={(e) => onRemarkChange?.(item.checklist_item_id, e.target.value)}
                                          placeholder={t('star.common.remark_placeholder', 'Add any additional note/remark...')}
                                          aria-label={`Auditor remark for checklist item ${item.item_number}`}
                                          className={`w-full h-full min-h-[60px] flex-1 overflow-y-auto rounded-r-lg border border-slate-200/80 border-l-2 border-l-slate-400 pl-7.5 pr-2.5 py-1.5 text-xs text-primary placeholder:text-secondary/50 outline-none transition shadow-2xs resize-none leading-normal break-words whitespace-pre-wrap ${auditorResp?.remark?.trim()
                                             ? 'border-slate-300 border-l-primary bg-white'
                                             : 'bg-slate-50/70'
                                             } focus:bg-white focus:border-slate-300 focus:border-l-primary focus:ring-2 focus:ring-primary/10 focus:shadow-xs`}
                                       />
                                    </div>
                                 </div>
                              )}
                           </td>
                        </tr>
                     );
                  })}
               </tbody>
            </table>
         </div>
      </div>
   );
};

export default VerificationAuditTable;
