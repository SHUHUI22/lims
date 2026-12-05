import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList } from 'lucide-react';
import { type SurveyQuestion } from '../services/surveys';
import { formatDate } from '../utils/dateUtils';

type SurveyPreviewModalProps = {
   open: boolean;
   onClose: () => void;
   questions: SurveyQuestion[];
};

export default function SurveyPreviewModal({ open, onClose, questions }: SurveyPreviewModalProps) {
   const { t } = useTranslation();
   const [ratings, setRatings] = useState<Record<string, number>>({});
   const [comment, setComment] = useState('');

   if (!open) return null;

   const handleRatingChange = (questionId: string, value: number) => {
      setRatings((prev) => ({
         ...prev,
         [questionId]: value,
      }));
   };

   // Group questions by section dynamically supporting custom ones
   const standardSections = ['SERVICE', 'STAFF', 'GENERAL', 'OVERALL'];
   const customSections = Array.from(
      new Set(
         questions
            .map((q) => q.section)
            .filter((sec) => !standardSections.includes(sec))
      )
   );
   const sections = [...standardSections, ...customSections];

   const groupedQuestions = sections.reduce((acc, sec) => {
      acc[sec] = questions.filter((q) => q.section === sec);
      return acc;
   }, {} as Record<string, SurveyQuestion[]>);

   const ratingLabels = [
      t('results.survey.scale_very_poor'),
      t('results.survey.scale_poor'),
      t('results.survey.scale_satisfied'),
      t('results.survey.scale_good'),
      t('results.survey.scale_excellent'),
   ];

   return (
      <div
         className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in"
         onClick={onClose}
      >
         <div
            className="w-full max-w-7xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-light-gray"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Modal Header Banner */}
            <div className="p-5 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
               <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs">
                     <ClipboardList size={15} />
                  </div>
                  <div>
                     <h2 className="text-xl font-bold text-primary">
                        {t('results.survey.preview_survey_form_title')}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Survey Form Scroll Area */}
            <form onSubmit={(e) => e.preventDefault()} className="flex-1 overflow-y-auto p-5 space-y-6">
               {/* Introductory Text */}
               <div className="text-xs text-secondary font-medium leading-relaxed w-full space-y-1">
                  <p className="font-bold text-primary">{t('results.survey.dear_valued_customer')}</p>
                  <p>
                     {t('results.survey.survey_intro')}
                  </p>
               </div>

               {/* Meta Details */}
               <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.9fr_1.6fr_1fr] gap-4 p-4 bg-slate-50 border border-light-gray rounded-xl shrink-0">
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">{t('results.survey.job_no_booking_id')}</span>
                     <span className="text-sm font-bold text-primary block font-mono">{t('results.survey.example_booking_ref')}</span>
                  </div>
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">{t('results.survey.booking_date_label')}:</span>
                     <span className="text-sm font-bold text-primary block">{formatDate(new Date())}</span>
                  </div>
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">{t('results.survey.laboratory_label')}</span>
                     <span className="text-sm font-bold text-primary block break-words">{t('results.survey.example_lab_name')}</span>
                  </div>
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">{t('results.survey.type_of_services_facilities')}</span>
                     <span className="text-sm font-bold text-primary block break-words">{t('results.survey.example_equipment_name')}</span>
                  </div>
               </div>

               {/* Evaluation Scale Legend */}
               <div className="px-3.5 py-2 bg-slate-50 border border-light-gray rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
                  <span className="font-bold text-primary shrink-0">{t('results.survey.evaluation_scale')}</span>
                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-secondary font-semibold text-[11px]">
                     {ratingLabels.map((label, idx) => (
                        <div key={label} className="flex items-center gap-1.5">
                           <span className="h-5 w-5 rounded-full bg-slate-200 flex items-center justify-center font-bold text-primary text-[10px] shrink-0 select-none">
                              {idx + 1}
                           </span>
                           <span>{label}</span>
                        </div>
                     ))}
                  </div>
               </div>

               {/* Questions */}
               <div className="space-y-6">
                  {sections.map((sec) => {
                     const secQuestions = groupedQuestions[sec] || [];
                     if (secQuestions.length === 0) return null;

                     return (
                        <div key={sec} className="space-y-3">
                           <h4 className="text-sm font-black text-secondary uppercase border-b border-light-gray pb-1.5 tracking-wider">
                              {sec === 'OVERALL' ? '4. OVERALL SERVICE SATISFACTORY' : (standardSections.includes(sec) ? `${standardSections.indexOf(sec) + 1}. ${sec}` : sec)}
                           </h4>

                           <div className="space-y-3">
                              {secQuestions.map((q) => (
                                 <div
                                    key={q.question_id}
                                    className="p-3.5 bg-slate-50/50 border border-light-gray/60 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                 >
                                    <span className="text-sm font-semibold text-primary flex-1 pr-4">
                                       {q.description}
                                    </span>

                                    {/* 1 - 5 Ratings options */}
                                    <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
                                       {[1, 2, 3, 4, 5].map((val) => (
                                          <label
                                             key={val}
                                             className="flex flex-col items-center gap-1 cursor-pointer select-none group"
                                          >
                                             <input
                                                type="radio"
                                                name={`preview-rating-${q.question_id}`}
                                                value={val}
                                                checked={ratings[q.question_id] === val}
                                                onChange={() => handleRatingChange(q.question_id, val)}
                                                className="hidden"
                                             />
                                             <div
                                                className={`h-7 w-7 rounded-lg border font-bold text-xs flex items-center justify-center transition active:scale-95 ${ratings[q.question_id] === val
                                                   ? 'bg-primary text-white border-primary shadow-sm'
                                                   : 'border-light-gray text-secondary bg-white hover:border-secondary'
                                                   }`}
                                             >
                                                {val}
                                             </div>
                                          </label>
                                       ))}
                                    </div>
                                 </div>
                              ))}
                           </div>
                        </div>
                     );
                  })}

                  {/* Comments input */}
                  <div className="flex flex-col gap-2">
                     <label className="text-sm font-semibold text-secondary">{t('results.survey.comment_additional_input')}</label>
                     <textarea
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder={t('results.survey.survey_comment_placeholder')}
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                     />
                  </div>
               </div>
            </form>

            {/* Modal Footer */}
            <div className="p-5 border-t border-light-gray bg-field flex items-center justify-end shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-primary hover:bg-selected px-6 py-2.5 text-sm font-bold text-white transition cursor-pointer shadow-sm active:scale-95"
               >
                  {t('common.close')}
               </button>
            </div>
         </div>
      </div>
   );
}
