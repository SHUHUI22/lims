import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';
import StatusModal from '../components/StatusModal';
import ConfirmModal from '../components/ConfirmModal';
import BookingDetailsModal from '../components/BookingDetailsModal';
import {
   getMyHistory,
   cancelBooking,
   type BookingRow,
} from '../services/booking';
import { getAvailableLabs, type LaboratorySummary } from '../services/manage.labs';
import { formatDate } from '../utils/dateUtils';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import {
   Eye,
   Mail,
   Search,
   ChevronDown,
   Inbox,
} from 'lucide-react';
import { apiCodeKey, getApiCode } from '../utils/apiMessage';

const PAGE_SIZE = 10;

export default function MyBookings() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const location = useLocation();

   const [bookings, setBookings] = useState<BookingRow[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [page, setPage] = useState(1);
   const [actionLoading, setActionLoading] = useState(false);

   // Detail Modal State
   const [selectedBooking, setSelectedBooking] = useState<BookingRow | null>(null);

   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
      onClose?: () => void;
   } | null>(null);

   const [confirmModal, setConfirmModal] = useState<{
      open: boolean;
      title: string;
      message: string;
      onConfirm: () => void;
   } | null>(null);

   const [filterStatus, setFilterStatus] = useState<'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'ALL'>('ALL');
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [selectedLab, setSelectedLab] = useState('ALL');
   const [searchQuery, setSearchQuery] = useState('');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');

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

   const loadHistory = async () => {
      setLoading(true);
      try {
         const [res, labsRes] = await Promise.all([
            getMyHistory(),
            getAvailableLabs().catch(() => ({ data: [] })),
         ]);
         setBookings(res.data);
         if (labsRes.data) {
            setLabs(labsRes.data);
         }
         setError('');

         const targetBookingId = (location.state as any)?.bookingId;
         if (targetBookingId) {
            const found = res.data.find((b: BookingRow) => b.booking_id === targetBookingId);
            if (found) {
               setFilterStatus('ALL');
               setSelectedBooking(found);
            }
         }
      } catch (err: any) {
         setError(t('booking.common.unable_to_load_bookings'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      loadHistory();
   }, []);

   const handleCancel = (booking: BookingRow) => {
      const isApproved = booking.status === 'APPROVED';
      const confirmMsg = isApproved
         ? t('booking.my_bookings.confirm_cancel_approved')
         : t('booking.my_bookings.confirm_cancel_pending');

      setConfirmModal({
         open: true,
         title: t('booking.my_bookings.cancel_booking'),
         message: confirmMsg,
         onConfirm: async () => {
            setConfirmModal(null);
            setSelectedBooking(null);
            setActionLoading(true);
            try {
               await cancelBooking(booking.booking_id);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('common.status_cancelled'),
                  message: t('booking.my_bookings.cancel_success'),
                  onClose: () => {
                     loadHistory();
                  }
               });
            } catch (err: any) {
               const codeKey = apiCodeKey(getApiCode(err));
               const errMsg = codeKey
                  ? t(codeKey)
                  : t('booking.my_bookings.cancellation_failed_err', { error: err.response?.data?.message || 'error' });
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('booking.my_bookings.cancel_booking'),
                  message: errMsg,
                  onClose: () => {
                     loadHistory();
                  }
               });
            } finally {
               setActionLoading(false);
            }
         }
      });
   };

   // Check if 3-day restriction allows cancellation of an approved booking
   const canCancelApproved = (startTimeStr: string) => {
      const start = new Date(startTimeStr);
      const limit = new Date();
      limit.setDate(limit.getDate() + 3);
      return start >= limit;
   };

   // Check if scheduled session has not passed yet to allow modification
   const canModifyRejected = (startTimeStr: string) => {
      return new Date(startTimeStr) >= new Date();
   };

   const handleContactPic = () => {
      if (!selectedBooking?.equipment?.pic_email) return;
      const subject = encodeURIComponent(`Inquiry regarding booking for ${selectedBooking.equipment.equipment_name}`);
      const body = encodeURIComponent(`Hi ${selectedBooking.equipment.pic_name || 'PIC'},\n\nI have an inquiry regarding my booking (ID: ${selectedBooking.booking_id}) scheduled on ${formatDate(selectedBooking.start_time)}.\n\nThank you.`);
      window.location.href = `mailto:${selectedBooking.equipment.pic_email}?subject=${subject}&body=${body}`;
   };

   const handleModalCancel = async () => {
      if (!selectedBooking) return;
      await handleCancel(selectedBooking);
   };

   const handleModalModify = () => {
      if (!selectedBooking) return;
      const bookingToModify = selectedBooking;
      setSelectedBooking(null);
      navigate('/book-equipment', { state: { bookingToModify } });
   };



   // Filtering logic
   const filteredBookings = bookings
      .filter((b) => {
         // Status Filter
         if (filterStatus !== 'ALL' && b.status !== filterStatus) {
            return false;
         }
         // Lab Filter
         if (selectedLab !== 'ALL' && b.equipment?.lab_id !== selectedLab) {
            return false;
         }
         // Search Query Filter (Booking ID, Equipment name, Lab name, Category)
         if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const matchRef = b.booking_id.toLowerCase().includes(query);
            const matchEquip =
               b.equipment?.equipment_name?.toLowerCase().includes(query) ||
               b.equipment?.lab?.lab_name?.toLowerCase().includes(query) ||
               b.equipment?.category?.toLowerCase().includes(query);
            if (!matchRef && !matchEquip) return false;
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

   // Pagination & sorting logic
   const total = filteredBookings.length;
   const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   const handleBookAgain = () => {
      if (!selectedBooking) return;
      navigate('/book-equipment', { state: { bookingToRepeat: selectedBooking } });
      setSelectedBooking(null);
   };

   return (
      <div className="space-y-4 flex-1 flex flex-col">
         {/* Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('nav.my_bookings')}</h1>
            <p className="mt-1 text-secondary">
               {t('booking.my_bookings.my_bookings_desc')}
            </p>
         </div>

         {/* Content */}
         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red-max p-6 border border-light-gray">
               <p className="font-semibold text-lg">{error}</p>
               <button onClick={loadHistory} className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer">
                  {t('common.try_again')}
               </button>
            </div>
         ) : bookings.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('booking.my_bookings.no_bookings_found', 'No bookings found')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {t('booking.my_bookings.no_bookings_submitted_sub', "You haven't made any equipment bookings yet.")}
               </p>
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

                  {/* Status Dropdown Filter */}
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
               {filteredBookings.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {hasActiveFilters
                           ? t('booking.my_bookings.no_bookings_match_filter', 'No bookings match the filter criteria.')
                           : t('booking.my_bookings.no_bookings_found', 'No bookings found')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {hasActiveFilters
                           ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                           : t('booking.my_bookings.no_bookings_submitted_sub', "You haven't made any equipment bookings yet.")}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-4 py-4">{t('booking.common.booking_id') || 'Booking ID'}</th>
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
                                             onClick={() => setSelectedBooking(b)}
                                             className="text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer text-left pb-0.5"
                                          >
                                             {b.booking_id.slice(0, 8)}...
                                          </button>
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
                                          {b.booking_method === 'CREDIT' ? t('common.credit') : t('booking.common.payment_proof')}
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
                                                onClick={() => setSelectedBooking(b)}
                                                disabled={actionLoading}
                                                title={t('common.view_details')}
                                                className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                             >
                                                <Eye size={18} />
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

         <BookingDetailsModal
            booking={selectedBooking}
            isOpen={!!selectedBooking}
            onClose={() => setSelectedBooking(null)}
         >
            {selectedBooking?.equipment?.pic_email && (
               <button
                  type="button"
                  onClick={handleContactPic}
                  className="px-4 py-2 border border-primary/30 bg-white text-primary hover:bg-primary/5 hover:border-primary text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition shadow-2xs"
               >
                  <Mail size={14} /> {t('booking.my_bookings.contact_pic')}
               </button>
            )}

             {(selectedBooking?.status === 'EXPIRED' ||
                (selectedBooking?.status === 'PENDING' && new Date(selectedBooking.start_time) < new Date())) && (
                <button
                   type="button"
                   onClick={handleBookAgain}
                   className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                >
                   {t('booking.common.book_again')}
                </button>
             )}

             {selectedBooking?.status === 'REJECTED' && canModifyRejected(selectedBooking.start_time) && (
                <button
                   type="button"
                   onClick={handleModalModify}
                   className="px-4 py-2 bg-light-indigo text-indigo hover:bg-light-gray text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                >
                   {t('booking.my_bookings.modify_booking')}
                </button>
             )}

             {((selectedBooking?.status === 'PENDING' && new Date(selectedBooking.start_time) >= new Date()) ||
                (selectedBooking?.status === 'APPROVED' && canCancelApproved(selectedBooking.start_time))) && (
                <button
                   type="button"
                   onClick={handleModalCancel}
                   className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                >
                   {t('booking.my_bookings.cancel_booking')}
                </button>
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
            onConfirm={confirmModal?.onConfirm || (() => {})}
            onCancel={() => setConfirmModal(null)}
         />
      </div>
   );
}
