import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
   Lock,
   Inbox,
   Eye,
   ShieldAlert,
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
} from 'lucide-react';
import { getMyHistory } from '../services/booking';
import { downloadResult, type ResultRow } from '../services/results';
import { getAvailableLabs } from '../services/manage.labs';
import { getActiveQuestions, submitSurvey, type SurveyQuestion } from '../services/surveys';
import { resolveAssetUrl } from '../services/auth.api';
import StatusModal from '../components/StatusModal';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { formatDate, formatDatetime } from '../utils/dateUtils';

const PAGE_SIZE = 10;

export default function Result() {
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
         setSurveyError('Failed to load survey questions. Please try again.');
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
         setError('Failed to load your test results. Please try again.');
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
            setDetailsError(err.response?.data?.message || 'Failed to load result details.');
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
            title: 'Access Blocked',
            message: err.response?.data?.message || 'Unable to access result at this time.',
         });
      }
   };

   const handleDownloadFile = async (fileUrl: string) => {
      try {
         const response = await fetch(resolveAssetUrl(fileUrl));
         if (!response.ok) throw new Error('Network response was not ok');
         const blob = await response.blob();
         const url = window.URL.createObjectURL(blob);
         const link = document.createElement('a');
         link.href = url;
         const filename = fileUrl.split('/').pop() || 'download';
         link.setAttribute('download', filename);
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
         setSurveyError('Please rate all evaluation criteria before submitting.');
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
            title: 'Survey Completed',
            message: 'Thank you for your feedback! You can now access your test results.',
         });

         setSearchParams({}); // Return to list view and clear param
         void loadBookings();
      } catch (err: any) {
         setSurveyError(err.response?.data?.message || 'Failed to submit survey. Please try again.');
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

   const ratingLabels = ['Very Poor', 'Poor', 'Satisfied', 'Good', 'Excellent'];

   if (activeBooking) {
      return (
         <div className="space-y-6">
            <div className="space-y-2">
               {/* Back Navigation */}
               <div className="flex items-center gap-3">
                  <button
                     onClick={() => setSearchParams({})}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title="Back to My Results"
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <div>
                     <h1 className="text-3xl font-bold text-primary">Result & Survey Details</h1>
                  </div>
               </div>

               {/* Tab Navigation */}
               <div className="flex border-b border-light-gray">
                  <button
                     onClick={() => setSearchParams({ bookingId: bookingIdParam!, tab: 'result' })}
                     className={`px-6 py-3 font-bold text-sm border-b-2 transition cursor-pointer ${activeTab === 'result'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                        }`}
                  >
                     Result Info
                  </button>
                  <button
                     onClick={() => setSearchParams({ bookingId: bookingIdParam!, tab: 'survey' })}
                     className={`px-6 py-3 font-bold text-sm border-b-2 transition cursor-pointer flex items-center gap-2 ${activeTab === 'survey'
                        ? 'border-primary text-primary'
                        : 'border-transparent text-secondary hover:text-primary'
                        }`}
                  >
                     Survey Response
                     {activeBooking.survey_response ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-light-green text-green border border-green rounded-full">
                           Submitted
                        </span>
                     ) : (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-light-yellow text-yellow border border-yellow rounded-full">
                           Pending
                        </span>
                     )}
                  </button>
               </div>
            </div>

            {/* Tab Contents */}
            {activeTab === 'result' ? (
               <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left Column: Booking Info */}
                  <div className="lg:col-span-1">
                     <div className="bg-white rounded-2xl p-5 shadow-sm border border-light-gray h-full">
                        <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3">
                           Booking Information
                        </h3>

                        <div className="space-y-4 mt-4 font-semibold">
                           {/* Booking Ref */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Hash className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-2">
                                 <span className="block text-sm text-secondary font-semibold">Booking Ref</span>
                                 <span className="font-bold text-primary block uppercase">{activeBooking.booking_id}</span>
                              </div>
                           </div>

                           {/* Equipment */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Microscope className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-sm text-secondary font-semibold">Equipment</span>
                                 <span className="font-bold text-primary block">{activeBooking.equipment?.equipment_name || 'N/A'}</span>
                              </div>
                           </div>

                           {/* Lab & Location */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <MapPin className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-sm text-secondary font-semibold">Lab & Location</span>
                                 <span className="font-bold text-primary block">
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
                                 <span className="block text-sm text-secondary font-semibold">Session Date</span>
                                 <span className="font-bold text-primary block">{formatDate(activeBooking.date)}</span>
                              </div>
                           </div>

                           {/* Session Time */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Clock className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-sm text-secondary font-semibold">Session Time</span>
                                 <span className="font-bold text-primary block">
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
                                    <span className="block text-sm text-secondary font-semibold">Number of Samples</span>
                                    <span className="font-bold text-primary block">{activeBooking.num_samples}</span>
                                 </div>
                              </div>
                           )}

                           {/* Cost */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <DollarSign className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5">
                                 <span className="block text-sm text-secondary font-semibold">Cost</span>
                                 <span className="font-bold text-primary block">RM {activeBooking.cost}</span>
                              </div>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Right Column: View Result Details */}
                  <div className="lg:col-span-2">
                     <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray h-full flex flex-col">
                        <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-5 shrink-0">
                           Result Submission Details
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
                              <div className="space-y-4 font-semibold">
                                 {/* Result Classification */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <ShieldAlert className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-2">
                                       <span className="block text-sm text-secondary font-semibold">Result Classification</span>
                                       <span className={`inline-block px-3 py-0.5 text-xs font-bold rounded-full ${activeResultDetails.classification === 'NON_ISO' ? 'bg-light-teal text-teal border border-teal' :
                                          activeResultDetails.classification === 'ISO' ? 'bg-light-indigo text-indigo border border-indigo' :
                                             activeResultDetails.classification === 'INDUSTRIAL' ? 'bg-light-orange text-orange border border-orange' :
                                                'bg-slate-100 text-slate-700 border border-slate-300'
                                          }`}>
                                          {activeResultDetails.classification === 'NON_ISO' ? 'NON-ISO' : activeResultDetails.classification}
                                       </span>
                                    </div>
                                 </div>

                                 {/* Result Description */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <NotebookPen className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-1 flex-1 min-w-0">
                                       <span className="block text-sm text-secondary font-semibold">
                                          {activeResultDetails.classification === 'NON_ISO' ? 'Remark' : 'Result Description'}
                                       </span>
                                       <div className="p-3.5 bg-field rounded-lg text-sm font-medium text-primary border border-light-gray max-h-40 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed max-w-full font-semibold">
                                          {activeResultDetails.remark || <span className="italic text-secondary">-</span>}
                                       </div>
                                    </div>
                                 </div>

                                 {/* Uploaded By */}
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <User className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-0.5">
                                       <span className="block text-sm text-secondary font-semibold">Uploaded By</span>
                                       <span className="font-bold text-primary block">
                                          {activeResultDetails.uploader?.full_name || 'Admin'}{' '}
                                          {activeResultDetails.uploader?.email && (
                                             <span className="text-secondary text-sm font-normal">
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
                                    <div className="space-y-0.5">
                                       <span className="block text-sm text-secondary font-semibold">Uploaded At</span>
                                       <span className="font-bold text-primary block">
                                          {formatDatetime(activeResultDetails.submitted_at)}
                                       </span>
                                    </div>
                                 </div>

                                 {/* Uploaded Document (NON-ISO only) */}
                                 {activeResultDetails.classification === 'NON_ISO' && activeResultDetails.file_url ? (
                                    <div className="flex items-start gap-3">
                                       <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                          <FileText className="h-5 w-5 text-secondary" />
                                       </div>
                                       <div className="space-y-1.5 flex-1">
                                          <span className="block text-sm text-secondary font-semibold">Uploaded Document</span>
                                          <div className="flex items-center justify-between p-3 bg-field border border-light-gray rounded-xl">
                                             <div className="flex items-center gap-2 text-teal min-w-0 flex-1">
                                                <FileText size={20} className="shrink-0" />
                                                <span className="text-sm font-bold truncate pr-2">
                                                   {activeResultDetails.file_url.split('/').pop() || 'result_document'}
                                                </span>
                                             </div>
                                             <div className="flex items-center gap-2 shrink-0">
                                                <a
                                                   href={resolveAssetUrl(activeResultDetails.file_url)}
                                                   target="_blank"
                                                   rel="noreferrer"
                                                   className="flex items-center gap-1.5 bg-primary text-white hover:bg-selected px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm cursor-pointer"
                                                >
                                                   <Eye size={14} />
                                                   Preview
                                                </a>
                                                <button
                                                   type="button"
                                                   onClick={() => handleDownloadFile(activeResultDetails.file_url!)}
                                                   className="flex items-center gap-1.5 bg-primary text-white hover:bg-selected px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm cursor-pointer"
                                                >
                                                   <Download size={14} />
                                                   Download
                                                </button>
                                             </div>
                                          </div>
                                       </div>
                                    </div>
                                 ) : null}
                              </div>
                           </div>
                        ) : null}
                     </div>
                  </div>
               </div>
            ) : (
               /* Survey Response Tab */
               <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray space-y-6 animate-in fade-in duration-200">
                  {activeBooking.survey_response ? (() => {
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
                        <div className="space-y-6">
                           <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-light-gray pb-4">
                              <div>
                                 <h3 className="text-lg font-bold text-primary">Customer Feedback Survey</h3>
                                 <p className="text-xs text-secondary font-medium mt-0.5">
                                    Submitted on {formatDatetime(activeBooking.survey_response.submitted_at)}
                                 </p>
                              </div>

                              {/* Rating Scale Legend */}
                              <div className="px-4 py-2.5 bg-slate-50 border border-light-gray rounded-xl flex flex-wrap items-center gap-4 text-[10px] font-bold text-secondary shrink-0">
                                 <span className="text-primary uppercase tracking-wider">Evaluation Scale:</span>
                                 {['Very Poor', 'Poor', 'Satisfied', 'Good', 'Excellent'].map((label, idx) => (
                                    <div key={label} className="flex items-center gap-1">
                                       <span className="h-4 w-4 rounded-full bg-light-gray flex items-center justify-center text-primary font-bold text-[10px]">{idx + 1}</span>
                                       <span>{label}</span>
                                    </div>
                                 ))}
                              </div>
                           </div>

                           {/* Grid of Section Cards */}
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                              {sortedSections.map(([sectionName, answers]: any) => (
                                 <div key={sectionName} className="bg-slate-50/50 border border-light-gray/60 rounded-2xl p-5 shadow-2xs hover:shadow-xs transition flex flex-col justify-between">
                                    <div className="space-y-4">
                                       {/* Section Header */}
                                       <div className="flex items-center justify-between border-b border-light-gray/60 pb-3">
                                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-selected/90 text-white border border-selected">
                                             {sectionName}
                                          </span>
                                          <span className="text-xs font-bold text-secondary">
                                             {answers.length} {answers.length === 1 ? 'Question' : 'Questions'}
                                          </span>
                                       </div>

                                       {/* Questions List */}
                                       <div className="space-y-3 font-semibold">
                                          {answers.map((ans: any) => {
                                             const displayWording = ans.question_text_snapshot || ans.question?.description || 'N/A';
                                             return (
                                                <div key={ans.answer_id} className="flex justify-between items-start gap-4 text-sm border-b border-light-gray/30 pb-3 last:border-0 last:pb-0">
                                                   <span className="text-primary break-words flex-1 leading-relaxed">
                                                      {displayWording}
                                                   </span>
                                                   <div className={`px-2 py-0.5 rounded-lg text-xs font-bold shrink-0 select-none border ${ans.rating >= 4 ? 'bg-light-teal text-teal border-teal/20' :
                                                      ans.rating === 3 ? 'bg-light-orange text-orange border-orange/20' :
                                                         'bg-light-red text-red border-red/20'
                                                      }`}>{ans.rating} / 5</div>
                                                </div>
                                             );
                                          })}
                                       </div>
                                    </div>
                                 </div>
                              ))}
                           </div>

                           {/* Comments */}
                           <div className="space-y-2 w-full border-t border-light-gray pt-5 mt-2">
                              <h4 className="text-sm font-bold text-primary">Additional Comments / Suggestions</h4>
                              <div className="rounded-2xl border border-light-gray bg-slate-50/80 p-4 text-sm font-medium leading-relaxed text-primary whitespace-pre-wrap shadow-sm max-h-48 overflow-y-auto break-words max-w-full">
                                 {activeBooking.survey_response.comment?.trim() || (
                                    <span className="italic text-secondary">No comments or suggestions provided.</span>
                                 )}
                              </div>
                           </div>
                        </div>
                     );
                  })() : (
                     /* EMPTY STATE FOR SURVEY */
                     <div className="flex flex-col items-center justify-center text-center p-12 py-20">
                        <Inbox size={48} className="text-secondary opacity-40 mb-4" />
                        <h4 className="text-lg font-bold text-primary">No Survey Feedback Submitted</h4>
                        <p className="text-sm text-secondary font-medium mt-1 max-w-md">
                           No feedback has been submitted for this booking.
                        </p>
                     </div>
                  )}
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
                  title="Back to My Results"
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">Customer Survey Form</h1>
               </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray space-y-6">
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

               {surveyError && (
                  <div className="flex items-center gap-2 p-3 bg-red/10 border border-red/20 text-red text-sm font-semibold rounded-xl animate-shake animate-duration-300">
                     <ShieldAlert size={18} />
                     <span>{surveyError}</span>
                  </div>
               )}

               {/* Meta Details */}
               <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 p-4 bg-slate-50 border border-light-gray rounded-xl">
                  {/* Date */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-medium text-secondary block whitespace-nowrap">
                        Booking Date:
                     </span>
                     <span className="text-sm font-medium text-primary block">
                        {formatDate(surveyBooking.date)}
                     </span>
                  </div>

                  {/* Booking Ref */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-medium text-secondary block whitespace-nowrap">
                        Booking Ref:
                     </span>
                     <span className="text-sm font-medium text-primary block break-all">
                        {surveyBooking.booking_id.toUpperCase()}
                     </span>
                  </div>

                  {/* Lab & Location */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-medium text-secondary block whitespace-nowrap">
                        Lab & Location:
                     </span>
                     <span className="text-sm font-medium text-primary block break-words">
                        {surveyBooking.equipment?.lab?.lab_name || 'N/A'}
                        {surveyBooking.equipment?.lab?.location ? ` @ ${surveyBooking.equipment.lab.location}` : ''}
                     </span>
                  </div>

                  {/* Equipment */}
                  <div className="space-y-0.5 min-w-0">
                     <span className="text-xs font-medium text-secondary block whitespace-nowrap">
                        Equipment:
                     </span>
                     <span className="text-sm font-medium text-primary block break-words">
                        {surveyBooking.equipment?.equipment_name || 'N/A'}
                     </span>
                  </div>
               </div>

               {/* Evaluation Scale Legend */}
               <div className="p-3 bg-slate-50 border border-light-gray rounded-xl">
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
                                 <h4 className="text-sm font-black text-primary uppercase border-b border-light-gray pb-1.5 tracking-wider">
                                    {sec === 'OVERALL' ? '4. OVERALL SERVICE SATISFACTORY' : (standardSurveySections.includes(sec) ? `${standardSurveySections.indexOf(sec) + 1}. ${sec}` : sec)}
                                 </h4>

                                 <div className="space-y-3">
                                    {secQuestions.map((q, idx) => (
                                       <div
                                          key={q.question_id}
                                          className="p-3.5 bg-slate-50/50 border border-light-gray/60 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                       >
                                          <span className="text-sm font-semibold text-primary max-w-md">
                                             {String.fromCharCode(97 + idx)}. {q.description}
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
                        <div className="space-y-1.5">
                           <label className="text-sm font-bold text-primary">Comment</label>
                           <textarea
                              rows={3}
                              value={surveyComment}
                              onChange={(e) => setSurveyComment(e.target.value)}
                              placeholder="Please add any feedback or suggestions..."
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-2.5 text-primary text-sm focus:border-primary focus:outline-none font-medium resize-none"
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
                           Cancel
                        </button>
                        <button
                           type="submit"
                           disabled={surveySubmitting || surveyQuestionsLoading}
                           className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                        >
                           {surveySubmitting ? 'Submitting...' : 'Submit Evaluation'}
                        </button>
                     </div>
                  </form>
               )}
            </div>
         </div>
      );
   }

   return (
      <div className="space-y-6">
         {/* Page Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">My Results</h1>
            <p className="mt-1.5 text-secondary">
               Results will be available once they are uploaded by lab administrator. Please complete the survey to access your result.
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
                  Try Again
               </button>
            </div>
         ) : bookings.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-sm border border-light-gray">
               <Inbox size={48} className="mb-4 opacity-40 text-primary" />
               <p className="text-lg font-bold text-primary">No results available</p>
               <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                  You do not have any completed bookings with testing services. Once a booking is completed, results will appear here.
               </p>
            </div>
         ) : (
            <div className="space-y-6">
               {/* Filter Options */}
               <div className="bg-white p-6 rounded-2xl shadow-sm border border-light-gray flex flex-wrap items-center gap-4 w-full">
                  {/* Search Bar */}
                  <div className="relative min-w-[240px] flex-[1.5] flex">
                     <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                        <Search size={18} />
                     </span>
                     <input
                        type="text"
                        placeholder="Search by Booking Ref, Equipment, Lab"
                        value={searchQuery}
                        onChange={(e) => {
                           setSearchQuery(e.target.value);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-10 pr-4 py-2.5 text-primary text-sm focus:border-primary focus:outline-none transition"
                     />
                  </div>

                  {/* Status Filter */}
                  <div className="relative flex-1 min-w-[150px] flex">
                     <select
                        value={filterStatus}
                        onChange={(e) => {
                           setFilterStatus(e.target.value);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-4 pr-10 py-2.5 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">All Status</option>
                        <option value="PENDING">Pending Upload By PIC</option>
                        <option value="SURVEY_REQUIRED">Survey Required</option>
                        <option value="AVAILABLE">Result Available</option>
                     </select>
                     <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={16} />
                     </span>
                  </div>

                  {/* Lab Filter */}
                  <div className="relative flex-1 min-w-[150px] flex">
                     <select
                        value={selectedLab}
                        onChange={(e) => {
                           setSelectedLab(e.target.value);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-4 pr-10 py-2.5 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">All Lab</option>
                        {labs.map((lab: any) => (
                           <option key={lab.lab_id} value={lab.lab_id}>
                              {lab.lab_name}
                           </option>
                        ))}
                     </select>
                     <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={16} />
                     </span>
                  </div>

                  {/* Date Range Filter */}
                  <div className="flex-grow flex-1 min-w-[280px] flex items-center justify-center gap-2 rounded-xl border border-light-gray bg-white px-4 py-2.5 text-sm text-secondary shadow-xs font-semibold">
                     <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                           setStartDate(e.target.value);
                           setPage(1);
                        }}
                        className="bg-transparent outline-none text-primary focus:text-primary transition cursor-default [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-125"
                     />
                     <span className="text-secondary font-bold">-</span>
                     <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                           setEndDate(e.target.value);
                           setPage(1);
                        }}
                        className="bg-transparent outline-none text-primary focus:text-primary transition cursor-default [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-125"
                     />
                     {(startDate || endDate) && (
                        <button
                           type="button"
                           onClick={() => {
                              setStartDate('');
                              setEndDate('');
                              setPage(1);
                           }}
                           className="ml-2 font-bold text-red hover:text-red-max cursor-pointer text-xs shrink-0"
                        >
                           Clear
                        </button>
                     )}
                  </div>

                  {/* Reset Button */}
                  <button
                     type="button"
                     onClick={() => {
                        setSearchQuery('');
                        setFilterStatus('ALL');
                        setSelectedLab('ALL');
                        setStartDate('');
                        setEndDate('');
                        setPage(1);
                     }}
                     className="px-6 py-2.5 bg-primary hover:bg-selected text-white font-bold rounded-xl transition cursor-pointer text-sm shadow-xs shrink-0 select-none"
                  >
                     Reset
                  </button>
               </div>

               {filteredBookings.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-sm border border-light-gray">
                     <Search size={48} className="mb-4 opacity-40 text-primary animate-pulse" />
                     <p className="text-lg font-bold text-primary">No matching results found</p>
                     <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                        No results fit your search parameters. Try adjusting or clearing your filters.
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-slate-50 border-b border-light-gray text-sm font-bold text-secondary">
                                 <th className="px-6 py-4">Booking Ref</th>
                                 <th className="px-6 py-4">Equipment & Lab</th>
                                 <th className="px-6 py-4">Session Date & Time</th>
                                 <th className="px-6 py-4">Status</th>
                                 <th className="px-6 py-4 text-center">Action</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray text-primary">
                              {paginatedBookings.map((b) => {
                                 const hasResult = !!b.result;
                                 const hasCompletedSurvey = !!b.survey_response;

                                 return (
                                    <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                       {/* Booking Ref */}
                                       <td className="px-6 py-4 font-mono text-sm whitespace-nowrap text-primary">
                                          {b.booking_id.substring(0, 8).toUpperCase()}...
                                       </td>

                                       {/* Equipment & Lab */}
                                       <td className="px-6 py-4">
                                          <div className="font-semibold text-primary">{b.equipment?.equipment_name}</div>
                                          <div className="text-xs text-secondary mt-0.5">
                                             {b.equipment?.lab?.lab_name}
                                          </div>
                                       </td>

                                       {/* Session Date & Time */}
                                       <td className="px-6 py-4">
                                          <div className="font-semibold text-primary">{formatDate(b.date)}</div>
                                          <div className="text-xs text-secondary mt-0.5">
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
                                       <td className="px-6 py-4">
                                          {!hasResult ? (
                                             <span className="inline-flex items-center justify-center w-48 rounded-full border py-1 text-xs font-bold uppercase bg-light-yellow text-yellow border-yellow">
                                                PENDING UPLOAD BY PIC
                                             </span>
                                          ) : !hasCompletedSurvey ? (
                                             <span className="inline-flex items-center justify-center w-48 rounded-full border py-1 text-xs font-bold uppercase bg-light-teal text-teal border-teal">
                                                SURVEY REQUIRED
                                             </span>
                                          ) : (
                                             <span className="inline-flex items-center justify-center w-48 rounded-full border py-1 text-xs font-bold uppercase bg-light-green text-green border-green">
                                                RESULT AVAILABLE
                                             </span>
                                          )}
                                       </td>

                                       {/* Action */}
                                       <td className="px-6 py-4 text-center">
                                          {!hasResult ? (
                                             <button
                                                disabled
                                                className="flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-xl text-xs bg-light-gray text-secondary cursor-not-allowed shadow-none mx-auto"
                                             >
                                                <Lock size={14} />
                                                View Result
                                             </button>
                                          ) : (
                                             <button
                                                onClick={() => handleAccessResult(b)}
                                                className={`flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-xl text-xs transition cursor-pointer shadow-xs mx-auto ${hasCompletedSurvey
                                                   ? 'bg-teal text-white hover:bg-green'
                                                   : 'bg-primary text-white hover:bg-selected'
                                                   }`}
                                             >
                                                {hasCompletedSurvey ? (
                                                   <>
                                                      <Eye size={14} />
                                                      View Result
                                                   </>
                                                ) : (
                                                   <>
                                                      <Lock size={14} />
                                                      Complete Survey to View
                                                   </>
                                                )}
                                             </button>
                                          )}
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
