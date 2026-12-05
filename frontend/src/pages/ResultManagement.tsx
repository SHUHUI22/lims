import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Search,
   FileUp,
   Eye,
   Trash2,
   ShieldAlert,
   CheckCircle,
   Clock,
   Inbox,
   FileSpreadsheet,
   ChevronDown,
   ChevronLeft,
   User,
   FileText,
   Download,
   Calendar,
   DollarSign,
   AlertCircle,
   AlertTriangle,
   Hash,
   MapPin,
   Microscope,
   TestTubeDiagonal,
   NotebookPen,
   ClipboardCheck,
   Paperclip,
   ExternalLink,
   X,
} from 'lucide-react';

import { getUser } from '../services/auth.storage';
import {
   getAdminCompletedBookings,
   deleteResult,
   uploadResult,
   type ResultClassification,
} from '../services/results';
import { getAvailableLabs, type LaboratorySummary } from '../services/manage.labs';
import { resolveAssetUrl } from '../services/auth.api';
import { parseEvidenceFile } from '../services/star';
import ConfirmModal from '../components/ConfirmModal';
import StatusModal from '../components/StatusModal';
import BookingDetailsModal from '../components/BookingDetailsModal';
import ImagePreviewModal from '../components/ImagePreviewModal';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import { getApiErrorMessage } from '../utils/apiMessage';

const PAGE_SIZE = 10;

export default function ResultManagement() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const user = getUser();
   const isSuperAdmin = user?.role === 'SUPER_ADMIN';
   const isLabAdmin = user?.role === 'LAB_ADMIN';

   // Data States
   const [bookings, setBookings] = useState<any[]>([]);
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');

   // Filter States
   const [searchQuery, setSearchQuery] = useState('');
   const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'UPLOADED'>('ALL');
   const [filterClassification, setFilterClassification] = useState<'ALL' | 'NON_ISO' | 'ISO' | 'INDUSTRIAL'>('ALL');
   const [filterSurveyStatus, setFilterSurveyStatus] = useState<'ALL' | 'COMPLETED' | 'NOT_COMPLETED'>('ALL');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');
   const [selectedLab, setSelectedLab] = useState('ALL');

   // Option 1:
   // Super Admin: always show if labs exist
   // Lab Admin: hide if 1 lab, show if 2 or more labs
   const showLabFilter = isSuperAdmin || (isLabAdmin && labs.length >= 2);

   const hasActiveFilters =
      Boolean(searchQuery.trim()) ||
      filterStatus !== 'ALL' ||
      filterClassification !== 'ALL' ||
      filterSurveyStatus !== 'ALL' ||
      (showLabFilter && selectedLab !== 'ALL') ||
      Boolean(startDate) ||
      Boolean(endDate);

   const resetFilters = () => {
      setSearchQuery('');
      setFilterStatus('ALL');
      setFilterClassification('ALL');
      setFilterSurveyStatus('ALL');
      setSelectedLab('ALL');
      setStartDate('');
      setEndDate('');
      setPage(1);
   };

   // Pagination State
   const [page, setPage] = useState(1);

   // Modal & View States
   const [deleteResultId, setDeleteResultId] = useState<string | null>(null);
   const [actionLoading, setActionLoading] = useState(false);

   const [searchParams, setSearchParams] = useSearchParams();
   const bookingIdParam = searchParams.get('bookingId');
   const tabParam = searchParams.get('tab') as 'result' | 'survey' | null;

   // New state variables for inline 2-tab view
   const [activeBooking, setActiveBooking] = useState<any | null>(null);
   const activeTab = tabParam || 'result';

   useEffect(() => {
      if (bookings.length > 0) {
         if (bookingIdParam) {
            const found = bookings.find(b => b.booking_id === bookingIdParam);
            if (found) {
               setActiveBooking(found);
            } else {
               setActiveBooking(null);
            }
         } else {
            setActiveBooking(null);
         }
      }
   }, [bookingIdParam, bookings]);

   // Form states for inline upload
   const [uploadClassification, setUploadClassification] = useState<ResultClassification>('NON_ISO');
   const [uploadFile, setUploadFile] = useState<File | null>(null);
   const [uploadRemark, setUploadRemark] = useState('');
   const [uploadError, setUploadError] = useState('');
   const [uploadLoading, setUploadLoading] = useState(false);
   const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

   const handleOpenFile = (file: File) => {
      if (file.type.startsWith('image/')) {
         const url = URL.createObjectURL(file);
         setPreviewImage({ src: url, title: file.name });
      } else {
         const url = URL.createObjectURL(file);
         window.open(url, '_blank');
      }
   };

   const handleOpenInNewTab = (file: File) => {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank');
   };

   const [detailBooking, setDetailBooking] = useState<any | null>(null);
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   const loadData = async () => {
      setLoading(true);
      setError('');
      try {
         const response = await getAdminCompletedBookings();
         setBookings(response.data);

         if (isSuperAdmin) {
            const labsResponse = await getAvailableLabs();
            setLabs(labsResponse.data);
         }
      } catch (err: any) {
         setError(t('results.management.failed_load_admin_results'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void loadData();
   }, []);

   const handleDeleteConfirm = async () => {
      if (!deleteResultId) return;
      setActionLoading(true);
      try {
         await deleteResult(deleteResultId);
         setDeleteResultId(null);
         setSearchParams({}); // Return to list view
         setStatusModal({
            open: true,
            type: 'success',
            title: t('common.delete_successful'),
            message: t('results.management.delete_success_msg'),
         });
         void loadData();
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('common.delete_failed'),
            message: getApiErrorMessage(t, err, 'results.management.failed_delete_result'),
         });
      } finally {
         setActionLoading(false);
      }
   };

   const handleUploadSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setUploadError('');

      if (!activeBooking) return;

      // Validation fallback (native browser form validation handles required fields)
      if (uploadClassification === 'NON_ISO' && !uploadFile) {
         return;
      }

      if ((uploadClassification === 'ISO' || uploadClassification === 'INDUSTRIAL') && !uploadRemark.trim()) {
         return;
      }

      setUploadLoading(true);
      try {
         const formData = new FormData();
         formData.append('booking_id', activeBooking.booking_id);
         formData.append('classification', uploadClassification);
         if (uploadClassification === 'NON_ISO' && uploadFile) {
            formData.append('file', uploadFile);
         }
         if (uploadRemark.trim()) {
            formData.append('remark', uploadRemark);
         }

         await uploadResult(formData);

         setUploadFile(null);
         setUploadRemark('');
         setSearchParams({}); // Return to list view

         setStatusModal({
            open: true,
            type: 'success',
            title: t('results.management.upload_successful'),
            message: t('results.management.upload_success_msg'),
         });
         void loadData();
      } catch (err: any) {
         setUploadError(getApiErrorMessage(t, err, 'results.management.failed_upload_result'));
      } finally {
         setUploadLoading(false);
      }
   };

   // Filtering logic for stats cards (Lab and Date Range only)
   const cardBookings = bookings.filter((b) => {
      // 1. Lab Filter
      if (showLabFilter && selectedLab !== 'ALL') {
         if (b.equipment?.lab_id !== selectedLab) return false;
      }

      // 2. Date Range Filter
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

   // Filtering logic for table rows (Search, Status, Classification, Lab, and Date Range)
   const filteredBookings = bookings.filter((b) => {
      // 1. Search Query Filter (Booking ID, User Name, Email, Equipment Name, Lab Name)
      if (searchQuery.trim()) {
         const query = searchQuery.toLowerCase();
         const matchRef = b.booking_id.toLowerCase().includes(query);
         const matchUser =
            b.user?.full_name?.toLowerCase().includes(query) ||
            b.user?.email?.toLowerCase().includes(query);
         const matchEquip =
            b.equipment?.equipment_name?.toLowerCase().includes(query) ||
            b.equipment?.lab?.lab_name?.toLowerCase().includes(query);

         if (!matchRef && !matchUser && !matchEquip) return false;
      }

      // 2. Status Filter
      if (filterStatus === 'PENDING' && b.result) return false;
      if (filterStatus === 'UPLOADED' && !b.result) return false;

      // 3. Survey Status Filter
      if (filterSurveyStatus === 'COMPLETED' && !b.survey_response) return false;
      if (filterSurveyStatus === 'NOT_COMPLETED' && b.survey_response) return false;

      // 4. Classification Filter
      if (filterClassification !== 'ALL') {
         if (!b.result || b.result.classification !== filterClassification) return false;
      }

      // 4. Lab Filter
      if (showLabFilter && selectedLab !== 'ALL') {
         if (b.equipment?.lab_id !== selectedLab) return false;
      }

      // 5. Date Range Filter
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

   // Summary Stats Cards calculated from Lab & Date filtered results
   const totalCompleted = cardBookings.length;
   const pendingUpload = cardBookings.filter((b) => !b.result).length;
   const uploadedCount = cardBookings.filter((b) => b.result).length;

   // Pagination
   const totalPages = Math.ceil(filteredBookings.length / PAGE_SIZE);
   const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   const getClassificationBadge = (classification?: string) => {
      if (!classification) return <span className="text-secondary">-</span>;
      switch (classification) {
         case 'NON_ISO':
            return (
               <span className="inline-flex items-center justify-center font-bold bg-light-teal text-teal w-28 py-1.5 leading-none rounded-full text-xs border border-teal/20 whitespace-nowrap">
                  {t('results.common.non_iso')}
               </span>
            );
         case 'ISO':
            return (
               <span className="inline-flex items-center justify-center font-bold bg-light-indigo text-indigo w-28 py-1.5 leading-none rounded-full text-xs border border-indigo/20 whitespace-nowrap">
                  {t('results.common.iso')}
               </span>
            );
         case 'INDUSTRIAL':
            return (
               <span className="inline-flex items-center justify-center font-bold bg-light-orange text-orange w-28 py-1.5 leading-none rounded-full text-xs border border-orange/20 whitespace-nowrap">
                  {t('results.common.industrial')}
               </span>
            );
         default:
            return (
               <span className="inline-flex items-center justify-center font-bold bg-slate-100 text-slate-700 w-28 py-1.5 leading-none rounded-full text-xs border border-slate-200 whitespace-nowrap">
                  {classification}
               </span>
            );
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

   return (
      <div className="space-y-4 flex-1 flex flex-col">
         {activeBooking ? (
            /* INLINE 2-TAB DETAIL & UPLOAD VIEW */
            <div className="space-y-6">
               <div className="space-y-4">
                  {/* Back Navigation */}
                  <div className="flex items-center gap-3">
                     <button
                        onClick={() => setSearchParams({})}
                        className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                        title={t('results.management.back_to_list')}
                     >
                        <ChevronLeft size={20} />
                     </button>
                     <div>
                        <h1 className="text-3xl font-bold text-primary">
                           {!activeBooking.result ? t('results.management.upload_result') : t('results.common.result_survey_details')}
                        </h1>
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
                                 {t('common.status_completed')}
                              </span>
                           ) : (
                              <span className="inline-flex items-center justify-center font-bold bg-light-yellow text-yellow px-2.5 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
                                 {t('results.management.not_completed')}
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

                              {/* User */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <User className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5">
                                    <span className="block text-xs text-secondary font-semibold">{t('common.user')}</span>
                                    <span className="text-sm font-bold text-primary block">
                                       {activeBooking.user?.full_name || 'N/A'}{' '}
                                       {activeBooking.user?.email && (
                                          <span className="text-secondary text-xs font-normal">
                                             ({activeBooking.user.email})
                                          </span>
                                       )}
                                    </span>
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

                     {/* Right Column: Upload Form / View Result Details */}
                     <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray h-full flex flex-col">
                           <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-5 shrink-0">
                              {!activeBooking.result ? t('results.management.upload_result_submission') : t('results.common.result_submission_details')}
                           </h3>

                           {!activeBooking.result ? (
                              /* UPLOAD RESULT FORM */
                              <form onSubmit={handleUploadSubmit} className="space-y-5 flex-1 flex flex-col justify-between">
                                 <div className="space-y-4">
                                    {uploadError && (
                                       <div className="flex items-center gap-2 p-3 bg-red/10 border border-red/20 text-red text-sm font-semibold rounded-xl animate-shake">
                                          <AlertCircle size={18} />
                                          <span>{uploadError}</span>
                                       </div>
                                    )}

                                    {/* Classification Selection */}
                                    <div className="space-y-2">
                                       <label className="text-xs text-secondary font-semibold flex items-center gap-1">
                                          <span>{t('results.common.result_classification')}</span>
                                          <span className="text-red">*</span>
                                       </label>
                                       <div className="relative flex">
                                          <select
                                             required
                                             value={uploadClassification}
                                             onChange={(e) => {
                                                setUploadClassification(e.target.value as any);
                                                setUploadFile(null);
                                                setUploadError('');
                                             }}
                                             className="w-full rounded-lg border border-light-gray bg-white pl-4 pr-10 py-2.5 text-sm text-primary focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                                          >
                                             <option value="NON_ISO">{t('results.common.non_iso')}</option>
                                             <option value="ISO">{t('results.common.iso')}</option>
                                             <option value="INDUSTRIAL">{t('results.common.industrial')}</option>
                                          </select>
                                          <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                             <ChevronDown size={16} />
                                          </span>
                                       </div>
                                    </div>

                                    {/* File Input (Only for NON-ISO) */}
                                    {uploadClassification === 'NON_ISO' ? (
                                       <div className="space-y-2">
                                          <label className="text-xs text-secondary font-semibold flex items-center gap-1">
                                             <span>{t('results.management.result_file')}</span>
                                             <span className="text-red">*</span>
                                          </label>
                                          {uploadFile ? (
                                             <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-3 py-2.5 text-xs text-primary transition shadow-2xs">
                                                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                                   <Paperclip size={13} className="shrink-0 text-primary" />
                                                   <button
                                                      type="button"
                                                      onClick={() => handleOpenFile(uploadFile)}
                                                      className="font-medium truncate hover:underline hover:text-selected text-xs text-left block min-w-0 flex-1 cursor-pointer text-primary"
                                                      title={uploadFile.name}
                                                   >
                                                      {uploadFile.name}
                                                   </button>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                   <button
                                                      type="button"
                                                      onClick={() => handleOpenInNewTab(uploadFile)}
                                                      className="text-secondary/70 hover:text-primary transition p-1 rounded hover:bg-light-gray/60 cursor-pointer"
                                                      title={t('common.open_file_new_tab')}
                                                   >
                                                      <ExternalLink size={13} />
                                                   </button>
                                                   <button
                                                      type="button"
                                                      onClick={() => setUploadFile(null)}
                                                      className="text-secondary/70 hover:text-red transition p-1 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                                                      title={t('common.remove_file')}
                                                   >
                                                      <X size={13} />
                                                   </button>
                                                </div>
                                             </div>
                                          ) : (
                                             <div className="border-2 border-dashed border-light-gray rounded-xl px-4 py-5 flex items-center justify-center gap-2.5 hover:border-primary transition relative bg-slate-50/50 cursor-pointer group">
                                                <FileUp size={20} className="text-secondary group-hover:text-primary transition-colors shrink-0" />
                                                <span className="text-sm font-semibold text-secondary group-hover:text-primary transition-colors truncate">
                                                   {t('common.select_or_drop_file')}
                                                </span>
                                                <input
                                                   type="file"
                                                   required={uploadClassification === 'NON_ISO'}
                                                   className="absolute inset-0 opacity-0 cursor-pointer"
                                                   onChange={(e) => {
                                                      if (e.target.files && e.target.files.length > 0) {
                                                         setUploadFile(e.target.files[0]);
                                                         setUploadError('');
                                                         e.target.value = '';
                                                      }
                                                   }}
                                                />
                                             </div>
                                          )}
                                       </div>
                                    ) : (
                                       <div className="flex items-start gap-2.5 p-3.5 bg-light-yellow/30 border border-yellow/30 rounded-xl text-xs leading-relaxed text-amber-900">
                                          <AlertTriangle size={16} className="text-yellow shrink-0 mt-0.5" />
                                          <p className="font-medium leading-relaxed text-xs text-amber-900">
                                             {t('results.management.confidential_upload_notice')}
                                          </p>
                                       </div>
                                    )}

                                    {/* Remark Textarea */}
                                    <div className="space-y-2">
                                       <label className="text-xs text-secondary font-semibold flex items-center gap-1">
                                          <span>
                                             {uploadClassification === 'NON_ISO' ? t('results.management.remark_optional') : t('results.management.remark_result_description')}
                                          </span>
                                          {uploadClassification !== 'NON_ISO' && <span className="text-red">*</span>}
                                       </label>
                                       <textarea
                                          rows={6}
                                          required={uploadClassification !== 'NON_ISO'}
                                          value={uploadRemark}
                                          onChange={(e) => setUploadRemark(e.target.value)}
                                          placeholder={
                                             uploadClassification === 'NON_ISO'
                                                ? t('results.management.remark_placeholder_non_iso')
                                                : t('results.management.remark_placeholder_confidential')
                                          }
                                          className="w-full rounded-lg border border-light-gray bg-white px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none transition font-medium resize-none thin-scrollbar overflow-y-auto placeholder:text-secondary/60"
                                       />
                                    </div>
                                 </div>

                                 <div className="flex gap-3 pt-6 border-t border-light-gray mt-6 shrink-0">
                                    <button
                                       type="button"
                                       onClick={() => setSearchParams({})}
                                       disabled={uploadLoading}
                                       className="flex-1 py-3 border border-light-gray text-secondary hover:text-primary hover:bg-slate-50 font-bold rounded-xl text-sm transition cursor-pointer"
                                    >
                                       {t('common.cancel')}
                                    </button>
                                    <button
                                       type="submit"
                                       disabled={uploadLoading}
                                       className="flex-1 py-3 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50"
                                    >
                                       {uploadLoading ? t('common.submitting') : t('results.management.submit_result')}
                                    </button>
                                 </div>
                              </form>
                           ) : (
                              /* VIEW RESULT DETAILS */
                              <div className="space-y-6 flex-1 flex flex-col justify-between">
                                 <div className="space-y-4">
                                    {/* Result Classification */}
                                    <div className="flex items-start gap-3">
                                       <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                          <ShieldAlert className="h-5 w-5 text-secondary" />
                                       </div>
                                       <div className="space-y-2">
                                          <span className="block text-xs text-secondary font-semibold">{t('results.common.result_classification')}</span>
                                          <span className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${activeBooking.result.classification === 'NON_ISO'
                                             ? 'bg-light-teal text-teal border-teal/20'
                                             : activeBooking.result.classification === 'ISO'
                                                ? 'bg-light-indigo text-indigo border-indigo/20'
                                                : activeBooking.result.classification === 'INDUSTRIAL'
                                                   ? 'bg-light-orange text-orange border-orange/20'
                                                   : 'bg-slate-100 text-slate-700 border-slate-200'
                                             }`}>
                                             {activeBooking.result.classification === 'NON_ISO' ? t('results.common.non_iso') : activeBooking.result.classification === 'INDUSTRIAL' ? t('results.common.industrial') : activeBooking.result.classification}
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
                                             {activeBooking.result.classification === 'NON_ISO' ? t('common.remark') : t('results.common.result_description')}
                                          </span>
                                          <div className="p-3.5 bg-field/60 border border-slate-200/80 rounded-xl shadow-2xs text-sm font-medium text-primary h-[110px] overflow-y-auto thin-scrollbar whitespace-pre-wrap break-words max-w-full">
                                             {activeBooking.result.remark || <span className="text-xs text-secondary/40 font-medium">—</span>}
                                          </div>
                                       </div>
                                    </div>

                                    {/* Uploaded By */}
                                    <div className="flex items-start gap-3">
                                       <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                          <User className="h-5 w-5 text-secondary" />
                                       </div>
                                       <div className="space-y-2">
                                          <span className="block text-xs text-secondary font-semibold">{t('results.common.uploaded_by')}</span>
                                          <span className="text-sm font-bold text-primary block">
                                             {activeBooking.result.uploader?.full_name || 'Admin'}{' '}
                                             {activeBooking.result.uploader?.email && (
                                                <span className="text-secondary text-xs font-normal">
                                                   ({activeBooking.result.uploader.email})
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
                                             {formatDatetime(activeBooking.result.submitted_at)}
                                          </span>
                                       </div>
                                    </div>

                                    {/* Uploaded Document (NON-ISO only) */}
                                    {activeBooking.result.classification === 'NON_ISO' && activeBooking.result.file_url ? (() => {
                                       const doc = parseEvidenceFile(activeBooking.result.file_url);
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

                                 <div className="flex gap-3 pt-6 border-t border-light-gray mt-6 shrink-0">
                                    <button
                                       onClick={() => {
                                          setDeleteResultId(activeBooking.result.result_id);
                                       }}
                                       className="flex-1 py-3 bg-red text-white hover:bg-red-max font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm flex items-center justify-center gap-2"
                                    >
                                       <Trash2 size={16} />
                                       {t('results.management.delete_result_submission')}
                                    </button>
                                 </div>
                              </div>
                           )}
                        </div>
                     </div>
                  </div>
               ) : activeBooking.survey_response ? (
                  /* 2nd Tab Content: Survey Response */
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
                                 {[
                                    t('results.survey.scale_very_poor'),
                                    t('results.survey.scale_poor'),
                                    t('results.survey.scale_satisfied'),
                                    t('results.survey.scale_good'),
                                    t('results.survey.scale_excellent'),
                                 ].map((label, idx) => (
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
                        {t('results.management.no_survey_feedback_admin_desc')}
                     </p>
                  </div>
               )}
            </div>
         ) : (
            <>
               {/* Page Header */}
               <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                     <h1 className="text-3xl font-bold text-primary">{t('nav.result_management')}</h1>
                     <p className="mt-1.5 text-secondary">
                        {t('results.management.result_management_subtitle')}
                     </p>
                  </div>

                  {/* Manage Survey Questions Button (Super Admin only) */}
                  {isSuperAdmin && (
                     <button
                        onClick={() => navigate('/result-management/surveys')}
                        className="flex items-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer"
                     >
                        <FileSpreadsheet size={18} />
                        {t('results.management.manage_survey_questions')}
                     </button>
                  )}
               </div>

               {/* Summary Cards */}
               <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Total Completed */}
                  <div className="bg-white px-5 py-3.5 rounded-2xl border border-light-gray shadow-2xs flex items-center gap-3.5 hover:shadow-xs transition">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <CheckCircle size={20} />
                     </div>
                     <div className="min-w-0">
                        <p className="text-xs font-semibold text-secondary leading-normal pb-0.5 truncate">{t('results.management.total_completed_bookings')}</p>
                        <h3 className="text-2xl font-black text-primary leading-none mt-0.5">{totalCompleted}</h3>
                     </div>
                  </div>

                  {/* Pending Upload */}
                  <div className="bg-white px-5 py-3.5 rounded-2xl border border-light-gray shadow-2xs flex items-center gap-3.5 hover:shadow-xs transition">
                     <div className="h-10 w-10 rounded-xl bg-light-yellow text-yellow border border-yellow/20 flex items-center justify-center shrink-0">
                        <Clock size={20} />
                     </div>
                     <div className="min-w-0">
                        <p className="text-xs font-semibold text-secondary leading-normal pb-0.5 truncate">{t('results.management.pending_upload')}</p>
                        <h3 className="text-2xl font-black text-primary leading-none mt-0.5">{pendingUpload}</h3>
                     </div>
                  </div>

                  {/* Uploaded */}
                  <div className="bg-white px-5 py-3.5 rounded-2xl border border-light-gray shadow-2xs flex items-center gap-3.5 hover:shadow-xs transition">
                     <div className="h-10 w-10 rounded-xl bg-light-green text-green border border-green/20 flex items-center justify-center shrink-0">
                        <FileUp size={20} />
                     </div>
                     <div className="min-w-0">
                        <p className="text-xs font-semibold text-secondary leading-normal pb-0.5 truncate">{t('results.management.uploaded')}</p>
                        <h3 className="text-2xl font-black text-primary leading-none mt-0.5">{uploadedCount}</h3>
                     </div>
                  </div>
               </div>

               {/* Filter Section (Assign Approver style) */}
               <div className="bg-white rounded-2xl border border-light-gray p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  {/* Search Input */}
                  <div className="relative flex-1 min-w-[240px]">
                     <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                           setSearchQuery(e.target.value);
                           setPage(1);
                        }}
                        placeholder={t('results.management.search_admin_placeholder')}
                        className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                     />
                     <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                     />
                  </div>

                  {/* Classification Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={filterClassification}
                        onChange={(e) => {
                           setFilterClassification(e.target.value as any);
                           setPage(1);
                        }}
                        aria-label={t('results.management.filter_by_classification')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('results.management.all_classification')}</option>
                        <option value="NON_ISO">{t('results.common.non_iso')}</option>
                        <option value="ISO">{t('results.common.iso')}</option>
                        <option value="INDUSTRIAL">{t('results.common.industrial')}</option>
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Status Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={filterStatus}
                        onChange={(e) => {
                           setFilterStatus(e.target.value as any);
                           setPage(1);
                        }}
                        aria-label={t('results.management.filter_by_result_status')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('results.management.all_result_status')}</option>
                        <option value="PENDING">{t('results.management.pending_upload')}</option>
                        <option value="UPLOADED">{t('results.management.uploaded')}</option>
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Survey Status Dropdown Filter */}
                  <div className="relative">
                     <select
                        value={filterSurveyStatus}
                        onChange={(e) => {
                           setFilterSurveyStatus(e.target.value as any);
                           setPage(1);
                        }}
                        aria-label={t('results.management.filter_by_survey_status')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                     >
                        <option value="ALL">{t('results.management.all_survey_status')}</option>
                        <option value="COMPLETED">{t('common.status_completed')}</option>
                        <option value="NOT_COMPLETED">{t('results.management.not_completed')}</option>
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Lab Dropdown Filter */}
                  {showLabFilter && (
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
                           {labs.map((lab) => (
                              <option key={lab.lab_id} value={lab.lab_id}>
                                 {lab.lab_name}
                              </option>
                           ))}
                        </select>
                        <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                           <ChevronDown size={14} />
                        </span>
                     </div>
                  )}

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

               {/* Content Results */}
               {loading ? (
                  <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                     <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
                  </div>
               ) : error ? (
                  <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red p-6 border border-light-gray text-center">
                     <ShieldAlert size={48} className="mb-4" />
                     <p className="font-semibold text-lg">{error}</p>
                     <button
                        onClick={loadData}
                        className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer text-sm"
                     >
                        {t('common.try_again')}
                     </button>
                  </div>
               ) : filteredBookings.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {hasActiveFilters
                           ? t('results.common.no_results_match_filter')
                           : t('results.management.no_completed_bookings_found')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {hasActiveFilters
                           ? t('common.try_clearing_filters')
                           : t('results.management.no_completed_bookings_desc')}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-4 py-4">{t('booking.common.booking_id')}</th>
                                 <th className="px-4 py-4">{t('common.user')}</th>
                                 <th className="px-4 py-4">{t('booking.common.table_equipment_lab')}</th>
                                 <th className="px-4 py-4">{t('booking.common.session_date_time')}</th>
                                 <th className="px-4 py-4 text-center">{t('results.management.classification')}</th>
                                 <th className="px-4 py-4 text-center">{t('results.management.result_status')}</th>
                                 <th className="px-4 py-4 text-center">{t('results.management.survey_status')}</th>
                                 {isSuperAdmin && <th className="px-4 py-4">{t('results.common.uploaded_by')}</th>}
                                 <th className="px-4 py-4 text-center">{t('common.actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {paginatedBookings.map((b) => (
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

                                    {/* User Info */}
                                    <td className="px-4 py-4 align-middle">
                                       <div className="font-semibold text-xs text-primary">{b.user?.full_name}</div>
                                       <div className="text-[11px] text-secondary mt-0.5">{b.user?.email}</div>
                                    </td>

                                    {/* Equipment & Lab */}
                                    <td className="px-4 py-4 align-middle">
                                       <div className="font-semibold text-xs text-primary leading-snug">{b.equipment?.equipment_name}</div>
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

                                    {/* Classification */}
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {getClassificationBadge(b.result?.classification)}
                                    </td>

                                    {/* Result Status */}
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {b.result ? (
                                          <span className="inline-flex items-center justify-center font-bold bg-light-green text-green min-w-32 px-4 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                             {t('results.management.uploaded')}
                                          </span>
                                       ) : (
                                          <span className="inline-flex items-center justify-center font-bold bg-light-yellow text-yellow min-w-32 px-4 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
                                             {t('results.management.pending_upload')}
                                          </span>
                                       )}
                                    </td>

                                    {/* Survey Status */}
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {b.survey_response ? (
                                          <span className="inline-flex items-center justify-center font-bold bg-light-green text-green min-w-32 px-4 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                             {t('common.status_completed')}
                                          </span>
                                       ) : (
                                          <span className="inline-flex items-center justify-center font-bold bg-light-yellow text-yellow min-w-32 px-4 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
                                             {t('results.management.not_completed')}
                                          </span>
                                       )}
                                    </td>

                                    {/* Uploaded By (Super Admin only) */}
                                    {isSuperAdmin && (
                                       <td className="px-4 py-4 align-middle text-xs text-primary font-medium whitespace-nowrap">
                                          {b.result?.uploader?.full_name || '-'}
                                       </td>
                                    )}

                                    {/* Actions */}
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       <div className="flex justify-center gap-2.5">
                                          {!b.result ? (
                                             <button
                                                type="button"
                                                onClick={() => {
                                                   setSearchParams({ bookingId: b.booking_id, tab: 'result' });
                                                   setUploadClassification('NON_ISO');
                                                   setUploadFile(null);
                                                   setUploadRemark('');
                                                   setUploadError('');
                                                }}
                                                className="flex items-center justify-center gap-1.5 bg-primary text-white hover:bg-selected font-bold px-3.5 py-2 rounded-lg text-xs transition cursor-pointer shadow-sm"
                                             >
                                                <FileUp size={14} />
                                                <span>{t('results.management.upload_result')}</span>
                                             </button>
                                          ) : (
                                             <button
                                                type="button"
                                                onClick={() => {
                                                   setSearchParams({ bookingId: b.booking_id, tab: 'result' });
                                                }}
                                                className="flex items-center justify-center gap-1.5 bg-teal text-white hover:bg-green font-bold px-3.5 py-2 rounded-lg text-xs transition cursor-pointer shadow-sm"
                                             >
                                                <Eye size={14} />
                                                <span>{t('results.common.view_result')}</span>
                                             </button>
                                          )}
                                       </div>
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>

                     {/* Pagination footer */}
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
            </>
         )}

         {/* Delete Confirmation Modal */}
         <ConfirmModal
            open={!!deleteResultId}
            title={t('results.management.delete_result')}
            message={t('results.management.delete_result_confirm')}
            confirmLabel={t('common.delete')}
            loading={actionLoading}
            onConfirm={handleDeleteConfirm}
            onCancel={() => setDeleteResultId(null)}
         />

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

         {/* Image Preview Modal */}
         {previewImage && (
            <ImagePreviewModal
               open={!!previewImage}
               src={previewImage.src}
               alt={previewImage.title}
               title={previewImage.title}
               onClose={() => setPreviewImage(null)}
            />
         )}
      </div>
   );
}
