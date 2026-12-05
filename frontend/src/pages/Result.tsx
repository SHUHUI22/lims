import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Lock,
   Inbox,
   Eye,
   ShieldAlert,
   AlertTriangle,
   Search,
   ChevronDown,
   ChevronLeft,
   Calendar,
   MapPin,
   Hash,
   User,
   Microscope,
   Clock,
   DollarSign,
   Download,
   FileText,
   NotebookPen,
   TestTubeDiagonal,
   ClipboardCheck,
   FileUp,
   Paperclip,
   ExternalLink,
} from 'lucide-react';
import { getMyHistory } from '../services/booking';
import { downloadResult, type ResultRow } from '../services/results';
import { getAvailableLabs } from '../services/manage.labs';
import { getActiveQuestions, submitSurvey, type SurveyQuestion } from '../services/surveys';
import { resolveAssetUrl } from '../services/auth.api';
import { parseEvidenceFile } from '../services/star';
import StatusModal from '../components/StatusModal';
import BookingDetailsModal from '../components/BookingDetailsModal';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import { getApiErrorMessage } from '../utils/apiMessage';

const PAGE_SIZE = 10;

export default function Result() {
   const { t } = useTranslation();
   const [bookings, setBookings] = useState<any[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [page, setPage] = useState(1);

   // Filter States
   const [searchQuery, setSearchQuery] = useState('');
   const [filterStatus, setFilterStatus] = useState('ALL');
   const [selectedLab, setSelectedLab] = useState('ALL');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');
   const [labs, setLabs] = useState<any[]>([]);

   const hasActiveFilters =
      Boolean(searchQuery.trim()) ||
      filterStatus !== 'ALL' ||
      selectedLab !== 'ALL' ||
      Boolean(startDate) ||
      Boolean(endDate);

   const resetFilters = () => {
      setSearchQuery('');
      setFilterStatus('ALL');
      setSelectedLab('ALL');
      setStartDate('');
      setEndDate('');
      setPage(1);
   };

   // Query States
   const [searchParams, setSearchParams] = useSearchParams();
   const activeSurveyBookingId = searchParams.get('survey');
   const bookingIdParam = searchParams.get('bookingId');
   const tabParam = searchParams.get('tab') as 'result' | 'survey' | null;
   const activeTab = tabParam || 'result';

   // Inline Survey States
   const [surveyQuestions, setSurveyQuestions] = useState<SurveyQuestion[]>([]);
   const [surveyQuestionsLoading, setSurveyQuestionsLoading] = useState(false);
   const [surveyRatings, setSurveyRatings] = useState<Record<string, number>>({});
   const [surveyComment, setSurveyComment] = useState('');
   const [surveySubmitting, setSurveySubmitting] = useState(false);
   const [surveyError, setSurveyError] = useState('');

   // Inline Details States
   const [activeBooking, setActiveBooking] = useState<any | null>(null);
   const [activeResultDetails, setActiveResultDetails] = useState<ResultRow | null>(null);
   const [detailsLoading, setDetailsLoading] = useState(false);
   const [detailsError, setDetailsError] = useState('');

   const [surveyBooking, setSurveyBooking] = useState<any | null>(null);
   const [detailBooking, setDetailBooking] = useState<any | null>(null);
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   const loadSurveyQuestions = async () => {
      setSurveyError('');
      setSurveyComment('');
      setSurveyRatings({});
      setSurveyQuestionsLoading(true);
      try {
         const qRes = await getActiveQuestions();
         setSurveyQuestions(qRes.data);
         const initialRatings: Record<string, number> = {};
         qRes.data.forEach((q) => {
            initialRatings[q.question_id] = 0;
         });
         setSurveyRatings(initialRatings);
      } catch (err: any) {
         setSurveyError(t('results.result.failed_load_survey_questions'));
      } finally {
         setSurveyQuestionsLoading(false);
      }
   };

   useEffect(() => {
      if (activeSurveyBookingId && bookings.length > 0) {
         const match = bookings.find((b) => b.booking_id === activeSurveyBookingId);
         if (match) {
            setSurveyBooking(match);
            if (surveyQuestions.length === 0 && !surveyQuestionsLoading) {
               void loadSurveyQuestions();
            }
         } else {
            setSurveyBooking(null);
            setSearchParams({});
         }
      } else {
         setSurveyBooking(null);
      }
   }, [activeSurveyBookingId, bookings]);

   const loadBookings = async () => {
      setLoading(true);
      setError('');
      try {
         const response = await getMyHistory();
         // Filter completed bookings
         const completed = response.data.filter((b) => b.status === 'COMPLETED');
         setBookings(completed);

         const labsResponse = await getAvailableLabs();
         setLabs(labsResponse.data);
      } catch (err: any) {
         setError(t('results.result.failed_load_results'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void loadBookings();
   }, []);

   useEffect(() => {
      const fetchDetails = async () => {
         if (!bookingIdParam || bookings.length === 0) {
            setActiveBooking(null);
            setActiveResultDetails(null);
            return;
         }

         const found = bookings.find((b) => b.booking_id === bookingIdParam);
         if (!found) {
            setActiveBooking(null);
            setActiveResultDetails(null);
            setSearchParams({});
            return;
         }

         setActiveBooking(found);
         setDetailsLoading(true);
         setDetailsError('');

         try {
            const res = await downloadResult(bookingIdParam);
            if (res.data.survey_required) {
               // Redirect to survey if it is required
               setSearchParams({ survey: bookingIdParam });
            } else if (res.data.result) {
               setActiveResultDetails(res.data.result);
            }
         } catch (err: any) {
            setDetailsError(getApiErrorMessage(t, err, 'results.result.failed_load_result_details'));
         } finally {
            setDetailsLoading(false);
         }
      };

      void fetchDetails();
   }, [bookingIdParam, bookings, setSearchParams]);

   const handleAccessResult = async (booking: any) => {
      try {
         const res = await downloadResult(booking.booking_id);
         if (res.data.survey_required) {
            // Update URL search parameters to persist survey state
            setSearchParams({ survey: booking.booking_id });
         } else if (res.data.result) {
            // Update URL search parameters to view result inline
            setSearchParams({ bookingId: booking.booking_id, tab: 'result' });
         }
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('results.result.access_blocked'),
            message: getApiErrorMessage(t, err, 'results.result.unable_access_result'),
         });
      }
   };

   const handleDownloadFile = async (rawUrl: string, explicitName?: string) => {
      const doc = parseEvidenceFile(rawUrl);
      const fileUrl = doc?.url || rawUrl;
      const downloadName = explicitName || doc?.name || fileUrl.split('/').pop() || 'result_document';
      try {
         const response = await fetch(resolveAssetUrl(fileUrl));
         if (!response.ok) throw new Error('Network response was not ok');
         const blob = await response.blob();
         const url = window.URL.createObjectURL(blob);
         const link = document.createElement('a');
         link.href = url;
         link.setAttribute('download', downloadName);
         document.body.appendChild(link);
         link.click();
         link.remove();
         window.URL.revokeObjectURL(url);
      } catch (error) {
         console.error('Download failed, opening in new tab:', error);
         window.open(resolveAssetUrl(fileUrl), '_blank');
      }
   };

   const handleSurveySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setSurveyError('');

      if (!surveyBooking) return;

      // Validation check
      const unanswered = surveyQuestions.filter((q) => !surveyRatings[q.question_id]);
      if (unanswered.length > 0) {
         setSurveyError(t('results.result.rate_all_criteria_err'));
         return;
      }

      setSurveySubmitting(true);
      try {
         await submitSurvey({
            booking_id: surveyBooking.booking_id,
            comment: surveyComment.trim() || null,
            ratings: surveyRatings,
         });

         setStatusModal({
            open: true,
            type: 'success',
            title: t('results.result.survey_completed_title'),
            message: t('results.result.survey_completed_msg'),
         });

         setSearchParams({}); // Return to list view and clear param
         void loadBookings();
      } catch (err: any) {
         setSurveyError(getApiErrorMessage(t, err, 'results.result.failed_submit_survey'));
      } finally {
         setSurveySubmitting(false);
      }
   };

   // Filtering logic
   const filteredBookings = bookings.filter((b) => {
      // 1. Search Query Filter (Booking ID, Equipment Name, Lab Name)
      if (searchQuery.trim()) {
         const query = searchQuery.toLowerCase();
         const matchRef = b.booking_id.toLowerCase().includes(query);
         const matchEquip =
            b.equipment?.equipment_name?.toLowerCase().includes(query) ||
            b.equipment?.lab?.lab_name?.toLowerCase().includes(query);

         if (!matchRef && !matchEquip) return false;
      }

      // 2. Status Filter
      if (filterStatus !== 'ALL') {
         const hasResult = !!b.result;
         const hasCompletedSurvey = !!b.survey_response;
         if (filterStatus === 'PENDING' && hasResult) return false;
         if (filterStatus === 'SURVEY_REQUIRED' && (!hasResult || hasCompletedSurvey)) return false;
         if (filterStatus === 'AVAILABLE' && (!hasResult || !hasCompletedSurvey)) return false;
      }

      // 3. Lab Filter
      if (selectedLab !== 'ALL') {
         if (b.equipment?.lab_id !== selectedLab) return false;
      }

      // 4. Date Range Filter
      if (startDate) {
         const bookingDate = new Date(b.date);
         const filterStart = new Date(startDate);
         filterStart.setHours(0, 0, 0, 0);
         if (bookingDate < filterStart) return false;
      }
      if (endDate) {
         const bookingDate = new Date(b.date);
         const filterEnd = new Date(endDate);
         filterEnd.setHours(23, 59, 59, 999);
         if (bookingDate > filterEnd) return false;
      }

      return true;
   });

   // Pagination
   const totalPages = Math.ceil(filteredBookings.length / PAGE_SIZE);
   const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   // Group questions by section dynamically supporting custom ones
   const standardSurveySections = ['SERVICE', 'STAFF', 'GENERAL', 'OVERALL'];
   const surveySections = Array.from(
      new Set([
         ...standardSurveySections,
         ...surveyQuestions.map((q) => q.section),
      ])
   );

   const groupedSurveyQuestions = surveySections.reduce((acc, sec) => {
      acc[sec] = surveyQuestions.filter((q) => q.section === sec);
      return acc;
   }, {} as Record<string, SurveyQuestion[]>);

   const ratingLabels = [
      t('results.survey.scale_very_poor'),
      t('results.survey.scale_poor'),
      t('results.survey.scale_satisfied'),
      t('results.survey.scale_good'),
      t('results.survey.scale_excellent'),
   ];

   if (activeBooking) {
      return (
         <div className="space-y-6">
            <div className="space-y-4">
               {/* Back Navigation */}
               <div className="flex items-center gap-3">
                  <button
                     onClick={() => setSearchParams({})}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={t('results.result.back_to_my_results')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <div>
                     <h1 className="text-3xl font-bold text-primary">{t('results.common.result_survey_details')}</h1>
                  </div>
               </div>

               {/* Navigation Tabs Bar */}
               <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-2 overflow-x-auto min-w-0">
                     {/* Tab 1: Result Info */}
                     <button
                        type="button"
                        onClick={() => setSearchParams({ bookingId: bookingIdParam!, tab: 'result' })}
                        className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'result'
                           ? 'border-primary text-primary bg-white shadow-2xs'
                           : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                           }`}
                     >
                        <FileText size={15} className={activeTab === 'result' ? 'text-primary' : 'text-secondary'} />
                        <span>{t('results.common.result_info')}</span>
                     </button>

                     {/* Tab 2: Survey Response */}
                     <button
                        type="button"
                        onClick={() => setSearchParams({ bookingId: bookingIdParam!, tab: 'survey' })}
                        className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'survey'
                           ? 'border-primary text-primary bg-white shadow-2xs'
                           : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                           }`}
                     >
                        <ClipboardCheck size={15} className={activeTab === 'survey' ? 'text-primary' : 'text-secondary'} />
                        <span>{t('results.common.survey_response')}</span>
                        {activeBooking.survey_response ? (
                           <span className="inline-flex items-center justify-center font-bold bg-light-green text-green px-2.5 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                              {t('common.submitted')}
                           </span>
                        ) : (
                           <span className="inline-flex items-center justify-center font-bold bg-light-yellow text-yellow px-2.5 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
                              {t('common.status_pending')}
                           </span>
                        )}
                     </button>
                  </div>
               </div>
            </div>

            {/* Tab Contents */}
            {activeTab === 'result' ? (
               <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left Column: Booking Info */}
                  <div className="lg:col-span-1">
                     <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray h-full">
                        <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3">
                           {t('results.common.booking_information')}
                        </h3>

                        <div className="space-y-4 mt-4">
                           {/* Booking ID */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Hash className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-xs text-secondary font-semibold">{t('booking.common.booking_id')}</span>
                                 <button
                                    type="button"
                                    onClick={() => setDetailBooking(activeBooking)}
                                    className="font-mono text-sm font-bold text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 cursor-pointer text-left pb-0.5 break-all inline-block uppercase"
                                    title={t('common.view_details')}
                                 >
                                    {activeBooking.booking_id}
                                 </button>
                              </div>
                           </div>

                           {/* Equipment */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Microscope className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-xs text-secondary font-semibold">{t('equipment.common.equipment')}</span>
                                 <span className="text-sm font-bold text-primary block">{activeBooking.equipment?.equipment_name || 'N/A'}</span>
                              </div>
                           </div>

                           {/* Lab & Location */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <MapPin className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-xs text-secondary font-semibold">{t('booking.common.lab_and_location')}</span>
                                 <span className="text-sm font-bold text-primary block">
                                    {activeBooking.equipment?.lab?.lab_name || 'N/A'}
                                    {activeBooking.equipment?.lab?.location ? ` @ ${activeBooking.equipment.lab.location}` : ''}
                                 </span>
                              </div>
                           </div>

                           {/* Session Date */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Calendar className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-xs text-secondary font-semibold">{t('booking.common.session_date')}</span>
                                 <span className="text-sm font-bold text-primary block">{formatDate(activeBooking.date)}</span>
                              </div>
                           </div>

                           {/* Session Time */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Clock className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-xs text-secondary font-semibold">{t('booking.common.session_time')}</span>
                                 <span className="text-sm font-bold text-primary block">
                                    {new Date(activeBooking.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })} -{' '}
                                    {new Date(activeBooking.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                 </span>
                              </div>
                           </div>

                           {/* Number of Samples (Conditional) */}
                           {activeBooking.num_samples && (
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <TestTubeDiagonal className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.common.num_samples')}</span>
                                    <span className="text-sm font-bold text-primary block">{activeBooking.num_samples}</span>
                                 </div>
                              </div>
                           )}

                           {/* Cost */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <DollarSign className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-xs text-secondary font-semibold">{t('booking.common.cost')}</span>
                                 <span className="text-sm font-bold text-primary block">RM {activeBooking.cost}</span>
                              </div>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Right Column: View Result Details */}
                  <div className="lg:col-span-2">
                     <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray h-full flex flex-col">
                        <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-5 shrink-0">
                           {t('results.common.result_submission_details')}
                        </h3>

                        {detailsLoading ? (
                           <div className="flex flex-1 items-center justify-center py-12">
                              <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                           </div>
                        ) : detailsError ? (
                           <div className="flex flex-1 flex-col items-center justify-center text-red py-12 text-center">
                              <ShieldAlert size={40} className="mb-2" />
                              <p className="font-semibold">{detailsError}</p>
                           </div>
                        ) : activeResultDetails ? (
                           <div className="space-y-6 flex-1 flex flex-col justify-between">
                              <div className="space-y-4">
                                 {/* Result Classification */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <ShieldAlert className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-2">
                                       <span className="block text-xs text-secondary font-semibold">{t('results.common.result_classification')}</span>
                                       <span className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${activeResultDetails.classification === 'NON_ISO'
                                          ? 'bg-light-teal text-teal border-teal/20'
                                          : activeResultDetails.classification === 'ISO'
                                             ? 'bg-light-indigo text-indigo border-indigo/20'
                                             : activeResultDetails.classification === 'INDUSTRIAL'
                                                ? 'bg-light-orange text-orange border-orange/20'
                                                : 'bg-slate-100 text-slate-700 border-slate-200'
                                          }`}>
                                          {activeResultDetails.classification === 'NON_ISO' ? t('results.common.non_iso') : activeResultDetails.classification === 'INDUSTRIAL' ? t('results.common.industrial') : activeResultDetails.classification}
                                       </span>
                                    </div>
                                 </div>

                                 {/* Result Description */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <NotebookPen className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-2 flex-1 min-w-0">
                                       <span className="block text-xs text-secondary font-semibold">
                                          {activeResultDetails.classification === 'NON_ISO' ? t('common.remark') : t('results.common.result_description')}
                                       </span>
                                       <div className="p-3.5 bg-field/60 border border-slate-200/80 rounded-xl shadow-2xs text-sm font-medium text-primary max-h-40 overflow-y-auto thin-scrollbar whitespace-pre-wrap break-words max-w-full">
                                          {activeResultDetails.remark || <span className="text-xs text-secondary/40 font-medium">—</span>}
                                       </div>
                                    </div>
                                 </div>

                                 {/* Confidential Result Banner for ISO and Industrial */}
                                 {activeResultDetails.classification !== 'NON_ISO' && (
                                    <div className="flex items-start gap-2.5 p-3.5 bg-light-yellow/30 border border-yellow/30 rounded-xl text-xs leading-relaxed text-amber-900">
                                       <AlertTriangle size={16} className="text-yellow shrink-0 mt-0.5" />
                                       <p className="font-medium leading-relaxed text-xs text-amber-900">
                                          {t('results.result.confidential_result_survey_notice', {
                                             type: activeResultDetails.classification === 'ISO' ? t('results.common.iso') : t('results.common.industrial'),
                                          })}
                                       </p>
                                    </div>
                                 )}

                                 {/* Uploaded By */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <User className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-2">
                                       <span className="block text-xs text-secondary font-semibold">{t('results.common.uploaded_by')}</span>
                                       <span className="text-sm font-bold text-primary block">
                                          {activeResultDetails.uploader?.full_name || 'Admin'}{' '}
                                          {activeResultDetails.uploader?.email && (
                                             <span className="text-secondary text-xs font-normal">
                                                ({activeResultDetails.uploader.email})
                                             </span>
                                          )}
                                       </span>
                                    </div>
                                 </div>

                                 {/* Uploaded At */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <Clock className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-2">
                                       <span className="block text-xs text-secondary font-semibold">{t('results.common.uploaded_at')}</span>
                                       <span className="text-sm font-bold text-primary block">
                                          {formatDatetime(activeResultDetails.submitted_at)}
                                       </span>
                                    </div>
                                 </div>

                                 {/* Uploaded Document (NON-ISO only) */}
                                 {activeResultDetails.classification === 'NON_ISO' && activeResultDetails.file_url ? (() => {
                                    const doc = parseEvidenceFile(activeResultDetails.file_url);
                                    if (!doc?.url) return null;
                                    return (
                                       <div className="flex items-start gap-3">
                                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                             <FileUp className="h-5 w-5 text-secondary" />
                                          </div>
                                          <div className="space-y-2 flex-1 min-w-0">
                                             <span className="block text-xs text-secondary font-semibold">{t('results.common.uploaded_document')}</span>
                                             <div className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-field/60 hover:bg-white px-3 py-2 text-sm text-primary transition shadow-2xs w-full min-w-0">
                                                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                                   <Paperclip size={14} className="shrink-0 text-primary" />
                                                   <a
                                                      href={resolveAssetUrl(doc.url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="text-sm font-medium text-primary truncate hover:underline hover:text-selected block min-w-0 flex-1"
                                                      title={doc.name}
                                                   >
                                                      {doc.name}
                                                   </a>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                   <a
                                                      href={resolveAssetUrl(doc.url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/25 bg-white text-primary shadow-2xs hover:bg-primary hover:text-white hover:border-primary active:scale-95 transition cursor-pointer shrink-0"
                                                      title={t('common.open_file_new_tab')}
                                                   >
                                                      <ExternalLink size={13} />
                                                   </a>
                                                   <button
                                                      type="button"
                                                      onClick={() => handleDownloadFile(doc.url, doc.name)}
                                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/25 bg-white text-primary shadow-2xs hover:bg-primary hover:text-white hover:border-primary active:scale-95 transition cursor-pointer shrink-0"
                                                      title={t('results.common.download_file')}
                                                   >
                                                      <Download size={13} />
                                                   </button>
                                                </div>
                                             </div>
                                          </div>
                                       </div>
                                    );
                                 })() : null}
                              </div>
                           </div>
                        ) : null}
                     </div>
                  </div>
               </div>
            ) : activeBooking.survey_response ? (
               /* Survey Response Tab */
               <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray space-y-4 animate-in fade-in duration-200">
                  {(() => {
                     const answersBySection = activeBooking.survey_response.answers?.reduce((acc: any, ans: any) => {
                        const sectionName = ans.question?.section || 'GENERAL';
                        if (!acc[sectionName]) {
                           acc[sectionName] = [];
                        }
                        acc[sectionName].push(ans);
                        return acc;
                     }, {} as Record<string, any[]>) || {};

                     // Sort answers within each section by question display_order
                     Object.keys(answersBySection).forEach((section) => {
                        answersBySection[section].sort((a: any, b: any) => {
                           const orderA = a.question?.display_order ?? 999;
                           const orderB = b.question?.display_order ?? 999;
                           return orderA - orderB;
                        });
                     });

                     // Sort sections by their minimum question display_order
                     const sortedSections = Object.entries(answersBySection).sort(([, answersA]: any, [, answersB]: any) => {
                        const minOrderA = Math.min(...answersA.map((a: any) => a.question?.display_order ?? 999));
                        const minOrderB = Math.min(...answersB.map((a: any) => a.question?.display_order ?? 999));
                        return minOrderA - minOrderB;
                     });

                     return (
                        <div className="space-y-4">
                           <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-light-gray pb-3">
                              <div>
                                 <h3 className="text-base font-bold text-primary">{t('results.common.customer_feedback_survey')}</h3>
                                 <p className="text-xs text-secondary font-medium mt-0.5">
                                    {t('common.submitted_on', { date: formatDatetime(activeBooking.survey_response.submitted_at) })}
                                 </p>
                              </div>

                              {/* Rating Scale Legend */}
                              <div className="px-3.5 py-1.5 bg-slate-50 border border-light-gray rounded-xl flex flex-wrap items-center gap-3 text-[10px] font-bold text-secondary shrink-0">
                                 <span className="text-primary font-bold">{t('results.survey.evaluation_scale')}</span>
                                 {ratingLabels.map((label, idx) => (
                                    <div key={label} className="flex items-center gap-1">
                                       <span className="h-4 w-4 rounded-full bg-light-gray flex items-center justify-center text-primary font-bold text-[10px]">{idx + 1}</span>
                                       <span>{label}</span>
                                    </div>
                                 ))}
                              </div>
                           </div>

                           {/* Grid of Section Cards */}
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                              {sortedSections.map(([sectionName, answers]: any) => (
                                 <div key={sectionName} className="bg-slate-50/50 border border-light-gray/60 rounded-2xl p-4 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
                                    <div className="space-y-3">
                                       {/* Section Header */}
                                       <div className="flex items-center justify-between border-b border-light-gray/60 pb-2">
                                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-selected/90 text-white border border-selected">
                                             {sectionName}
                                          </span>
                                          <span className="text-xs font-bold text-secondary">
                                             {answers.length} {answers.length === 1 ? t('results.common.question_singular') : t('results.common.question_plural')}
                                          </span>
                                       </div>

                                       {/* Questions List */}
                                       <div className="space-y-2.5">
                                          {answers.map((ans: any) => {
                                             const displayWording = ans.question_text_snapshot || ans.question?.description || 'N/A';
                                             return (
                                                <div key={ans.answer_id} className="flex justify-between items-start gap-3 text-sm font-semibold border-b border-light-gray/30 pb-2.5 last:border-0 last:pb-0">
                                                   <span className="text-primary flex-1">
                                                      {displayWording}
                                                   </span>
                                                   <span className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-lg text-xs border shrink-0 select-none ${ans.rating >= 4 ? 'bg-light-teal text-teal border-teal/20' :
                                                      ans.rating === 3 ? 'bg-light-orange text-orange border-orange/20' :
                                                         'bg-light-red text-red border-red/20'
                                                      }`}>
                                                      {ans.rating} / 5
                                                   </span>
                                                </div>
                                             );
                                          })}
                                       </div>
                                    </div>
                                 </div>
                              ))}
                           </div>

                           {/* Comments */}
                           <div className="space-y-1.5 w-full border-t border-light-gray pt-4">
                              <h4 className="text-sm font-bold text-secondary">{t('results.common.additional_comments_suggestions')}</h4>
                              <div className="p-3.5 bg-field/60 border border-slate-200/80 rounded-xl shadow-2xs text-sm font-medium text-primary max-h-40 overflow-y-auto whitespace-pre-wrap break-words max-w-full">
                                 {activeBooking.survey_response.comment?.trim() || (
                                    <span className="text-xs text-secondary/40 font-medium">—</span>
                                 )}
                              </div>
                           </div>
                        </div>
                     );
                  })()}
               </div>
            ) : (
               /* EMPTY STATE FOR SURVEY */
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px] animate-in fade-in duration-200">
                  <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                  <p className="text-lg font-bold text-secondary">{t('results.common.no_survey_feedback')}</p>
                  <p className="text-sm font-medium text-secondary mt-1">
                     {t('results.result.no_survey_feedback_user_desc')}
                  </p>
               </div>
            )}
         </div>
      );
   }

   if (surveyBooking) {
      return (
         <div className="space-y-6">
            {/* Page Header */}
            <div className="flex items-center gap-3">
               <button
                  onClick={() => setSearchParams({})}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('results.result.back_to_my_results')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">{t('results.result.customer_survey_form')}</h1>
               </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray space-y-6">
               {/* Introductory Text */}
               <div className="text-xs text-secondary font-medium leading-relaxed w-full space-y-1">
                  <p className="font-bold text-primary">{t('results.survey.dear_valued_customer')}</p>
                  <p>
                     {t('results.survey.survey_intro')}
                  </p>
               </div>

               {surveyError && (
                  <div className="flex items-center gap-2 p-3 bg-red/10 border border-red/20 text-red text-sm font-semibold rounded-xl animate-shake animate-duration-300">
                     <ShieldAlert size={18} />
                     <span>{surveyError}</span>
                  </div>
               )}

               {/* Meta Details */}
               <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.9fr_1.6fr_1fr] gap-6 p-4 bg-slate-50 border border-light-gray rounded-xl">
                  {/* Booking ID */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">
                        {t('booking.common.booking_id')}:
                     </span>
                     <button
                        type="button"
                        onClick={() => setDetailBooking(surveyBooking)}
                        className="font-mono text-sm font-bold text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 cursor-pointer text-left pb-0.5 break-all inline-block uppercase"
                        title={t('common.view_details')}
                     >
                        {surveyBooking.booking_id.toUpperCase()}
                     </button>
                  </div>

                  {/* Date */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">
                        {t('results.survey.booking_date_label')}:
                     </span>
                     <span className="text-sm font-bold text-primary block">
                        {formatDate(surveyBooking.date)}
                     </span>
                  </div>

                  {/* Lab & Location */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">
                        {t('booking.common.lab_and_location')}:
                     </span>
                     <span className="text-sm font-bold text-primary block break-words">
                        {surveyBooking.equipment?.lab?.lab_name || 'N/A'}
                        {surveyBooking.equipment?.lab?.location ? ` @ ${surveyBooking.equipment.lab.location}` : ''}
                     </span>
                  </div>

                  {/* Equipment */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-semibold text-secondary block whitespace-nowrap">
                        {t('equipment.common.equipment')}:
                     </span>
                     <span className="text-sm font-bold text-primary block break-words">
                        {surveyBooking.equipment?.equipment_name || 'N/A'}
                     </span>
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
               {surveyQuestionsLoading ? (
                  <div className="flex h-32 items-center justify-center">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : (
                  <form onSubmit={handleSurveySubmit} className="space-y-6">
                     <div className="space-y-6">
                        {surveySections.map((sec) => {
                           const secQuestions = groupedSurveyQuestions[sec] || [];
                           if (secQuestions.length === 0) return null;

                           return (
                              <div key={sec} className="space-y-3">
                                 <h4 className="text-sm font-black text-secondary uppercase border-b border-light-gray pb-1.5 tracking-wider">
                                    {sec === 'OVERALL' ? '4. OVERALL SERVICE SATISFACTORY' : (standardSurveySections.includes(sec) ? `${standardSurveySections.indexOf(sec) + 1}. ${sec}` : sec)}
                                 </h4>

                                 <div className="space-y-3">
                                    {secQuestions.map((q, idx) => (
                                       <div
                                          key={q.question_id}
                                          className="p-3.5 bg-slate-50/50 border border-light-gray/60 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                       >
                                          <span className="text-sm font-semibold text-primary flex-1 pr-4">
                                             {String.fromCharCode(97 + idx)}. {q.description}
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
                                                      name={`rating-${q.question_id}`}
                                                      value={val}
                                                      checked={surveyRatings[q.question_id] === val}
                                                      onChange={() => {
                                                         setSurveyRatings((prev) => ({
                                                            ...prev,
                                                            [q.question_id]: val,
                                                         }));
                                                      }}
                                                      className="hidden"
                                                   />
                                                   <div
                                                      className={`h-7 w-7 rounded-lg border font-bold text-xs flex items-center justify-center transition active:scale-95 ${surveyRatings[q.question_id] === val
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
                              value={surveyComment}
                              onChange={(e) => setSurveyComment(e.target.value)}
                              placeholder={t('results.survey.survey_comment_placeholder')}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                           />
                        </div>
                     </div>

                     {/* Footer Buttons */}
                     <div className="border-t border-light-gray pt-6 flex gap-3">
                        <button
                           type="button"
                           onClick={() => setSearchParams({})}
                           disabled={surveySubmitting}
                           className="flex-1 py-2.5 border border-light-gray text-secondary hover:text-primary hover:bg-slate-50 font-bold rounded-xl text-sm transition cursor-pointer"
                        >
                           {t('common.cancel')}
                        </button>
                        <button
                           type="submit"
                           disabled={surveySubmitting || surveyQuestionsLoading}
                           className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                        >
                           {surveySubmitting ? t('common.submitting') : t('results.result.submit_evaluation')}
                        </button>
                     </div>
                  </form>
               )}
            </div>
         </div>
      );
   }

   return (
      <div className="space-y-4 flex-1 flex flex-col">
         {/* Page Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('results.result.my_results')}</h1>
            <p className="mt-1.5 text-secondary">
               {t('results.result.my_results_subtitle')}
            </p>
         </div>

         {/* Content */}
         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red p-6 border border-light-gray text-center">
               <ShieldAlert size={48} className="mb-4" />
               <p className="font-semibold text-lg">{error}</p>
               <button
                  onClick={loadBookings}
                  className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer text-sm"
               >
                  {t('common.try_again')}
               </button>
            </div>
         ) : bookings.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('results.result.no_results_available')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {t('results.result.no_results_available_desc')}
               </p>
            </div>
         ) : (
            <div className="space-y-4 flex-1 flex flex-col">
               {/* Filter Section (Assign Approver style) */}
               <div className="bg-white rounded-2xl border border-light-gray p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  {/* Search Input */}
                  <div className="relative flex-1 min-w-[240px]">
                     <input
                        type="text"
                        placeholder={t('results.result.search_user_placeholder')}
                        value={searchQuery}
                        onChange={(e) => {
                           setSearchQuery(e.target.value);
                           setPage(1);
                        }}
                        className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                     />
                     <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                     />
                  </div>

                  {/* Status Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={filterStatus}
                        onChange={(e) => {
                           setFilterStatus(e.target.value);
                           setPage(1);
                        }}
                        aria-label={t('common.filter_by_status')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('common.all_statuses')}</option>
                        <option value="PENDING">{t('results.result.pending_upload_by_pic')}</option>
                        <option value="SURVEY_REQUIRED">{t('results.result.survey_required')}</option>
                        <option value="AVAILABLE">{t('results.result.result_available')}</option>
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Lab Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={selectedLab}
                        onChange={(e) => {
                           setSelectedLab(e.target.value);
                           setPage(1);
                        }}
                        aria-label={t('lab.filter_by_lab')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('lab.all_labs')}</option>
                        {labs.map((lab: any) => (
                           <option key={lab.lab_id} value={lab.lab_id}>
                              {lab.lab_name}
                           </option>
                        ))}
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Date Range Filter */}
                  <div className="relative flex items-center gap-2 rounded-xl border border-light-gray bg-white px-3 py-2 text-xs font-semibold text-secondary shadow-2xs">
                     <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                           setStartDate(e.target.value);
                           setPage(1);
                        }}
                        aria-label={t('common.start_date')}
                        className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110 text-xs font-semibold"
                     />
                     <span className="text-secondary font-bold">-</span>
                     <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                           setEndDate(e.target.value);
                           setPage(1);
                        }}
                        aria-label={t('common.end_date')}
                        className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110 text-xs font-semibold"
                     />
                     {(startDate || endDate) && (
                        <button
                           type="button"
                           onClick={() => {
                              setStartDate('');
                              setEndDate('');
                              setPage(1);
                           }}
                           className="ml-1 font-bold text-red hover:text-red-max cursor-pointer text-xs shrink-0"
                        >
                           {t('common.clear')}
                        </button>
                     )}
                  </div>

                  {/* Reset Filters Button */}
                  {hasActiveFilters && (
                     <button
                        type="button"
                        onClick={resetFilters}
                        className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition cursor-pointer shrink-0 active:scale-95"
                        title={t('common.reset_all_filters')}
                     >
                        <span>{t('common.reset')}</span>
                     </button>
                  )}
               </div>

               {filteredBookings.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('results.common.no_results_match_filter')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t('common.try_clearing_filters')}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-4 py-4">{t('booking.common.booking_id')}</th>
                                 <th className="px-4 py-4">{t('booking.common.table_equipment_lab')}</th>
                                 <th className="px-4 py-4">{t('booking.common.session_date_time')}</th>
                                 <th className="px-4 py-4 text-center">{t('common.status')}</th>
                                 <th className="px-4 py-4 text-center">{t('common.actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {paginatedBookings.map((b) => {
                                 const hasResult = !!b.result;
                                 const hasCompletedSurvey = !!b.survey_response;

                                 return (
                                    <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                       {/* Booking ID */}
                                       <td className="px-4 py-4 align-middle font-mono text-xs whitespace-nowrap">
                                          <button
                                             type="button"
                                             onClick={() => setDetailBooking(b)}
                                             className="text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer text-left pb-0.5"
                                          >
                                             {b.booking_id.slice(0, 8)}...
                                          </button>
                                       </td>

                                       {/* Equipment & Lab */}
                                       <td className="px-4 py-4 align-middle">
                                          <div className="font-semibold text-xs text-primary leading-snug">
                                             {b.equipment?.equipment_name}
                                          </div>
                                          <div className="text-[11px] text-secondary mt-0.5">
                                             {b.equipment?.lab?.lab_name}
                                          </div>
                                       </td>

                                       {/* Session Date & Time */}
                                       <td className="px-4 py-4 align-middle whitespace-nowrap text-xs">
                                          <div className="font-semibold text-primary">{formatDate(b.date)}</div>
                                          <div className="text-[11px] text-secondary mt-0.5">
                                             {new Date(b.start_time).toLocaleTimeString('en-US', {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                hour12: true,
                                             })}{' '}
                                             -{' '}
                                             {new Date(b.end_time).toLocaleTimeString('en-US', {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                hour12: true,
                                             })}
                                          </div>
                                       </td>

                                       {/* Status */}
                                       <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                          {!hasResult ? (
                                             <span className="inline-flex items-center justify-center font-bold bg-light-yellow text-yellow min-w-44 px-4 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
                                                {t('results.result.pending_upload_by_pic')}
                                             </span>
                                          ) : !hasCompletedSurvey ? (
                                             <span className="inline-flex items-center justify-center font-bold bg-light-teal text-teal min-w-44 px-4 py-1.5 leading-none rounded-full text-xs border border-teal/20 whitespace-nowrap">
                                                {t('results.result.survey_required')}
                                             </span>
                                          ) : (
                                             <span className="inline-flex items-center justify-center font-bold bg-light-green text-green min-w-44 px-4 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                                {t('results.result.result_available')}
                                             </span>
                                          )}
                                       </td>

                                       {/* Action */}
                                       <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                          <div className="flex justify-center gap-2.5">
                                             {!hasResult ? (
                                                <button
                                                   disabled
                                                   className="flex items-center justify-center gap-1.5 px-4 font-bold py-2 rounded-lg text-xs bg-light-gray text-secondary cursor-not-allowed shadow-none"
                                                >
                                                   <Lock size={14} />
                                                   <span>{t('results.common.view_result')}</span>
                                                </button>
                                             ) : (
                                                <button
                                                   onClick={() => handleAccessResult(b)}
                                                   className={`flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-lg text-xs transition cursor-pointer shadow-sm text-white ${hasCompletedSurvey
                                                      ? 'bg-teal hover:bg-green'
                                                      : 'bg-primary hover:bg-selected'
                                                      }`}
                                                >
                                                   {hasCompletedSurvey ? (
                                                      <>
                                                         <Eye size={14} />
                                                         <span>{t('results.common.view_result')}</span>
                                                      </>
                                                   ) : (
                                                      <>
                                                         <Lock size={14} />
                                                         <span>{t('results.result.complete_survey_to_view')}</span>
                                                      </>
                                                   )}
                                                </button>
                                             )}
                                          </div>
                                       </td>
                                    </tr>
                                 );
                              })}
                           </tbody>
                        </table>
                     </div>

                     {/* Pagination */}
                     {totalPages > 1 && (
                        <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                           <TablePagination
                              page={page}
                              total={filteredBookings.length}
                              pageSize={PAGE_SIZE}
                              onPageChange={setPage}
                              onPrev={() => setPage((p) => Math.max(p - 1, 1))}
                              onNext={() => setPage((p) => Math.min(p + 1, Math.ceil(filteredBookings.length / PAGE_SIZE)))}
                              className="w-full"
                           />
                        </div>
                     )}
                  </div>
               )}
            </div>
         )}



         {/* Booking Details Modal */}
         <BookingDetailsModal
            booking={detailBooking}
            isOpen={!!detailBooking}
            onClose={() => setDetailBooking(null)}
            isAdmin={true}
         />

         {/* Status Message Modal */}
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
