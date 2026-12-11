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
} from 'lucide-react';
import {
   type StarChecklistItemInfo,
   type SelfAuditResponseItem,
   resolveAssetUrl,
} from '../../../services/star';
import { DOCUMENT_ACCEPT } from '../../../utils/validationRules';

interface SelfAuditTableProps {
   items: StarChecklistItemInfo[];
   responses: Record<string, SelfAuditResponseItem>;
   isLocked?: boolean;
   onAnswer: (itemId: string, answer: 'YES' | 'NO' | 'N/A') => void;
   onUploadFile: (itemId: string, itemNumber: string, file: File) => void;
   onRemoveFile: (itemId: string, fileIndex: number) => void;
   onRemarkChange: (itemId: string, remark: string) => void;
   uploadingItemId?: string | null;
}

export const SelfAuditTable: React.FC<SelfAuditTableProps> = ({
   items,
   responses,
   isLocked = false,
   onAnswer,
   onUploadFile,
   onRemoveFile,
   onRemarkChange,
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
            spans[k] = 0; // Omit cell in subsequent rows
         }
         i = j;
      }
      return spans;
   }, [items]);

   // Precompute rowSpan for expected_evidence column
   const rowSpans = useMemo(() => {
      const spans: Record<number, number> = {};
      let i = 0;
      while (i < items.length) {
         const item = items[i];
         const groupId = (item.evidence_group_id || '').trim().toLowerCase();
         if (groupId) {
            let j = i + 1;
            while (
               j < items.length &&
               (items[j].evidence_group_id || '').trim().toLowerCase() === groupId
            ) {
               j++;
            }
            const count = j - i;
            spans[i] = count;
            for (let k = i + 1; k < j; k++) {
               spans[k] = 0; // Omit cell in subsequent rows
            }
            i = j;
         } else {
            spans[i] = 1;
            i++;
         }
      }
      return spans;
   }, [items]);

   return (
      <div className="w-full rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden">
         <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1040px]">
               {/* Table Header */}
               <thead>
                  <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                     <th className="py-3.5 pl-3 pr-2 w-10 text-center">{t('star.table.no', 'No.')}</th>
                     <th className="py-3.5 px-2.5 w-[110px] min-w-[100px] max-w-[120px] border-x border-light-gray/50">{t('star.table.sub_element', 'Sub-Element')}</th>
                     <th className="py-3.5 pl-2 pr-4 min-w-[185px] max-w-[260px]">{t('star.table.checklist_item', 'Checklist Item')}</th>
                     <th className="py-3.5 px-4 min-w-[160px] max-w-[240px] border-x border-light-gray/50">{t('star.table.expected_evidence', 'Expected Evidence')}</th>
                     <th className="py-3.5 px-3 w-[160px] text-center border-l border-light-gray/50">{t('star.common.answer', 'Answer')}</th>
                     {isLocked ? (
                        <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">{t('star.table.evidence_remark', 'Evidence & Remark')}</th>
                     ) : (
                        <>
                           <th className="py-3.5 px-3 w-[200px] min-w-[180px] max-w-[200px] border-l border-light-gray/50">{t('star.common.evidence', 'Upload Evidence')}</th>
                           <th className="py-3.5 px-4 w-[245px] min-w-[220px] border-l border-light-gray/50">{t('common.remark', 'Remark')}</th>
                        </>
                     )}
                  </tr>
               </thead>

               {/* Table Body */}
               <tbody className="divide-y divide-light-gray/70 text-xs">
                  {items.map((item, index) => {
                     const resp = responses[item.checklist_item_id];
                     const currentAnswer = resp?.audit_response || null;
                     const isYes = currentAnswer === 'YES';
                     const isNo = currentAnswer === 'NO';
                     const isNa = currentAnswer === 'N/A';

                     const expectedEvidenceList: string[] = Array.isArray(item.expected_evidence)
                        ? item.expected_evidence
                        : [];

                     const evidenceFiles: Array<{ file_url: string; original_name: string }> = Array.isArray(
                        resp?.audit_evidence_url
                     )
                        ? resp.audit_evidence_url
                        : resp?.audit_evidence_url && typeof resp.audit_evidence_url === 'object' && (resp.audit_evidence_url as any).file_url
                           ? [resp.audit_evidence_url as any]
                           : [];

                     const subElementSpanCount = subElementSpans[index] ?? 1;
                     const spanCount = rowSpans[index] ?? 1;

                     return (
                        <tr key={item.checklist_item_id} className="transition-colors duration-150 hover:bg-slate-50/50">
                           {/* 1. Item Number */}
                           <td className="py-3.5 pl-3 pr-2 align-top text-center font-bold text-primary tabular-nums w-10">
                              {item.item_number}
                           </td>

                           {/* 2. Sub-Element (Grouped with rowSpan when shared across consecutive items) */}
                           {subElementSpanCount > 0 && (
                              <td
                                 rowSpan={subElementSpanCount}
                                 className="py-3.5 px-2.5 align-top font-bold text-[11.5px] text-primary border-x border-light-gray/50 w-[110px] min-w-[100px] max-w-[120px]"
                              >
                                 <div className="sticky top-2 leading-snug break-words">
                                    {item.sub_element_title || '—'}
                                 </div>
                              </td>
                           )}

                           {/* 3. Checklist Item Text */}
                           <td className="py-3.5 pl-2 pr-4 align-top">
                              <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                 {item.checklist_item}
                              </p>
                           </td>

                           {/* 4. Expected Evidence (Grouped with rowSpan when shared) */}
                           {spanCount > 0 && (
                              <td
                                 rowSpan={spanCount}
                                 className="py-3.5 px-4 align-top border-x border-light-gray/50 bg-blue/10"
                              >
                                 <div className="space-y-1.5">
                                    {expectedEvidenceList.length > 0 ? (
                                       <ul className="list-disc pl-3.5 space-y-1 text-[11px] text-secondary leading-normal">
                                          {expectedEvidenceList.map((evidence, eIdx) => (
                                             <li key={eIdx} className="break-words">
                                                {evidence}
                                             </li>
                                          ))}
                                       </ul>
                                    ) : (
                                       <span className="text-xs text-secondary/50 font-medium italic">
                                          {t('star.common.no_specific_evidence', 'General compliance documentation')}
                                       </span>
                                    )}
                                 </div>
                              </td>
                           )}

                              {/* 5. Answer Control (Independent Yes / No / N/A Buttons) */}
                              <td className="py-3.5 px-3 align-top text-center border-l border-light-gray/50">
                                 <div className="flex flex-col items-center gap-1">
                                    <div className="inline-flex items-center rounded-lg border border-light-gray bg-field p-0.5 shadow-2xs gap-0.5">
                                       {/* YES */}
                                       <button
                                          type="button"
                                          disabled={isLocked}
                                          onClick={() => onAnswer(item.checklist_item_id, 'YES')}
                                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${isYes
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
                                          disabled={isLocked}
                                          onClick={() => onAnswer(item.checklist_item_id, 'NO')}
                                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${isNo
                                             ? 'bg-red text-white shadow-xs'
                                             : 'text-secondary hover:text-red hover:bg-light-red/50'
                                             }`}
                                          title={t('star.self_audit.answer_no_tooltip')}
                                       >
                                          <XCircle size={13} />
                                          <span>{t('star.common.no', 'No')}</span>
                                       </button>

                                       {/* N/A */}
                                       <button
                                          type="button"
                                          disabled={isLocked}
                                          onClick={() => onAnswer(item.checklist_item_id, 'N/A')}
                                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${isNa
                                             ? 'bg-secondary text-white shadow-xs'
                                             : 'text-secondary hover:text-primary hover:bg-slate-200/60'
                                             }`}
                                          title={t('star.self_audit.answer_na_tooltip')}
                                       >
                                          <MinusCircle size={13} />
                                          <span>{t('common.not_applicable', 'N/A')}</span>
                                       </button>
                                    </div>
                                 </div>
                              </td>
                              {/* 6. Evidence & Remark (Combined if isLocked, separate if drafting) */}
                              {isLocked ? (
                                 <td className="py-3.5 px-3.5 align-top w-[260px] min-w-[240px] border-l border-light-gray/50">
                                    <div className="space-y-2 w-full max-w-full min-w-0">
                                       {/* Uploaded File List */}
                                       {evidenceFiles.length > 0 && (
                                          <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                             {evidenceFiles.map((file, fIdx) => (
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
                                                      <a
                                                         href={resolveAssetUrl(file.file_url)}
                                                         target="_blank"
                                                         rel="noreferrer"
                                                         className="text-secondary/50 hover:text-primary transition p-0.5 rounded hover:bg-light-gray/60 cursor-pointer"
                                                         title={t('common.open_file_new_tab')}
                                                      >
                                                         <ExternalLink size={12} />
                                                      </a>
                                                   </div>
                                                </div>
                                             ))}
                                          </div>
                                       )}

                                       {/* Remark Card */}
                                       {resp?.remark?.trim() && (
                                          <div className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${evidenceFiles.length > 0 ? 'mt-1.5' : ''}`}>
                                             <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                <MessageSquare size={11} className="text-slate-600 shrink-0" />
                                                <span>{t('common.remark', 'Remark')}:</span>
                                             </div>
                                             <p className="text-secondary pl-3">{resp.remark.trim()}</p>
                                          </div>
                                       )}

                                       {/* Fallback if both empty */}
                                       {evidenceFiles.length === 0 && !resp?.remark?.trim() && (
                                          <div className="text-center">
                                             <span className="text-xs text-secondary/40 font-medium">—</span>
                                          </div>
                                       )}
                                    </div>
                                 </td>
                              ) : (
                                 <>
                                    {/* 6. Upload Evidence (Dedicated Column) */}
                                    <td className="py-3.5 px-3 align-top w-[200px] min-w-[180px] max-w-[200px] border-l border-light-gray/50">
                                       <div className="space-y-2 w-full max-w-full min-w-0">
                                          {/* Hidden File Input */}
                                          <input
                                             type="file"
                                             accept={DOCUMENT_ACCEPT}
                                             ref={(el) => {
                                                fileInputRefs.current[item.item_number] = el;
                                             }}
                                             onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                   onUploadFile(item.checklist_item_id, item.item_number, file);
                                                   e.target.value = '';
                                                }
                                             }}
                                             className="hidden"
                                          />

                                          {/* Upload Button */}
                                          <button
                                             type="button"
                                             disabled={uploadingItemId === item.checklist_item_id}
                                             onClick={() => fileInputRefs.current[item.item_number]?.click()}
                                             className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-light-gray hover:border-primary bg-slate-50/50 hover:bg-slate-100/50 px-2.5 py-1.5 text-xs font-semibold text-secondary hover:text-primary transition cursor-pointer shadow-2xs disabled:opacity-50"
                                             title={t('star.common.upload_evidence', 'Upload Evidence')}
                                          >
                                             {uploadingItemId === item.checklist_item_id ? (
                                                <Loader2 size={12} className="animate-spin text-primary shrink-0" />
                                             ) : (
                                                <Upload size={12} className="shrink-0" />
                                             )}
                                             <span className="truncate">{t('star.common.upload_evidence', 'Upload Evidence')}</span>
                                             {evidenceFiles.length > 0 && (
                                                <span className="rounded-full bg-primary/10 px-1.5 py-0.2 text-[10px] font-bold text-primary shrink-0">
                                                   {evidenceFiles.length}
                                                </span>
                                             )}
                                          </button>

                                          {/* Uploaded File List */}
                                          {evidenceFiles.length > 0 && (
                                             <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                                {evidenceFiles.map((file, fIdx) => (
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
                                                            onClick={() => onRemoveFile(item.checklist_item_id, fIdx)}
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
                                    </td>

                                    {/* 7. Remarks (Dedicated Column) */}
                                    <td className="h-px py-3.5 px-4 align-top w-[245px] min-w-[220px] border-l border-light-gray/50">
                                       <div className="relative w-full h-full min-h-[34px] flex flex-col justify-start group">
                                          <MessageSquare
                                             size={12}
                                             className={`absolute left-2.5 top-2.5 pointer-events-none shrink-0 transition ${
                                                resp?.remark?.trim()
                                                   ? 'text-primary'
                                                   : 'text-slate-400 group-focus-within:text-primary'
                                             }`}
                                          />
                                          <textarea
                                             rows={1}
                                             value={resp?.remark || ''}
                                             onChange={(e) => onRemarkChange(item.checklist_item_id, e.target.value)}
                                             placeholder={t('star.common.remark_placeholder', 'Add any additional note/remark...')}
                                             aria-label={`Remark for checklist item ${item.item_number}`}
                                             className={`w-full h-full min-h-[34px] overflow-y-auto rounded-r-lg border border-slate-200/80 border-l-2 border-l-slate-400 pl-7.5 pr-2.5 py-1.5 text-xs text-primary placeholder:text-secondary/50 outline-none transition shadow-2xs resize-none leading-normal break-words whitespace-pre-wrap ${resp?.remark?.trim()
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
   );
};
