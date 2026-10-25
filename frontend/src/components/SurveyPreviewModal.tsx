import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { type SurveyQuestion } from '../services/surveys';

type SurveyPreviewModalProps = {
   open: boolean;
   onClose: () => void;
   questions: SurveyQuestion[];
};

export default function SurveyPreviewModal({ open, onClose, questions }: SurveyPreviewModalProps) {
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

   const ratingLabels = ['Very Poor', 'Poor', 'Satisfied', 'Good', 'Excellent'];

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
                        Preview Customer Survey Form
                     </h2>
                  </div>
               </div>
            </div>

            {/* Survey Form Scroll Area */}
            <form onSubmit={(e) => e.preventDefault()} className="flex-1 overflow-y-auto p-5 space-y-6">
               {/* Introductory Text */}
               <div className="text-xs text-secondary font-medium leading-relaxed w-full space-y-1">
                  <p className="font-bold text-primary">Dear valued customer,</p>
                  <p>
                     This survey is intended to assist with our efforts toward continuous improvement, particularly
                     with respect to our role as a testing service provider. In order to tailor our services to meet
                     your particular requirements, we encourage your honest evaluation and response. Please
                     rate the following criteria on a 1 - 5 basis. A comment section is also included for additional
                     input.
                  </p>
               </div>

               {/* Meta Details */}
               <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.9fr_1.6fr_1fr] gap-4 p-4 bg-slate-50 border border-light-gray rounded-xl shrink-0">
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">Job No / Booking ID:</span>
                     <span className="text-sm font-bold text-primary block font-mono">EXAMPLE_BOOKING_REF</span>
                  </div>
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">Booking Date:</span>
                     <span className="text-sm font-bold text-primary block">{new Date().toLocaleDateString()}</span>
                  </div>
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">Laboratory:</span>
                     <span className="text-sm font-bold text-primary block break-words">Lab A @ UM</span>
                  </div>
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">Type of Services/Facilities:</span>
                     <span className="text-sm font-bold text-primary block break-words">Equipment A</span>
                  </div>
               </div>

               {/* Evaluation Scale Legend */}
               <div className="px-3.5 py-2 bg-slate-50 border border-light-gray rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
                  <span className="font-bold text-primary shrink-0">Evaluation Scale:</span>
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
                     <label className="text-sm font-semibold text-secondary">Comment / Additional Input</label>
                     <textarea
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Please add any feedback or suggestions..."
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
                  Close
               </button>
            </div>
         </div>
      </div>
   );
}
