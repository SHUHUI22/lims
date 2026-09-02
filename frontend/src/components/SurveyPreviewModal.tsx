import { useState } from 'react';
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
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs overflow-y-auto">
         <div className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl relative my-8 animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">

            {/* Modal Header */}
            <div className="border-b border-light-gray pb-4 shrink-0">
               <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-primary">Customer Survey Form</h3>
                  <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider bg-orange/10 text-orange border border-orange/20 rounded-full">
                     Preview Mode
                  </span>
               </div>
            </div>

            {/* Survey Form Scroll Area */}
            <form onSubmit={(e) => e.preventDefault()} className="flex-1 overflow-y-auto pr-2 py-4 space-y-6 calendar-scrollbar">
               {/* Meta Details */}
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
               <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border border-light-gray rounded-xl text-xs font-semibold text-primary shrink-0">
                  <div>
                     <span className="text-secondary block">Booking Date:</span>
                     <span>{new Date().toLocaleDateString()}</span>
                  </div>
                  <div>
                     <span className="text-secondary block">Job No / Booking ID:</span>
                     <span className="font-mono">EXAMPLE_BOOKING_REF</span>
                  </div>
                  <div>
                     <span className="text-secondary block">Laboratory:</span>
                     <span>Lab A @ UM</span>
                  </div>
                  <div>
                     <span className="text-secondary block">Type of Services/Facilities:</span>
                     <span>Equipment A</span>
                  </div>
               </div>

               {/* Evaluation Scale Legend */}
               <div className="p-3 bg-slate-50 border border-light-gray rounded-xl shrink-0">
                  <p className="text-xs font-bold text-primary uppercase tracking-wider mb-2">Evaluation scale:</p>
                  <div className="grid grid-cols-5 text-center text-[10px] font-bold text-secondary">
                     {ratingLabels.map((label, idx) => (
                        <div key={label} className="flex flex-col items-center">
                           <span className="h-6 w-6 rounded-full bg-slate-200 flex items-center justify-center text-primary font-bold mb-1">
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
                           <h4 className="text-xs font-black text-primary uppercase border-b border-light-gray pb-1.5 tracking-wider">
                              {sec === 'OVERALL' ? '4. OVERALL SERVICE SATISFACTORY' : (standardSections.includes(sec) ? `${standardSections.indexOf(sec) + 1}. ${sec}` : sec)}
                           </h4>

                           <div className="space-y-3">
                              {secQuestions.map((q) => (
                                 <div
                                    key={q.question_id}
                                    className="p-3.5 bg-slate-50/50 border border-light-gray/60 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                 >
                                    <span className="text-sm font-semibold text-primary max-w-md">
                                       {q.description}
                                    </span>

                                    {/* 1 - 5 Ratings options */}
                                    <div className="flex items-center gap-15 shrink-0">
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
                  <div className="space-y-1.5">
                     <label className="text-sm font-bold text-primary">Comment / Additional Input</label>
                     <textarea
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Please add any feedback or suggestions..."
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-2.5 text-primary text-sm focus:border-primary focus:outline-none font-medium resize-none"
                     />
                  </div>
               </div>
            </form>

            {/* Modal Footer */}
            <div className="border-t border-light-gray pt-4 flex gap-3 shrink-0">
               <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl text-sm transition cursor-pointer"
               >
                  Close Preview
               </button>
            </div>
         </div>
      </div>
   );
}
