import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
   Hash,
   MapPin,
   Microscope,
   TestTubeDiagonal,
   NotebookPen,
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
import ConfirmModal from '../components/ConfirmModal';
import StatusModal from '../components/StatusModal';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { formatDate, formatDatetime } from '../utils/dateUtils';

const PAGE_SIZE = 10;

export default function ResultManagement() {
   const navigate = useNavigate();
   const user = getUser();
   const isSuperAdmin = user?.role === 'SUPER_ADMIN';

   // Data States
   const [bookings, setBookings] = useState<any[]>([]);
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');

   // Filter States
   const [searchQuery, setSearchQuery] = useState('');
   const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'UPLOADED'>('ALL');
   const [filterClassification, setFilterClassification] = useState<'ALL' | 'NON_ISO' | 'ISO' | 'INDUSTRIAL'>('ALL');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');
   const [selectedLab, setSelectedLab] = useState('ALL');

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
         setError('Failed to load completed bookings and results.');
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
            title: 'Delete Successful',
            message: 'Result submission was deleted successfully.',
         });
         void loadData();
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: 'Delete Failed',
            message: err.response?.data?.message || 'Failed to delete result.',
         });
      } finally {
         setActionLoading(false);
      }
   };

   const handleUploadSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setUploadError('');

      if (!activeBooking) return;

      // Validation
      if (uploadClassification === 'NON_ISO' && !uploadFile) {
         setUploadError('Please upload a result file for NON-ISO classification.');
         return;
      }

      if ((uploadClassification === 'ISO' || uploadClassification === 'INDUSTRIAL') && !uploadRemark.trim()) {
         setUploadError(`A remark or description is required for ${uploadClassification} classification.`);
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
            title: 'Upload Successful',
            message: 'The test result has been successfully submitted.',
         });
         void loadData();
      } catch (err: any) {
         setUploadError(err.response?.data?.message || 'Failed to upload result. Please try again.');
      } finally {
         setUploadLoading(false);
      }
   };

   // Filtering logic for stats cards (Lab and Date Range only)
   const cardBookings = bookings.filter((b) => {
      // 1. Lab Filter (Super Admin only)
      if (isSuperAdmin && selectedLab !== 'ALL') {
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

      // 3. Classification Filter
      if (filterClassification !== 'ALL') {
         if (!b.result || b.result.classification !== filterClassification) return false;
      }

      // 4. Lab Filter (Super Admin only)
      if (isSuperAdmin && selectedLab !== 'ALL') {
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
               <span className="inline-flex items-center justify-center w-28 rounded-full border py-1 text-xs font-bold uppercase bg-light-teal text-teal border-teal">
                  NON-ISO
               </span>
            );
         case 'ISO':
            return (
               <span className="inline-flex items-center justify-center w-28 rounded-full border py-1 text-xs font-bold uppercase bg-light-indigo text-indigo border-indigo">
                  ISO
               </span>
            );
         case 'INDUSTRIAL':
            return (
               <span className="inline-flex items-center justify-center w-28 rounded-full border py-1 text-xs font-bold uppercase bg-light-orange text-orange border-orange">
                  INDUSTRIAL
               </span>
            );
         default:
            return (
               <span className="inline-flex items-center justify-center w-28 rounded-full border py-1 text-xs font-bold uppercase bg-slate-100 text-slate-700 border-slate-300">
                  {classification}
               </span>
            );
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

   return (
      <div className="space-y-6">
         {activeBooking ? (
            /* INLINE 2-TAB DETAIL & UPLOAD VIEW */
            <div className="space-y-6">
               <div className="space-y-2">
                  {/* Back Navigation */}
                  <div className="flex items-center gap-3">
                     <button
                        onClick={() => setSearchParams({})}
                        className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                        title="Back to List"
                     >
                        <ChevronLeft size={20} />
                     </button>
                     <div>
                        <h1 className="text-3xl font-bold text-primary">
                           {!activeBooking.result ? 'Upload Result' : 'Result & Survey Details'}
                        </h1>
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
                           <span className="px-2 py-0.5 text-[10px] font-bold bg-light-green text-green border border-green rounded-full uppercase">
                              COMPLETED
                           </span>
                        ) : (
                           <span className="px-2 py-0.5 text-[10px] font-bold bg-light-yellow text-yellow border border-yellow rounded-full uppercase">
                              NOT COMPLETED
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

                           <div className="space-y-4 mt-4">
                              {/* Booking Ref */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <Hash className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-2">
                                    <span className="block text-sm text-secondary font-semibold">Booking Ref</span>
                                    <span className="font-bold text-primary block">{activeBooking.booking_id}</span>
                                 </div>
                              </div>

                              {/* User */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <User className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5">
                                    <span className="block text-sm text-secondary font-semibold">User</span>
                                    <span className="font-bold text-primary block">
                                       {activeBooking.user?.full_name || 'N/A'}{' '}
                                       {activeBooking.user?.email && (
                                          <span className="text-secondary text-sm font-normal">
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

                     {/* Right Column: Upload Form / View Result Details */}
                     <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray h-full flex flex-col">
                           <h3 className="font-bold text-primary text-lg border-b border-light-gray pb-3 mb-5 shrink-0">
                              {!activeBooking.result ? 'Upload Result Submission' : 'Result Submission Details'}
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
                                    <div className="space-y-1">
                                       <label className="block text-sm text-secondary font-semibold">Result Classification</label>
                                       <div className="relative flex">
                                          <select
                                             value={uploadClassification}
                                             onChange={(e) => {
                                                setUploadClassification(e.target.value as any);
                                                setUploadFile(null);
                                                setUploadError('');
                                             }}
                                             className="w-full rounded-lg border border-light-gray bg-field pl-4 pr-10 py-2.5 text-sm text-primary focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                                          >
                                             <option value="NON_ISO">NON-ISO</option>
                                             <option value="ISO">ISO</option>
                                             <option value="INDUSTRIAL">INDUSTRIAL</option>
                                          </select>
                                          <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                             <ChevronDown size={16} />
                                          </span>
                                       </div>
                                    </div>

                                    {/* File Input (Only for NON-ISO) */}
                                    {uploadClassification === 'NON_ISO' ? (
                                       <div className="space-y-1">
                                          <label className="block text-sm text-secondary font-semibold">Result File</label>
                                          <div className="border-2 border-dashed border-light-gray rounded-xl p-8 flex flex-col items-center justify-center gap-2 hover:border-primary transition relative bg-slate-50/50">
                                             <FileUp size={36} className="text-secondary" />
                                             <span className="text-sm font-semibold text-secondary">
                                                {uploadFile ? uploadFile.name : 'Select or drop file here'}
                                             </span>
                                             <span className="text-xs text-secondary">Max size: 10MB</span>
                                             <input
                                                type="file"
                                                onChange={(e) => {
                                                   if (e.target.files && e.target.files.length > 0) {
                                                      setUploadFile(e.target.files[0]);
                                                   }
                                                }}
                                                className="absolute inset-0 opacity-0 cursor-pointer"
                                                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                                             />
                                          </div>
                                       </div>
                                    ) : (
                                       <div className="flex gap-3 p-4 bg-light-yellow/40 border border-yellow/20 text-yellow text-sm font-semibold rounded-xl animate-shake">
                                          <AlertCircle size={20} className="shrink-0 mt-0.5" />
                                          <div>
                                             <p className="font-bold text-primary">Notice:</p>
                                             <p className="text-secondary font-medium">
                                                File uploads are blocked for ISO and INDUSTRIAL classifications. You must write a comprehensive remark or description below instead.
                                             </p>
                                          </div>
                                       </div>
                                    )}

                                    {/* Remark Textarea */}
                                    <div className="space-y-1">
                                       <label className="block text-sm text-secondary font-semibold">
                                          {uploadClassification === 'NON_ISO' ? 'Remark (Optional)' : 'Remark / Result Description (Required)'}
                                       </label>
                                       <textarea
                                          rows={5}
                                          value={uploadRemark}
                                          onChange={(e) => setUploadRemark(e.target.value)}
                                          placeholder={
                                             uploadClassification === 'NON_ISO'
                                                ? 'Add any additional notes about this upload...'
                                                : 'Provide result details, values, parameters...'
                                          }
                                          className="w-full rounded-lg border border-light-gray bg-field px-4 py-2.5 text-sm text-primary focus:border-primary focus:outline-none transition font-medium resize-none placeholder:text-secondary/60"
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
                                       Cancel
                                    </button>
                                    <button
                                       type="submit"
                                       disabled={uploadLoading}
                                       className="flex-1 py-3 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50"
                                    >
                                       {uploadLoading ? 'Submitting...' : 'Submit Result'}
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
                                          <span className="block text-sm text-secondary font-semibold">Result Classification</span>
                                          <span className={`inline-block px-3 py-0.5 text-xs font-bold rounded-full ${activeBooking.result.classification === 'NON_ISO' ? 'bg-light-teal text-teal border border-teal' :
                                             activeBooking.result.classification === 'ISO' ? 'bg-light-indigo text-indigo border border-indigo' :
                                                activeBooking.result.classification === 'INDUSTRIAL' ? 'bg-light-orange text-orange border border-orange' :
                                                   'bg-slate-100 text-slate-700 border border-slate-300'
                                             }`}>
                                             {activeBooking.result.classification === 'NON_ISO' ? 'NON-ISO' : activeBooking.result.classification}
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
                                             {activeBooking.result.classification === 'NON_ISO' ? 'Remark' : 'Result Description'}
                                          </span>
                                          <div className="p-3.5 bg-field rounded-lg text-sm font-medium text-primary border border-light-gray max-h-40 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed max-w-full">
                                             {activeBooking.result.remark || <span className="italic text-secondary">-</span>}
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
                                             {activeBooking.result.uploader?.full_name || 'Admin'}{' '}
                                             {activeBooking.result.uploader?.email && (
                                                <span className="text-secondary text-sm font-normal">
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
                                       <div className="space-y-0.5">
                                          <span className="block text-sm text-secondary font-semibold">Uploaded At</span>
                                          <span className="font-bold text-primary block">
                                             {formatDatetime(activeBooking.result.submitted_at)}
                                          </span>
                                       </div>
                                    </div>

                                    {/* Uploaded Document (NON-ISO only) */}
                                    {activeBooking.result.classification === 'NON_ISO' && activeBooking.result.file_url ? (
                                       <div className="flex items-start gap-3">
                                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                             <FileUp className="h-5 w-5 text-secondary" />
                                          </div>
                                          <div className="space-y-1.5 flex-1">
                                             <span className="block text-sm text-secondary font-semibold">Uploaded Document</span>
                                             <div className="flex items-center justify-between p-3 bg-field border border-light-gray rounded-xl">
                                                <div className="flex items-center gap-2 text-teal min-w-0 flex-1">
                                                   <FileText size={20} className="shrink-0" />
                                                   <span className="text-sm font-bold truncate pr-2">
                                                      {activeBooking.result.file_url.split('/').pop() || 'result_document'}
                                                   </span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                   <a
                                                      href={resolveAssetUrl(activeBooking.result.file_url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="flex items-center gap-1.5 bg-primary text-white hover:bg-selected px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm cursor-pointer"
                                                   >
                                                      <Eye size={14} />
                                                      Preview
                                                   </a>
                                                   <button
                                                      type="button"
                                                      onClick={() => handleDownloadFile(activeBooking.result.file_url!)}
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

                                 <div className="flex gap-3 pt-6 border-t border-light-gray mt-6 shrink-0">
                                    <button
                                       onClick={() => {
                                          setDeleteResultId(activeBooking.result.result_id);
                                       }}
                                       className="flex-1 py-3 bg-red text-white hover:bg-red-max font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm flex items-center justify-center gap-2"
                                    >
                                       <Trash2 size={16} />
                                       Delete Result Submission
                                    </button>
                                 </div>
                              </div>
                           )}
                        </div>
                     </div>
                  </div>
               ) : (
                  /* 2nd Tab Content: Survey Response */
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
                                          <div className="space-y-3">
                                             {answers.map((ans: any) => {
                                                const displayWording = ans.question_text_snapshot || ans.question?.description || 'N/A';
                                                return (
                                                   <div key={ans.answer_id} className="flex justify-between items-start gap-4 text-sm font-semibold border-b border-light-gray/30 pb-3 last:border-0 last:pb-0">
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
                              The customer has not completed the feedback survey for this booking yet.
                           </p>
                        </div>
                     )}
                  </div>
               )}
            </div>
         ) : (
            <>
               {/* Page Header */}
               <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                     <h1 className="text-3xl font-bold text-primary">Result Management</h1>
                     <p className="mt-1.5 text-secondary">
                        View and manage lab result uploads
                     </p>
                  </div>

                  {/* Manage Survey Questions Button (Super Admin only) */}
                  {isSuperAdmin && (
                     <button
                        onClick={() => navigate('/result-management/surveys')}
                        className="flex items-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer"
                     >
                        <FileSpreadsheet size={18} />
                        Manage Survey Questions
                     </button>
                  )}
               </div>

               {/* Summary Cards */}
               <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Total Completed */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-light-gray flex items-center gap-4">
                     <div className="h-12 w-12 rounded-xl bg-slate-50 text-primary flex items-center justify-center border border-light-gray shrink-0">
                        <CheckCircle size={24} />
                     </div>
                     <div>
                        <p className="text-sm font-bold text-secondary">Total Completed Bookings</p>
                        <h3 className="text-2xl font-black text-primary mt-1">{totalCompleted}</h3>
                     </div>
                  </div>

                  {/* Pending Upload */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-light-gray flex items-center gap-4">
                     <div className="h-12 w-12 rounded-xl bg-light-yellow/30 text-yellow flex items-center justify-center border border-yellow/10 shrink-0">
                        <Clock size={24} />
                     </div>
                     <div>
                        <p className="text-sm font-bold text-secondary">Pending Upload</p>
                        <h3 className="text-2xl font-black text-primary mt-1">{pendingUpload}</h3>
                     </div>
                  </div>

                  {/* Uploaded */}
                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-light-gray flex items-center gap-4">
                     <div className="h-12 w-12 rounded-xl bg-light-green/30 text-green flex items-center justify-center border border-green/10 shrink-0">
                        <FileUp size={24} />
                     </div>
                     <div>
                        <p className="text-sm font-bold text-secondary">Uploaded</p>
                        <h3 className="text-2xl font-black text-primary mt-1">{uploadedCount}</h3>
                     </div>
                  </div>
               </div>

               {/* Filter Options */}
               <div className="bg-white p-6 rounded-2xl shadow-sm border border-light-gray flex flex-wrap items-center gap-4 w-full">
                  {/* Search Bar */}
                  <div className="relative min-w-[240px] flex-[1.5] flex">
                     <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                        <Search size={18} />
                     </span>
                     <input
                        type="text"
                        placeholder="Search by Booking Ref, Equipment, User, Lab"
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
                           setFilterStatus(e.target.value as any);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-4 pr-10 py-2.5 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">All Result Status</option>
                        <option value="PENDING">Pending Upload</option>
                        <option value="UPLOADED">Uploaded</option>
                     </select>
                     <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={16} />
                     </span>
                  </div>

                  {/* Classification Filter */}
                  <div className="relative flex-1 min-w-[160px] flex">
                     <select
                        value={filterClassification}
                        onChange={(e) => {
                           setFilterClassification(e.target.value as any);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-4 pr-10 py-2.5 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">All Classification</option>
                        <option value="NON_ISO">NON-ISO</option>
                        <option value="ISO">ISO</option>
                        <option value="INDUSTRIAL">INDUSTRIAL</option>
                     </select>
                     <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={16} />
                     </span>
                  </div>

                  {/* Lab Filter (Super Admin only) */}
                  {isSuperAdmin && (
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
                           {labs.map((lab) => (
                              <option key={lab.lab_id} value={lab.lab_id}>
                                 {lab.lab_name}
                              </option>
                           ))}
                        </select>
                        <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                           <ChevronDown size={16} />
                        </span>
                     </div>
                  )}

                  {/* Date Range Filter */}
                  <div className="flex-grow flex-1 min-w-[280px] flex items-center justify-center gap-2 rounded-xl border border-light-gray bg-white px-4 py-2.5 text-sm text-secondary shadow-xs">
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
                        setFilterClassification('ALL');
                        setSelectedLab('ALL');
                        setStartDate('');
                        setEndDate('');
                        setPage(1);
                     }}
                     className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer shrink-0"
                  >
                     Reset
                  </button>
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
                        Try Again
                     </button>
                  </div>
               ) : filteredBookings.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-sm border border-light-gray">
                     <Inbox size={48} className="mb-4 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-primary">No completed bookings found</p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        Adjust filters or check back later when new bookings are completed.
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-slate-50 border-b border-light-gray text-sm font-bold text-secondary">
                                 <th className="px-6 py-4">Booking Ref</th>
                                 <th className="px-6 py-4">User</th>
                                 <th className="px-6 py-4">Equipment & Lab</th>
                                 <th className="px-6 py-4">Session Date & Time</th>
                                 <th className="px-6 py-4">Classification</th>
                                 <th className="px-6 py-4">Result Status</th>
                                 <th className="px-6 py-4">Survey Status</th>
                                 {isSuperAdmin && <th className="px-6 py-4">Uploaded By</th>}
                                 <th className="px-6 py-4 text-center">Actions</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray text-primary">
                              {paginatedBookings.map((b) => (
                                 <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                    {/* Booking Ref */}
                                    <td className="px-6 py-4 font-mono text-sm whitespace-nowrap text-primary">
                                       {b.booking_id.substring(0, 8).toUpperCase()}...
                                    </td>

                                    {/* User Info */}
                                    <td className="px-6 py-4">
                                       <div className="font-semibold">{b.user?.full_name}</div>
                                       <div className="text-xs text-secondary">{b.user?.email}</div>
                                    </td>

                                    {/* Equipment & Lab */}
                                    <td className="px-6 py-4">
                                       <div className="font-semibold">{b.equipment?.equipment_name}</div>
                                       <div className="text-xs text-secondary">
                                          {b.equipment?.lab?.lab_name}
                                       </div>
                                    </td>

                                    {/* Session Date & Time */}
                                    <td className="px-6 py-4">
                                       <div className="font-semibold">{formatDate(b.date)}</div>
                                       <div className="text-xs text-secondary">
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
                                    <td className="px-6 py-4">
                                       {getClassificationBadge(b.result?.classification)}
                                    </td>

                                    {/* Result Status */}
                                    <td className="px-6 py-4">
                                       {b.result ? (
                                          <span className="inline-flex items-center justify-center w-36 rounded-full border py-1 text-xs font-bold uppercase bg-light-green text-green border-green">
                                             UPLOADED
                                          </span>
                                       ) : (
                                          <span className="inline-flex items-center justify-center w-36 rounded-full border py-1 text-xs font-bold uppercase bg-light-yellow text-yellow border-yellow">
                                             PENDING UPLOAD
                                          </span>
                                       )}
                                    </td>

                                    {/* Survey Status */}
                                    <td className="px-6 py-4">
                                       {b.survey_response ? (
                                          <span className="inline-flex items-center justify-center w-36 rounded-full border py-1 text-xs font-bold uppercase bg-light-green text-green border-green">
                                             COMPLETED
                                          </span>
                                       ) : (
                                          <span className="inline-flex items-center justify-center w-36 rounded-full border py-1 text-xs font-bold uppercase bg-light-yellow text-yellow border-yellow">
                                             NOT COMPLETED
                                          </span>
                                       )}
                                    </td>

                                    {/* Uploaded By (Super Admin only) */}
                                    {isSuperAdmin && (
                                       <td className="px-6 py-4 text-sm text-primary font-medium">
                                          {b.result?.uploader?.full_name || '-'}
                                       </td>
                                    )}

                                    {/* Actions */}
                                    <td className="px-6 py-4">
                                       <div className="flex justify-center gap-2.5">
                                          {!b.result ? (
                                             <button
                                                onClick={() => {
                                                   setSearchParams({ bookingId: b.booking_id, tab: 'result' });
                                                   setUploadClassification('NON_ISO');
                                                   setUploadFile(null);
                                                   setUploadRemark('');
                                                   setUploadError('');
                                                }}
                                                className="flex items-center gap-1.5 bg-primary text-white hover:bg-selected font-bold px-3.5 py-2 rounded-lg text-xs transition cursor-pointer shadow-sm"
                                             >
                                                <FileUp size={14} />
                                                Upload Result
                                             </button>
                                          ) : (
                                             <>
                                                {/* View Result */}
                                                <button
                                                   onClick={() => {
                                                      setSearchParams({ bookingId: b.booking_id, tab: 'result' });
                                                   }}
                                                   className="flex items-center gap-1.5 bg-teal text-white hover:bg-green font-bold px-3.5 py-2 rounded-lg text-xs transition cursor-pointer shadow-sm"
                                                >
                                                   <Eye size={14} />
                                                   View Result
                                                </button>
                                             </>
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
            title="Delete Result"
            message="Are you sure you want to delete this result submission? This will change the booking status back to Pending Upload."
            confirmLabel="Delete"
            loading={actionLoading}
            onConfirm={handleDeleteConfirm}
            onCancel={() => setDeleteResultId(null)}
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
