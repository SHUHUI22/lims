import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, Calculator, ChevronDown, ChevronUp, Star, Info } from 'lucide-react';
import { type StarElementScoreInfo } from '../../../services/star';

interface SelfAuditScoreModalProps {
   isOpen: boolean;
   onClose: () => void;
   elementScores: StarElementScoreInfo[];
   totalContribution: number;
   starRating: number;
   starTier: string;
   title?: string;
   ratingLabel?: string;
   ratingHint?: string;
}

export const SelfAuditScoreModal: React.FC<SelfAuditScoreModalProps> = ({
   isOpen,
   onClose,
   elementScores,
   totalContribution,
   title,
   ratingLabel,
   ratingHint,
}) => {
   const { t } = useTranslation();
   const [showFormula, setShowFormula] = useState(false);

   if (!isOpen) return null;

   const safeScores = (elementScores || []).map((score: any) => {
      const weightage = Number(score.weightage !== undefined ? score.weightage : score.element?.weightage || 0);
      const numOfNa = Number(score.num_of_na || 0);
      const totalListAfterDeductNa = Number(score.total_list_after_deduct_na || 0);
      const totalOriginalList = Number(
         score.total_original_list !== undefined
            ? score.total_original_list
            : score.element?.total_original_list !== undefined
            ? score.element.total_original_list
            : totalListAfterDeductNa + numOfNa
      );
      const numYesOnly = Number(score.num_yes_only || 0);
      const percentageYes = Number(score.percentage_yes || 0);
      const rating = Number(score.rating || 0);
      const contributionRating = Number(score.contribution_rating || 0);
      const elementCode = score.element_code || score.element?.element_code || '';
      const elementName = score.element_name || score.element?.element_name || '';
      const elementId = score.element_id || score.element?.element_id || elementCode;

      return {
         element_id: elementId,
         element_code: elementCode,
         element_name: elementName,
         weightage,
         total_original_list: totalOriginalList,
         num_of_na: numOfNa,
         total_list_after_deduct_na: totalListAfterDeductNa,
         num_yes_only: numYesOnly,
         percentage_yes: percentageYes,
         rating,
         contribution_rating: contributionRating,
      };
   });

   const totalWeightage = safeScores.reduce((acc, s) => acc + s.weightage, 0);

   return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in">
         <div className="w-full max-w-7xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-light-gray">
            {/* Modal Header Banner */}
            <div className="p-5 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
               <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs">
                     <Calculator size={15} />
                  </div>
                  <div>
                     <h2 className="text-xl font-bold text-primary">
                        {title || t('star.self_audit.score_modal_title', 'Live Star Rating Calculator')}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Modal Content Scrollable Table */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
               {/* Star Rating Executive Banner - Single Row Layout with Hint */}
               <div className="rounded-2xl border border-primary/20 bg-gradient-to-r from-primary via-primary/95 to-selected p-4 sm:p-5 text-white shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                     <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-yellow shrink-0">
                           <Award size={18} className="text-yellow" />
                        </div>
                        <div className="flex items-center gap-2">
                           <span className="text-xs font-bold uppercase tracking-wider text-white/85">
                              {ratingLabel || t('star.self_audit.current_rating', 'Estimated Final Star Rating')}:
                           </span>
                           <span className="text-2xl font-black text-yellow tracking-tight tabular-nums">
                              {Number(totalContribution || 0).toFixed(2)}
                           </span>
                        </div>
                     </div>

                     <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md rounded-xl px-3 py-1.5 border border-white/20">
                        {[1, 2, 3, 4, 5, 6].map((starNum) => {
                           const fillPercent = Math.min(
                              Math.max((Number(totalContribution || 0) - (starNum - 1)) * 100, 0),
                              100
                           );

                           return (
                              <div
                                 key={starNum}
                                 className="relative flex items-center justify-center h-4 w-4 shrink-0"
                                 title={`${Number(totalContribution || 0).toFixed(2)} / 6 Stars`}
                              >
                                 {/* Background Empty / Outline Star */}
                                 <Star size={16} className="text-white/30 shrink-0" />

                                 {/* Foreground Filled Partial Star */}
                                 {fillPercent > 0 && (
                                    <div
                                       className="absolute top-0 left-0 h-full overflow-hidden transition-all duration-300 pointer-events-none flex items-center"
                                       style={{ width: `${fillPercent}%` }}
                                    >
                                       <Star size={16} className="text-yellow fill-yellow shrink-0 min-w-[16px]" />
                                    </div>
                                 )}
                              </div>
                           );
                        })}
                     </div>
                  </div>

                  {/* Hint Notice inside Blue Banner */}
                  <div className="pt-2.5 border-t border-white/15 flex items-start gap-2 text-[11.5px] text-white/85 leading-snug">
                     <Info size={14} className="text-yellow shrink-0 mt-0.5" />
                     <p>
                        <strong className="font-bold text-white">
                           {ratingLabel || t('star.self_audit.estimated_rating_title', 'Estimated Star Rating')}:
                        </strong>{' '}
                        {ratingHint ||
                           t(
                              'star.self_audit.estimated_rating_hint',
                              'Based on the current self-audit responses and subject to audit verification and committee approval.'
                           )}
                     </p>
                  </div>
               </div>

               {/* Formula Guide - Clean & Organized */}
               <div className={`rounded-2xl border border-light-gray bg-white shadow-2xs transition-all ${showFormula ? 'p-4 space-y-3' : 'px-4 py-2.5'}`}>
                  <div className={`flex items-center justify-between ${showFormula ? 'border-b border-light-gray/70 pb-2.5' : ''}`}>
                     <span className="font-extrabold text-xs text-primary uppercase tracking-wider">
                        {t('star.self_audit.formula_title', 'Formula')}
                     </span>
                     <button
                        type="button"
                        onClick={() => setShowFormula(!showFormula)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:text-selected transition cursor-pointer px-2 py-0.5 rounded-lg hover:bg-field border border-transparent hover:border-light-gray active:scale-95"
                     >
                        <span>
                           {showFormula
                              ? t('star.self_audit.formula_hide', 'Hide Formula')
                              : t('star.self_audit.formula_show', 'Show Formula')}
                        </span>
                        {showFormula ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                     </button>
                  </div>

                  {showFormula && (
                     <div className="space-y-2.5 text-xs">
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                           <div className="rounded-xl border border-light-gray/70 bg-field/60 p-3">
                              <div className="mb-1.5 flex items-center gap-2">
                                 <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">1</span>
                                 <span className="font-bold text-primary">
                                    {t('star.common.total_after_na', 'Total After N/A')}
                                 </span>
                              </div>
                              <div className="ml-7 font-mono text-[11px] text-secondary">
                                 <span className="text-primary">
                                    {t('star.common.total_original_list', 'Total Original List')}
                                 </span>{' '}
                                 -{' '}
                                 <span className="text-primary">
                                    {t('star.self_audit.formula_count_of_na', 'Count of N/A')}
                                 </span>
                              </div>
                           </div>
                           <div className="rounded-xl border border-light-gray/70 bg-field/60 p-3">
                              <div className="mb-1.5 flex items-center gap-2">
                                 <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">2</span>
                                 <span className="font-bold text-primary">
                                    {t('star.self_audit.formula_percentage_yes', 'Percentage Yes')}
                                 </span>
                              </div>
                              <div className="ml-7 font-mono text-[11px] text-secondary">
                                 (
                                 <span className="text-primary">
                                    {t('star.self_audit.formula_count_of_yes', 'Count of Yes')}
                                 </span>{' '}
                                 /{' '}
                                 <span className="text-primary">
                                    {t('star.common.total_after_na', 'Total After N/A')}
                                 </span>
                                 ) x 100
                              </div>
                           </div>
                        </div>

                        <div className="rounded-xl border border-light-gray/70 bg-field/60 p-3">
                           <div className="mb-2 flex items-center gap-2">
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">3</span>
                              <span className="font-bold text-primary">
                                 {t(
                                    'star.self_audit.formula_rating_based_on_percentage_yes',
                                    'Rating based on Percentage Yes'
                                 )}
                              </span>
                           </div>
                           <div className="ml-7 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6">
                              {[
                                 ['0-29%', '1'],
                                 ['30-59%', '2'],
                                 ['60-69%', '3'],
                                 ['70-79%', '4'],
                                 ['80-89%', '5'],
                                 ['90-100%', '6'],
                              ].map(([range, rating]) => (
                                 <div key={range} className="flex items-center justify-between gap-2 rounded-lg border border-light-gray bg-white px-2 py-1.5 font-mono text-[10px] text-secondary">
                                    <span>{range}</span>
                                    <strong className="text-primary">{rating}</strong>
                                 </div>
                              ))}
                           </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                           <div className="rounded-xl border border-light-gray/70 bg-field/60 p-3">
                              <div className="mb-1.5 flex items-center gap-2">
                                 <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">4</span>
                                 <span className="font-bold text-primary">
                                    {t('star.common.contribution_rating', 'Contribution Rating')}
                                 </span>
                              </div>
                              <div className="ml-7 font-mono text-[11px] text-secondary">
                                 <span className="text-primary">
                                    {t('star.common.rating', 'Rating')}
                                 </span>{' '}
                                 x{' '}
                                 <span className="text-primary">
                                    {t('star.self_audit.formula_section_weightage', 'Section weightage')}
                                 </span>
                              </div>
                           </div>
                           <div className="rounded-xl border border-light-gray/70 bg-field/60 p-3">
                              <div className="mb-1.5 flex items-center gap-2">
                                 <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">5</span>
                                 <span className="font-bold text-primary">
                                    {t('star.common.final_star_rating', 'Final Star Rating')}
                                 </span>
                              </div>
                              <div className="ml-7 font-mono text-[11px] text-secondary">
                                 {t(
                                    'star.self_audit.formula_total_contribution_ratings',
                                    'Sum of all 10 contribution ratings'
                                 )}
                              </div>
                           </div>
                        </div>
                     </div>
                  )}
               </div>

               {/* 10-Element Score Breakdown Table */}
               <div className="rounded-2xl border border-light-gray overflow-x-auto shadow-2xs">
                  <table className="w-full min-w-[1100px] lg:min-w-0 text-left border-collapse text-xs">
                     <thead>
                        <tr className="border-b border-light-gray bg-field text-[11px] font-extrabold tracking-wider text-secondary">
                           <th className="py-3 px-3.5">{t('star.common.element', 'Element')}</th>
                           <th className="py-3 px-2.5 text-center">{t('star.common.weightage', 'Weightage')}</th>
                           <th className="py-3 px-2.5 text-center">{t('star.common.total_original_list', 'Total Original List')}</th>
                           <th className="py-3 px-2.5 text-center">{t('common.not_applicable', 'N/A')}</th>
                           <th className="py-3 px-2.5 text-center">{t('star.common.total_after_na', 'Total After N/A')}</th>
                           <th className="py-3 px-2.5 text-center">{t('star.common.yes', 'Yes')}</th>
                           <th className="py-3 px-2.5 text-center">{t('star.common.pct_yes', '% Yes')}</th>
                           <th className="py-3 px-2.5 text-center">{t('star.self_audit.formula_rating_1_to_6', 'Rating (1-6)')}</th>
                           <th className="py-3 px-3.5 text-right">{t('star.common.contribution_rating', 'Contribution Rating')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray/60">
                        {safeScores.length === 0 ? (
                           <tr>
                              <td colSpan={9} className="py-8 text-center text-secondary">
                                 {t('star.self_audit.no_scores_available', 'No score breakdown available.')}
                              </td>
                           </tr>
                        ) : (
                           safeScores.map((score) => {
                              const translatedElementName = t(
                                 `star.elements.${score.element_code.toLowerCase()}_name`,
                                 score.element_name
                              );

                              return (
                                 <tr key={score.element_id} className="hover:bg-slate-50/50 transition">
                                    <td className="py-2.5 px-3.5 font-bold text-primary">
                                       <div className="flex items-center gap-2">
                                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-field border border-light-gray text-xs font-bold text-primary">
                                             {score.element_code}
                                          </span>
                                          <span>
                                             {typeof translatedElementName === 'string'
                                                ? translatedElementName
                                                : score.element_name}
                                          </span>
                                       </div>
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {Math.round(score.weightage * 100)}%
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {score.total_original_list}
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {score.num_of_na}
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {score.total_list_after_deduct_na}
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {score.num_yes_only}
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {score.percentage_yes.toFixed(1)}%
                                    </td>
                                    <td className="py-2.5 px-2.5 text-center font-medium text-primary tabular-nums">
                                       {score.rating}
                                    </td>
                                    <td className="py-2.5 px-3.5 text-right font-bold text-primary tabular-nums">
                                       {score.contribution_rating.toFixed(2)}
                                    </td>
                                 </tr>
                              );
                           })
                        )}
                     </tbody>
                     <tfoot>
                        {/* Section Totals Row with 100% consistent typography and color */}
                        <tr className="border-t-2 border-primary/20 bg-field/90 font-bold text-primary text-xs">
                           <td className="py-2.5 px-3.5 text-left font-extrabold text-primary uppercase">
                              {t('star.common.total', 'Total')}
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              {Math.round(totalWeightage * 100)}%
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              {safeScores.reduce((acc, s) => acc + s.total_original_list, 0)}
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              {safeScores.reduce((acc, s) => acc + s.num_of_na, 0)}
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              {safeScores.reduce((acc, s) => acc + s.total_list_after_deduct_na, 0)}
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              {safeScores.reduce((acc, s) => acc + s.num_yes_only, 0)}
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              —
                           </td>
                           <td className="py-2.5 px-2.5 text-center font-bold text-primary tabular-nums">
                              —
                           </td>
                           <td className="py-2.5 px-3.5 text-right font-bold text-primary tabular-nums">
                              {Number(totalContribution || 0).toFixed(2)}
                           </td>
                        </tr>

                        {/* Executive Highlight: Final Star Rating Row */}
                        <tr className="border-t border-primary/20 bg-primary/5 text-xs">
                           <td colSpan={7} className="py-3 px-3.5 text-primary font-extrabold text-xs uppercase tracking-wide">
                              <div className="flex items-center gap-2">
                                 <Award size={16} className="text-primary" />
                                 <span>{t('star.common.final_star_rating', 'Final Star Rating')}</span>
                              </div>
                           </td>
                           <td colSpan={2} className="py-3 px-3.5 text-right">
                              <span className="inline-flex items-center gap-1.5 rounded-xl bg-primary text-white px-3.5 py-1 text-sm font-black shadow-xs">
                                 <Star size={14} className="text-yellow fill-yellow" />
                                 <span>{Number(totalContribution || 0).toFixed(2)}</span>
                              </span>
                           </td>
                        </tr>
                     </tfoot>
                  </table>
               </div>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-light-gray bg-field flex items-center justify-end shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary hover:bg-selected px-5 py-2 text-sm font-bold text-white transition cursor-pointer shadow-sm active:scale-95"
               >
                  <span>{t('common.close', 'Close')}</span>
               </button>
            </div>
         </div>
      </div>
   );
};
