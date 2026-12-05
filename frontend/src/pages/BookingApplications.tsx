import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getAdminApplications, decideBooking, deleteBooking, type BookingRow } from '../services/booking';
import { getUser } from '../services/auth.storage';
import { getAvailableLabs, type LaboratorySummary } from '../services/manage.labs';
import StatusModal from '../components/StatusModal';
import ConfirmModal from '../components/ConfirmModal';
import BookingDetailsModal from '../components/BookingDetailsModal';
import { formatDate } from '../utils/dateUtils';
import { getApiCode, getApiErrorMessage } from '../utils/apiMessage';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { ShieldAlert, Eye, AlertCircle, Search, Trash2, ChevronDown, Inbox, Clock, ClipboardList } from 'lucide-react';

const PAGE_SIZE = 10;

export default function BookingApplications() {
   const { t } = useTranslation();
   const [searchParams] = useSearchParams();
   const bookingIdParam = searchParams.get('booking_id');
   const user = getUser();
   const isSuperAdmin = user?.role === 'SUPER_ADMIN';
   const isLabAdmin = user?.role === 'LAB_ADMIN';

   const [bookings, setBookings] = useState<BookingRow[]>([]);
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [selectedLab, setSelectedLab] = useState('ALL');
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');
   const [filterStatus, setFilterStatus] = useState<'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'ALL'>('ALL');
   const [page, setPage] = useState(1);
   const [searchQuery, setSearchQuery] = useState('');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');

   const pendingCount = bookings.filter((b) => b.status === 'PENDING').length;

   // Option 1:
   // Super Admin: always show if labs exist
   // Lab Admin: hide if 1 lab, show if 2 or more labs
   const showLabFilter = isSuperAdmin || (isLabAdmin && labs.length >= 2);

   const hasActiveFilters =
      Boolean(searchQuery.trim()) ||
      (activeTab === 'all' && filterStatus !== 'ALL') ||
      (showLabFilter && selectedLab !== 'ALL') ||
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

   // Rejection Modal State
   const [rejectId, setRejectId] = useState<string | null>(null);
   const [rejectionRemark, setRejectionRemark] = useState('');
   const [rejectionError, setRejectionError] = useState('');
   const [actionLoading, setActionLoading] = useState(false);

   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
      onClose?: () => void;
   } | null>(null);

   // Detail Modal State
   const [detailBooking, setDetailBooking] = useState<BookingRow | null>(null);

   const [confirmModal, setConfirmModal] = useState<{
      open: boolean;
      title: string;
      message: string;
      onConfirm: () => void;
   } | null>(null);

   const loadApplications = async () => {
      setLoading(true);
      try {
         const [response, labsResponse] = await Promise.all([
            getAdminApplications(),
            getAvailableLabs().catch(() => ({ data: [] })),
         ]);
         setBookings(response.data);
         if (labsResponse.data) {
            setLabs(labsResponse.data);
         }
         setError('');
      } catch (err: any) {
         setError(t('booking.common.unable_to_load_bookings'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      loadApplications();
   }, []);

   useEffect(() => {
      if (bookingIdParam && bookings.length > 0) {
         const found = bookings.find(b => b.booking_id === bookingIdParam);
         if (found) {
            setDetailBooking(found);
            if (found.status === 'PENDING') {
               setActiveTab('pending');
            } else {
               setActiveTab('all');
            }
            setFilterStatus('ALL');
         }
      }
   }, [bookingIdParam, bookings]);

   const handleApprove = (bookingId: string) => {
      setConfirmModal({
         open: true,
         title: t('booking.applications.confirm_booking'),
         message: t('booking.applications.confirm_approve_booking'),
         onConfirm: async () => {
            setActionLoading(true);
            try {
               await decideBooking(bookingId, 'APPROVE');
               setConfirmModal(null);
               setDetailBooking(null);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('booking.applications.approve_success_title'),
                  message: t('booking.applications.decision_success'),
                  onClose: () => loadApplications(),
               });
            } catch (err: any) {
               setConfirmModal(null);
               const errData = err.response?.data;
               const code = getApiCode(err);
               if (code === 'insufficient_credits_for_approval' || code === 'insufficient_credits') {
                  const req = errData?.required !== undefined ? Number(errData.required).toFixed(2) : '0.00';
                  const avail = errData?.available !== undefined ? Number(errData.available).toFixed(2) : '0.00';
                  setStatusModal({
                     open: true,
                     type: 'error',
                     title: t('booking.applications.cannot_approve_booking', 'Cannot approve booking'),
                     message: t('api.insufficient_credits_for_approval', { required: req, available: avail }),
                  });
               } else {
                  setStatusModal({
                     open: true,
                     type: 'error',
                     title: t('booking.applications.approve_failed_title'),
                     message: getApiErrorMessage(t, err, 'booking.applications.booking_action_failed'),
                  });
               }
            } finally {
               setActionLoading(false);
            }
         }
      });
   };

   const handleDelete = (bookingId: string) => {
      setConfirmModal({
         open: true,
         title: t('booking.applications.delete_booking'),
         message: t('booking.applications.confirm_delete_booking'),
         onConfirm: async () => {
            setActionLoading(true);
            try {
               await deleteBooking(bookingId);
               setConfirmModal(null);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('common.delete_successful'),
                  message: t('booking.applications.delete_success_msg'),
                  onClose: () => loadApplications(),
               });
            } catch (err: any) {
               setConfirmModal(null);
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('common.delete_failed'),
                  message: getApiErrorMessage(t, err, 'booking.applications.booking_action_failed'),
               });
            } finally {
               setActionLoading(false);
            }
         }
      });
   };

   const openRejectModal = (bookingId: string) => {
      setRejectId(bookingId);
      setRejectionRemark('');
      setRejectionError('');
   };

   const closeRejectModal = () => {
      setRejectId(null);
      setRejectionRemark('');
      setRejectionError('');
   };

   const handleRejectSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!rejectionRemark.trim()) {
         setRejectionError(t('common.reason_description_placeholder'));
         return;
      }
      if (!rejectId) return;

      setActionLoading(true);
      try {
         await decideBooking(rejectId, 'REJECT', rejectionRemark);
         closeRejectModal();
         setDetailBooking(null);
         setStatusModal({
            open: true,
            type: 'success',
            title: t('booking.applications.reject_success_title'),
            message: t('booking.applications.decision_success'),
            onClose: () => loadApplications(),
         });
      } catch (err: any) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('booking.applications.reject_failed_title'),
            message: getApiErrorMessage(t, err, 'booking.applications.booking_action_failed'),
         });
      } finally {
         setActionLoading(false);
      }
   };

   // Filtering logic
   const filteredBookings = bookings
      .filter((b) => {
         // Tab Partition
         if (activeTab === 'pending') {
            if (b.status !== 'PENDING') return false;
         } else {
            // Status Filter in All Bookings tab
            if (filterStatus !== 'ALL' && b.status !== filterStatus) {
               return false;
            }
         }
         // Lab Filter
         if (showLabFilter && selectedLab !== 'ALL' && b.equipment?.lab_id !== selectedLab) {
            return false;
         }
         // Search Query Filter (Booking ID, User Name, Email, Equipment Name)
         if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const matchRef = b.booking_id.toLowerCase().includes(query);
            const matchUser = b.user?.full_name?.toLowerCase().includes(query) || b.user?.email?.toLowerCase().includes(query);
            const matchEquip = b.equipment?.equipment_name?.toLowerCase().includes(query) || b.equipment?.lab?.lab_name?.toLowerCase().includes(query);
            if (!matchRef && !matchUser && !matchEquip) return false;
         }
         // Date Range Filter
         if (startDate) {
            const target = b.start_time ? new Date(b.start_time) : new Date(b.date);
            const filterStart = new Date(startDate);
            filterStart.setHours(0, 0, 0, 0);
            if (target < filterStart) return false;
         }
         if (endDate) {
            const target = b.start_time ? new Date(b.start_time) : new Date(b.date);
            const filterEnd = new Date(endDate);
            filterEnd.setHours(23, 59, 59, 999);
            if (target > filterEnd) return false;
         }
         return true;
      })
      .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

   // Pagination logic
   const total = filteredBookings.length;
   const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   return (
      <div className="space-y-4 flex-1 flex flex-col">
         {/* Page Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('nav.booking_applications')}</h1>
         </div>

         {/* Navigation Tabs Bar */}
         <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
               {/* Tab 1: Pending Approval */}
               <button
                  type="button"
                  onClick={() => {
                     setActiveTab('pending');
                     setPage(1);
                  }}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'pending'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Clock size={15} className={activeTab === 'pending' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('booking.applications.pending_approval', 'Pending Approval')}</span>
                  {pendingCount > 0 && (
                     <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-semibold rounded-full bg-orange/20 text-orange leading-none">
                        {pendingCount}
                     </span>
                  )}
               </button>

               {/* Tab 2: All Bookings */}
               <button
                  type="button"
                  onClick={() => {
                     setActiveTab('all');
                     setPage(1);
                  }}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'all'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <ClipboardList size={15} className={activeTab === 'all' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('booking.applications.all_bookings', 'All Bookings')}</span>
                  <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-semibold rounded-full bg-slate-100 text-secondary leading-none">
                     {bookings.length}
                  </span>
               </button>
            </div>
         </div>

         {/* Tab Subtitle */}
         <p className="text-sm text-secondary">
            {activeTab === 'pending'
               ? t('booking.applications.pending_bookings_subtitle', 'Booking requests waiting for review and approval.')
               : t('booking.applications.all_bookings_subtitle', 'All booking applications across laboratories.')}
         </p>

         {/* Content Area */}
         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red-max p-6 border border-light-gray">
               <ShieldAlert size={48} className="mb-4 text-red" />
               <p className="font-semibold text-lg">{error}</p>
               <button onClick={loadApplications} className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer">
                  {t('common.try_again')}
               </button>
            </div>
         ) : (
            <div className="space-y-4 flex-1 flex flex-col">
               {/* Filter Toolbar (Result Management style) */}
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
                        placeholder={t('booking.common.search_booking_placeholder')}
                        className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                     />
                     <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                     />
                  </div>

                  {/* Status Dropdown Filter (Visible only in All Bookings tab) */}
                  {activeTab === 'all' && (
                     <div className="relative">
                        <select
                           value={filterStatus}
                           onChange={(e) => {
                              setFilterStatus(e.target.value as any);
                              setPage(1);
                           }}
                           aria-label={t('booking.common.filter_by_booking_status')}
                           className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                        >
                           <option value="ALL">{t('common.all_statuses', 'All Statuses')}</option>
                           <option value="PENDING">{t('common.status_pending', 'Pending')}</option>
                           <option value="APPROVED">{t('common.status_approved', 'Approved')}</option>
                           <option value="COMPLETED">{t('common.status_completed', 'Completed')}</option>
                           <option value="NO_SHOW">{t('common.status_no_show', 'No Show')}</option>
                           <option value="CANCELLED">{t('common.status_cancelled', 'Cancelled')}</option>
                           <option value="REJECTED">{t('common.status_rejected', 'Rejected')}</option>
                           <option value="EXPIRED">{t('common.status_expired', 'Expired')}</option>
                        </select>
                        <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                           <ChevronDown size={14} />
                        </span>
                     </div>
                  )}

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
                           <option value="ALL">{t('lab.all_labs', 'All Labs')}</option>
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

               {/* Table Content */}
               {filteredBookings.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {hasActiveFilters
                           ? t('booking.applications.no_booking_apps_match_filter', 'No booking applications match the filter criteria.')
                           : (activeTab === 'pending'
                              ? t('booking.applications.no_pending_bookings', 'No pending bookings awaiting your approval.')
                              : t('booking.applications.no_booking_apps', 'No booking applications'))}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {hasActiveFilters
                           ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                           : (activeTab === 'pending'
                              ? t('booking.applications.all_caught_up_bookings', 'You are all caught up! New booking requests will appear here once submitted.')
                              : t('booking.applications.no_booking_apps_sub', 'New equipment booking requests will appear here once submitted.'))}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-4 py-4">{t('booking.common.booking_id') || 'Booking ID'}</th>
                                 <th className="px-4 py-4">{t('common.user') || 'User'}</th>
                                 <th className="px-4 py-4">{t('booking.common.table_equipment_lab') || 'Equipment & Lab'}</th>
                                 <th className="px-4 py-4">{t('booking.common.session_date_time') || 'Session Date & Time'}</th>
                                 <th className="px-4 py-4">{t('booking.common.cost')}</th>
                                 <th className="px-4 py-4">{t('booking.common.method')}</th>
                                 <th className="px-4 py-4 text-center">{t('common.status')}</th>
                                 <th className="px-4 py-4 text-center">{t('common.actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {paginatedBookings.map((b) => {
                                 const isCredit = b.booking_method === 'CREDIT';
                                 const getStatusBadgeStyle = (status: string) => {
                                    switch (status) {
                                       case 'APPROVED':
                                          return 'bg-light-green text-green border-green/20';
                                       case 'COMPLETED':
                                          return 'bg-light-teal text-teal border-teal/20';
                                       case 'REJECTED':
                                          return 'bg-light-red text-red border-red/20';
                                       case 'CANCELLED':
                                          return 'bg-light-orange text-orange border-orange/20';
                                       case 'NO_SHOW':
                                          return 'bg-light-indigo text-indigo border-indigo/20';
                                       case 'EXPIRED':
                                          return 'bg-brown/20 text-brown border-brown/20';
                                       case 'PENDING':
                                       default:
                                          return 'bg-light-yellow text-yellow border-yellow/20';
                                    }
                                 };
                                 return (
                                    <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                       <td className="px-4 py-4 align-middle font-mono text-xs whitespace-nowrap">
                                          <button
                                             type="button"
                                             onClick={() => setDetailBooking(b)}
                                             className="text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer text-left pb-0.5"
                                          >
                                             {b.booking_id.slice(0, 8)}...
                                          </button>
                                       </td>
                                       <td className="px-4 py-4 align-middle">
                                          <div className="font-semibold text-xs text-primary">{b.user?.full_name}</div>
                                          <div className="text-[11px] text-secondary mt-0.5">{b.user?.email}</div>
                                       </td>
                                       <td className="px-4 py-4 align-middle">
                                          <div className="font-semibold text-xs text-primary leading-snug">{b.equipment?.equipment_name}</div>
                                          <div className="text-[11px] text-secondary mt-0.5">{b.equipment?.lab?.lab_name} @ {b.equipment?.lab?.location}</div>
                                       </td>
                                       <td className="px-4 py-4 align-middle whitespace-nowrap text-xs">
                                          <div className="font-semibold text-primary">{formatDate(b.start_time)}</div>
                                          <div className="text-[11px] text-secondary mt-0.5">
                                             {new Date(b.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(b.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                          </div>
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                          RM {Number(b.cost).toFixed(2)}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                          {isCredit ? t('common.credit') : t('booking.common.payment_proof')}
                                       </td>
                                       <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                          <span className={`inline-flex items-center justify-center font-bold w-28 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${getStatusBadgeStyle(b.status)}`}>
                                             {t('common.status_' + b.status.toLowerCase(), b.status)}
                                          </span>
                                       </td>
                                       <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                          <div className="flex items-center justify-center gap-2">
                                             <button
                                                type="button"
                                                onClick={() => setDetailBooking(b)}
                                                title={t('common.view')}
                                                className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                             >
                                                <Eye size={18} />
                                             </button>
                                             <button
                                                type="button"
                                                onClick={() => handleDelete(b.booking_id)}
                                                title={t('common.delete')}
                                                className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red hover:text-white active:scale-95 cursor-pointer flex items-center justify-center"
                                             >
                                                <Trash2 size={18} />
                                             </button>
                                          </div>
                                       </td>
                                    </tr>
                                 );
                              })}
                           </tbody>
                        </table>
                     </div>

                     {/* Pagination (card footer) */}
                     {total > PAGE_SIZE && (
                        <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                           <TablePagination
                              page={page}
                              pageSize={PAGE_SIZE}
                              total={total}
                              onPageChange={setPage}
                              className="w-full"
                           />
                        </div>
                     )}
                  </div>
               )}
            </div>
         )}

         {/* Rejection Remarks Modal */}
         {rejectId && (
            <div
               className="fixed inset-0 z-[110] flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={closeRejectModal}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {t('booking.applications.reject_booking_title')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={handleRejectSubmit} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1">
                        {rejectionError && (
                           <div className="flex items-center gap-2 p-3 bg-red/10 border border-red/20 text-red text-sm font-semibold rounded-xl animate-shake">
                              <AlertCircle size={18} className="shrink-0" />
                              <span>{rejectionError}</span>
                           </div>
                        )}

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('booking.applications.rejection_reason_label')} <span className="text-red">*</span>
                           </label>
                           <textarea
                              required
                              rows={4}
                              value={rejectionRemark}
                              onChange={(e) => {
                                 setRejectionRemark(e.target.value);
                                 if (rejectionError) setRejectionError('');
                              }}
                              placeholder={t('booking.applications.specify_rejection_reason')}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                           />
                        </div>
                     </div>

                     {/* Modal Actions Footer */}
                     <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                        <button
                           type="button"
                           onClick={closeRejectModal}
                           disabled={actionLoading}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                        >
                           {t('common.cancel')}
                        </button>
                        <button
                           type="submit"
                           disabled={actionLoading}
                           className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50"
                        >
                           {actionLoading ? t('common.submitting') : t('common.reject')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         {/* Detail Modal */}
         <BookingDetailsModal
            booking={detailBooking}
            isOpen={!!detailBooking}
            onClose={() => setDetailBooking(null)}
            isAdmin={true}
         >
            {detailBooking?.status === 'PENDING' && (
               <>
                  <button
                     onClick={() => {
                        const id = detailBooking.booking_id;
                        openRejectModal(id);
                     }}
                     disabled={actionLoading}
                     className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                  >
                     {t('common.reject')}
                  </button>
                  <button
                     onClick={() => {
                        const id = detailBooking.booking_id;
                        handleApprove(id);
                     }}
                     disabled={actionLoading}
                     className="px-4 py-2 bg-green text-white hover:bg-[#256629] text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                  >
                     {t('common.approve')}
                  </button>
               </>
            )}
         </BookingDetailsModal>
         <StatusModal
            open={!!statusModal?.open}
            type={statusModal?.type || 'success'}
            title={statusModal?.title || ''}
            message={statusModal?.message || ''}
            onClose={() => {
               const cb = statusModal?.onClose;
               setStatusModal(null);
               if (cb) cb();
            }}
         />
         <ConfirmModal
            open={!!confirmModal?.open}
            title={confirmModal?.title || ''}
            message={confirmModal?.message || ''}
            loading={actionLoading}
            onConfirm={confirmModal?.onConfirm || (() => {})}
            onCancel={() => {
               if (!actionLoading) setConfirmModal(null);
            }}
         />
      </div>
   );
}
