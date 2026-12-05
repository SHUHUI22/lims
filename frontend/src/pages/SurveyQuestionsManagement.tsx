import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   ChevronLeft,
   Plus,
   Pencil,
   ShieldAlert,
   CheckCircle2,
   X,
   AlertCircle,
   ArrowUp,
   ArrowDown,
   Eye,
   EyeOff,
   ChevronDown,
} from 'lucide-react';
import { getUser } from '../services/auth.storage';
import {
   getQuestionsForAdmin,
   createQuestion,
   updateQuestion,
   toggleQuestionActive,
   type SurveyQuestion,
} from '../services/surveys';
import StatusModal from '../components/StatusModal';
import SurveyPreviewModal from '../components/SurveyPreviewModal';
import { getApiErrorMessage } from '../utils/apiMessage';

export default function SurveyQuestionsManagement() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const user = getUser();

   // Authorization check
   useEffect(() => {
      if (!user || user.role !== 'SUPER_ADMIN') {
         navigate('/dashboard');
      }
   }, [user, navigate]);

   // Data States
   const [questions, setQuestions] = useState<SurveyQuestion[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');

   // Modal / Form States
   const [editQuestion, setEditQuestion] = useState<SurveyQuestion | null>(null);
   const [isAddOpen, setIsAddOpen] = useState(false);
   const [formSection, setFormSection] = useState('SERVICE');
   const [formDescription, setFormDescription] = useState('');
   const [formLoading, setFormLoading] = useState(false);
   const [formError, setFormError] = useState('');
   const [showCustomSectionInput, setShowCustomSectionInput] = useState(false);
   const [customSectionName, setCustomSectionName] = useState('');
   const [isPreviewOpen, setIsPreviewOpen] = useState(false);

   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   const loadQuestions = async () => {
      setLoading(true);
      setError('');
      try {
         const response = await getQuestionsForAdmin();
         setQuestions(response.data);
      } catch (err: any) {
         setError(t('results.survey_questions.failed_load_survey_questions_admin'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void loadQuestions();
   }, []);

   const handleToggleActive = async (id: string) => {
      try {
         await toggleQuestionActive(id);
         void loadQuestions();
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('results.survey_questions.action_failed'),
            message: getApiErrorMessage(t, err, 'results.survey_questions.failed_toggle_question_status'),
         });
      }
   };

   const handleMoveOrder = async (
      question: SurveyQuestion,
      direction: 'UP' | 'DOWN',
      allQuestions: SurveyQuestion[]
   ) => {
      const currentIndex = allQuestions.findIndex((q) => q.question_id === question.question_id);
      if (direction === 'UP' && currentIndex === 0) return;
      if (direction === 'DOWN' && currentIndex === allQuestions.length - 1) return;

      const swapIndex = direction === 'UP' ? currentIndex - 1 : currentIndex + 1;
      const swapQuestion = allQuestions[swapIndex];

      const currentOrder = question.display_order;
      const targetOrder = swapQuestion.display_order;

      try {
         if (question.section !== swapQuestion.section) {
            // Moving across sections: transfer the question to the target section
            // without altering the display order of either question.
            await updateQuestion(question.question_id, {
               section: swapQuestion.section,
            });
         } else {
            // Moving within the same section: swap display orders
            await updateQuestion(question.question_id, { display_order: targetOrder });
            await updateQuestion(swapQuestion.question_id, { display_order: currentOrder });
         }
         void loadQuestions();
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('results.survey_questions.failed_swap_order'),
            message: getApiErrorMessage(t, err, 'results.survey_questions.failed_update_question_order'),
         });
      }
   };

   const handleAddSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError('');


      const sectionValue = formSection === 'CUSTOM' ? customSectionName.trim().toUpperCase() : formSection;
      if (formSection === 'CUSTOM' && !sectionValue) {
         setFormError(t('results.survey_questions.custom_section_required'));
         return;
      }

      setFormLoading(true);
      try {
         await createQuestion({
            section: sectionValue,
            description: formDescription.trim(),
         });

         // Reset Form
         setFormDescription('');
         setFormSection('SERVICE');
         setCustomSectionName('');
         setShowCustomSectionInput(false);
         setIsAddOpen(false);

         setStatusModal({
            open: true,
            type: 'success',
            title: t('results.survey_questions.question_added'),
            message: t('results.survey_questions.question_added_msg'),
         });
         void loadQuestions();
      } catch (err: any) {
         setFormError(getApiErrorMessage(t, err, 'results.survey_questions.failed_create_question'));
      } finally {
         setFormLoading(false);
      }
   };

   const handleEditSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError('');

      if (!editQuestion) return;

      setFormLoading(true);
      try {
         await updateQuestion(editQuestion.question_id, {
            description: formDescription.trim(),
         });

         setEditQuestion(null);
         setFormDescription('');
         setFormSection('SERVICE');
         setCustomSectionName('');
         setShowCustomSectionInput(false);

         setStatusModal({
            open: true,
            type: 'success',
            title: t('results.survey_questions.question_updated'),
            message: t('results.survey_questions.question_updated_msg'),
         });
         void loadQuestions();
      } catch (err: any) {
         setFormError(getApiErrorMessage(t, err, 'results.survey_questions.failed_update_question'));
      } finally {
         setFormLoading(false);
      }
   };

   const openEditModal = (q: SurveyQuestion) => {
      setEditQuestion(q);
      setFormDescription(q.description);
      setFormError('');

      const standardSections = ['SERVICE', 'STAFF', 'GENERAL', 'OVERALL'];
      if (!standardSections.includes(q.section)) {
         setFormSection('CUSTOM');
         setShowCustomSectionInput(true);
         setCustomSectionName(q.section);
      } else {
         setFormSection(q.section);
         setShowCustomSectionInput(false);
         setCustomSectionName('');
      }
   };

   const openAddModal = () => {
      setIsAddOpen(true);
      setFormSection('SERVICE');
      setFormDescription('');
      setFormError('');
      setShowCustomSectionInput(false);
      setCustomSectionName('');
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

   const flatQuestions = sections.flatMap((sec) => groupedQuestions[sec] || []);

   return (
      <div className="space-y-6">
         {/* Page Header */}
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
               <button
                  onClick={() => navigate('/result-management')}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                  title={t('results.survey_questions.back_to_result_management')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">{t('results.survey_questions.survey_questions')}</h1>
                  <p className="mt-1.5 text-secondary">
                     {t('results.survey_questions.survey_questions_subtitle')}
                  </p>
               </div>
            </div>

            <div className="flex items-center gap-3">
               <button
                  onClick={() => setIsPreviewOpen(true)}
                  className="flex items-center gap-2 border border-light-gray bg-white text-secondary hover:text-primary hover:bg-slate-50 px-5 py-3 rounded-xl font-bold text-sm shadow-xs transition cursor-pointer select-none"
               >
                  <Eye size={18} />
                  {t('results.survey_questions.preview_survey')}
               </button>
               <button
                  onClick={openAddModal}
                  className="flex items-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer"
               >
                  <Plus size={18} />
                  {t('results.survey_questions.add_question')}
               </button>
            </div>
         </div>

         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red p-6 border border-light-gray text-center">
               <ShieldAlert size={48} className="mb-4" />
               <p className="font-semibold text-lg">{error}</p>
               <button
                  onClick={loadQuestions}
                  className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer text-sm"
               >
                  {t('common.try_again')}
               </button>
            </div>
         ) : (
            <div className="space-y-8">
               {sections.map((sec) => {
                  const secQuestions = groupedQuestions[sec] || [];
                  return (
                     <div
                        key={sec}
                        className="bg-white rounded-2xl shadow-sm border border-light-gray overflow-hidden"
                     >
                        {/* Section Title */}
                        <div className="bg-slate-50 px-6 py-3 border-b border-light-gray flex items-center justify-between">
                           <h3 className="text-sm font-black text-secondary tracking-wider uppercase">
                              {sec === 'OVERALL' ? '4. OVERALL SERVICE SATISFACTORY' : (standardSections.includes(sec) ? `${standardSections.indexOf(sec) + 1}. ${sec}` : sec)}
                           </h3>
                           <span className="px-2.5 py-0.5 text-xs font-bold bg-slate-200 text-slate-700 rounded-full">
                              {secQuestions.length} {secQuestions.length === 1 ? t('results.common.question_singular') : t('results.common.question_plural')}
                           </span>
                        </div>

                        {/* Questions List */}
                        {secQuestions.length === 0 ? (
                           <div className="p-6 text-center text-secondary italic text-sm font-medium">
                              {t('results.survey_questions.no_questions_in_section')}
                           </div>
                        ) : (
                           <div className="divide-y divide-light-gray">
                              {secQuestions.map((q) => (
                                 <div
                                    key={q.question_id}
                                    className="px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-6 hover:bg-slate-50/20 transition"
                                 >
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                       <span className="text-sm font-semibold text-primary shrink-0 select-none">
                                          {String.fromCharCode(97 + secQuestions.indexOf(q))}.
                                       </span>
                                       <p className="text-sm font-semibold text-primary flex-1">
                                          {q.description}
                                       </p>
                                    </div>

                                    {/* Status & Action Buttons */}
                                    <div className="flex items-center gap-4 md:self-center self-end shrink-0">
                                       {/* Status Badge */}
                                       {q.is_active ? (
                                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold leading-none bg-light-green text-green border border-green/20 select-none">
                                             <CheckCircle2 size={12} />
                                             {t('common.active')}
                                          </span>
                                       ) : (
                                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold leading-none bg-light-gray text-secondary border border-light-gray/60 select-none">
                                             <X size={12} />
                                             {t('common.inactive')}
                                          </span>
                                       )}

                                       <div className="w-[1px] h-6 bg-light-gray md:block hidden" />

                                       {/* Re-order Buttons */}
                                       <button
                                          type="button"
                                          onClick={() => handleMoveOrder(q, 'UP', flatQuestions)}
                                          disabled={flatQuestions.indexOf(q) === 0}
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer disabled:opacity-30 disabled:hover:bg-light-gray disabled:cursor-not-allowed flex items-center justify-center shrink-0"
                                          title={t('results.survey_questions.move_up')}
                                       >
                                          <ArrowUp size={18} />
                                       </button>
                                       <button
                                          type="button"
                                          onClick={() => handleMoveOrder(q, 'DOWN', flatQuestions)}
                                          disabled={flatQuestions.indexOf(q) === flatQuestions.length - 1}
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer disabled:opacity-30 disabled:hover:bg-light-gray disabled:cursor-not-allowed flex items-center justify-center shrink-0"
                                          title={t('results.survey_questions.move_down')}
                                       >
                                          <ArrowDown size={18} />
                                       </button>

                                       {/* Edit Button */}
                                       <button
                                          type="button"
                                          onClick={() => openEditModal(q)}
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                                          title={t('results.survey_questions.edit_question')}
                                       >
                                          <Pencil size={18} />
                                       </button>

                                       {/* Toggle Active Button */}
                                       <button
                                          type="button"
                                          onClick={() => handleToggleActive(q.question_id)}
                                          className={`rounded-lg bg-light-gray p-2 transition active:scale-95 cursor-pointer flex items-center justify-center shrink-0 ${q.is_active
                                                ? 'text-red hover:bg-red hover:text-white'
                                                : 'text-green hover:bg-green hover:text-white'
                                             }`}
                                          title={q.is_active ? t('results.survey_questions.deactivate_question') : t('results.survey_questions.activate_question')}
                                       >
                                          {q.is_active ? <EyeOff size={18} /> : <Eye size={18} />}
                                       </button>
                                    </div>
                                 </div>
                              ))}
                           </div>
                        )}
                     </div>
                  );
               })}
            </div>
         )}

         {/* Add / Edit Question Modal */}
         {(isAddOpen || editQuestion) && (
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={() => {
                  setIsAddOpen(false);
                  setEditQuestion(null);
               }}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editQuestion ? t('results.survey_questions.edit_question') : t('results.survey_questions.add_new_question')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={editQuestion ? handleEditSubmit : handleAddSubmit} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1">
                        {formError && (
                           <div className="flex items-center gap-2 p-3 bg-red/10 border border-red/20 text-red text-sm font-semibold rounded-xl animate-shake">
                              <AlertCircle size={18} />
                              <span>{formError}</span>
                           </div>
                        )}

                        {editQuestion && editQuestion.has_answers && (
                           <div className="flex items-start gap-2.5 p-3 bg-light-yellow border border-yellow/40 rounded-xl text-xs font-medium text-amber-900 leading-relaxed">
                              <AlertCircle size={16} className="shrink-0 text-yellow mt-0.5" />
                              <p>
                                 {t('results.survey_questions.question_used_notice')}
                              </p>
                           </div>
                        )}

                        {/* Section Selector */}
                        {!editQuestion && (
                           <>
                              <div className="flex flex-col gap-2">
                                 <label className="text-sm font-semibold text-secondary">{t('results.survey_questions.form_section')} <span className="text-red">*</span></label>
                                 <div className="relative">
                                    <select
                                       required
                                       value={formSection}
                                       onChange={(e) => {
                                          setFormSection(e.target.value);
                                          if (e.target.value === 'CUSTOM') {
                                             setShowCustomSectionInput(true);
                                          } else {
                                             setShowCustomSectionInput(false);
                                          }
                                       }}
                                       className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                                    >
                                       <option value="SERVICE">1. {t('results.survey.section_service').toUpperCase()}</option>
                                       <option value="STAFF">2. {t('results.survey.section_staff').toUpperCase()}</option>
                                       <option value="GENERAL">3. {t('results.survey.section_general').toUpperCase()}</option>
                                       <option value="OVERALL">4. {t('results.survey.section_overall_service_satisfactory').toUpperCase()}</option>
                                       {customSections.map((sec) => (
                                          <option key={sec} value={sec}>
                                             {sec}
                                          </option>
                                       ))}
                                       <option value="CUSTOM">{t('results.survey_questions.create_custom_section')}</option>
                                    </select>
                                    <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                       <ChevronDown size={16} />
                                    </span>
                                 </div>
                              </div>

                              {/* Custom Section Input */}
                              {showCustomSectionInput && (
                                 <div className="flex flex-col gap-2 animate-in fade-in slide-in-from-top-1 duration-150">
                                    <label className="text-sm font-semibold text-secondary">{t('results.survey_questions.custom_section_name')} <span className="text-red">*</span></label>
                                    <input
                                       type="text"
                                       required={showCustomSectionInput}
                                       placeholder={t('results.survey_questions.custom_section_placeholder')}
                                       value={customSectionName}
                                       onChange={(e) => setCustomSectionName(e.target.value.toUpperCase())}
                                       className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                                    />
                                 </div>
                              )}
                           </>
                        )}

                        {/* Question Description text */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('results.survey_questions.question_description')} <span className="text-red">*</span></label>
                           <textarea
                              required
                              rows={3}
                              placeholder={t('results.survey_questions.question_description_placeholder')}
                              value={formDescription}
                              onChange={(e) => setFormDescription(e.target.value)}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                           />
                        </div>

                        {/* Rating Scale Info */}
                        <p className="text-xs text-secondary font-medium">
                           {t('results.survey_questions.rating_scale_fixed_note')}
                        </p>
                     </div>

                     {/* Modal Actions Footer */}
                     <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                        <button
                           type="button"
                           onClick={() => {
                              setIsAddOpen(false);
                              setEditQuestion(null);
                           }}
                           disabled={formLoading}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                        >
                           {t('common.cancel')}
                        </button>
                        <button
                           type="submit"
                           disabled={formLoading}
                           className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50"
                        >
                           {formLoading ? t('common.saving') : (editQuestion ? t('common.save_changes') : t('results.survey_questions.add_question'))}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         {/* Survey Preview Modal */}
         <SurveyPreviewModal
            open={isPreviewOpen}
            onClose={() => setIsPreviewOpen(false)}
            questions={flatQuestions}
         />

         {/* Success/Error status modals */}
         {statusModal && (
            <StatusModal
               open={statusModal.open}
               type={statusModal.type}
               title={statusModal.title}
               message={statusModal.message}
               onClose={() => setStatusModal(null)}
            />
         )}
      </div>
   );
}
