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
import { getUser } from '../services/auth.storage';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import {
   Calendar,
   Eye,
   Mail,
   FileText,
   Search,
} from 'lucide-react';

const PAGE_SIZE = 10;
const STUDENT_AND_STAFF_ROLES = ['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT', 'STAFF'];






export default function MyBookings() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const location = useLocation();
   const currentUser = getUser();
   const isInternal = currentUser?.role ? STUDENT_AND_STAFF_ROLES.includes(currentUser.role) || currentUser.role === 'LAB_ADMIN' || currentUser.role === 'SUPER_ADMIN' : false;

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

   const [filterStatus, setFilterStatus] = useState<'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'ALL'>('PENDING');
   const [searchQuery, setSearchQuery] = useState('');

   const loadHistory = async () => {
      setLoading(true);
      try {
         const res = await getMyHistory();
         setBookings(res.data);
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
         setError(t('unable_to_load_bookings'));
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
         ? t('confirm_cancel_approved')
         : t('confirm_cancel_pending');

      setConfirmModal({
         open: true,
         title: t('cancel_booking'),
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
                  title: t('status_cancelled'),
                  message: t('cancel_success'),
                  onClose: () => {
                     loadHistory();
                  }
               });
            } catch (err: any) {
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               const errMsg = code === 'cancellation_too_late'
                  ? t('cancellation_too_late_err')
                  : t('cancellation_failed_err', { error: code });
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('cancel_booking'),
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

   // ==========================================
   const getFileNameFromUrl = (value?: string | null) => {
      if (!value) return '';
      const fileName = value.split('/').pop() || '';
      return fileName ? decodeURIComponent(fileName) : '';
   };

     // Filtering logic
     const filteredBookings = bookings
        .filter((b) => {
           // Status Filter
           if (filterStatus !== 'ALL' && b.status !== filterStatus) {
              return false;
           }
            // Search Query Filter (Booking ID, Equipment name, Lab name, Category)
            if (searchQuery.trim()) {
               const query = searchQuery.toLowerCase();
               const matchRef = b.booking_id.toLowerCase().includes(query);
               const matchEquip = b.equipment?.equipment_name?.toLowerCase().includes(query) ||
                  b.equipment?.lab?.lab_name?.toLowerCase().includes(query) ||
                  b.equipment?.category?.toLowerCase().includes(query);
               return matchRef || matchEquip;
            }
           return true;
        })
        .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

     // Pagination & sorting logic
     const total = filteredBookings.length;
     const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

      const handleTabChange = (status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'ALL') => {
         setFilterStatus(status);
         setPage(1);
         void loadHistory();
      };

      const handleBookAgain = () => {
         if (!selectedBooking) return;
         navigate('/book-equipment', { state: { bookingToRepeat: selectedBooking } });
         setSelectedBooking(null);
      };

   return (
      <div className="flex flex-col gap-6">
         {/* Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('menu_my_bookings')}</h1>
            <p className="mt-1 text-secondary">
               {t('my_bookings_desc')}
            </p>
         </div>

         {/* Content */}
         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red-max p-6">
               <p className="font-semibold text-lg">{error}</p>
               <button onClick={loadHistory} className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer">
                  {t('try_again')}
               </button>
            </div>
         ) : bookings.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-secondary">
               <Calendar size={48} className="mb-4 opacity-50" />
               <p className="text-lg">{t('no_bookings_submitted')}</p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
               {/* Filter and Search Bar Combined inside the table card */}
               <div className="p-6 border-b border-light-gray flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Tabs */}
                  <div className="flex border-b border-light-gray">
                     {(['PENDING', 'APPROVED', 'COMPLETED', 'NO_SHOW', 'CANCELLED', 'REJECTED', 'EXPIRED', 'ALL'] as const).map((status) => (
                        <button
                           key={status}
                           onClick={() => handleTabChange(status)}
                           className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                              filterStatus === status
                                 ? 'border-primary text-primary'
                                 : 'border-transparent text-secondary hover:text-primary'
                           }`}
                        >
                           {String(
                              status === 'ALL'
                                 ? t('tab_all')
                                 : status === 'PENDING'
                                 ? t('pending')
                                 : status === 'APPROVED'
                                 ? t('status_approved')
                                 : status === 'COMPLETED'
                                 ? t('status_completed')
                                 : status === 'REJECTED'
                                 ? t('status_rejected')
                                 : status === 'CANCELLED'
                                 ? t('status_cancelled')
                                 : status === 'NO_SHOW'
                                 ? t('status_no_show')
                                 : t('expired')
                           ).toLocaleUpperCase()}
                           {bookings.filter((b) => status === 'ALL' || b.status === status).length > 0 && (
                              <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                                 status === 'PENDING'
                                    ? 'bg-yellow/20 text-yellow'
                                    : status === 'APPROVED'
                                    ? 'bg-green/20 text-green'
                                    : status === 'COMPLETED'
                                    ? 'bg-light-teal text-teal'
                                    : status === 'REJECTED'
                                    ? 'bg-red/20 text-red'
                                    : status === 'CANCELLED'
                                    ? 'bg-orange/20 text-orange'
                                    : status === 'NO_SHOW'
                                    ? 'bg-light-indigo text-indigo'
                                    : status === 'EXPIRED'
                                    ? 'bg-brown/20 text-brown'
                                    : 'bg-slate-200 text-slate-700'
                              }`}>
                                 {bookings.filter((b) => status === 'ALL' || b.status === status).length}
                              </span>
                           )}
                        </button>
                     ))}
                  </div>

                  {/* Search Input */}
                  <div className="flex-1 max-w-md relative w-full">
                     <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-secondary pointer-events-none">
                        <Search size={18} />
                     </span>
                     <input
                        type="text"
                        placeholder={t('search_booking_placeholder')}
                        value={searchQuery}
                        onChange={(e) => {
                           setSearchQuery(e.target.value);
                           setPage(1);
                        }}
                        className="w-full rounded-xl border border-light-gray bg-white pl-11 pr-4 py-3 text-primary focus:border-primary focus:outline-none transition"
                     />
                  </div>
               </div>

               {filteredBookings.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-secondary p-6">
                     <FileText size={48} className="mb-4 opacity-50" />
                     <p className="text-lg">{t('no_bookings_found_apps')}</p>
                  </div>
               ) : (
                  <>
                     <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-sm font-bold text-secondary">
                           <th className="px-6 py-4">{t('booking_ref') || 'Booking Ref'}</th>
                           <th className="px-6 py-4">{t('equipment')}</th>
                           <th className="px-6 py-4">{t('lab_location_header')}</th>
                           <th className="px-6 py-4">{t('booking_date_time')}</th>
                           <th className="px-6 py-4 text-right">{t('cost')}</th>
                           <th className="px-6 py-4">{t('method')}</th>
                           <th className="px-6 py-4">{t('status')}</th>
                           <th className="px-6 py-4 text-center">{t('actions')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray text-primary">
                        {paginatedBookings.map((b) => {
                           const getStatusBadgeStyle = (status: string) => {
                              switch (status) {
                                 case 'APPROVED':
                                    return 'bg-light-green text-green border-green';
                                 case 'COMPLETED':
                                    return 'bg-light-teal text-teal border-teal';
                                 case 'REJECTED':
                                    return 'bg-light-red text-red border-red';
                                 case 'CANCELLED':
                                    return 'bg-light-orange text-orange border-orange';
                                 case 'NO_SHOW':
                                    return 'bg-light-indigo text-indigo border-indigo';
                                 case 'EXPIRED':
                                    return 'bg-light-brown text-brown border-brown';
                                 case 'PENDING':
                                 default:
                                    return 'bg-light-yellow text-yellow border-yellow';
                              }
                           };

                           return (
                              <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                 <td className="px-6 py-4 font-mono text-sm whitespace-nowrap">
                                    <button
                                       onClick={() => setSelectedBooking(b)}
                                       className="text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer text-left pb-0.5"
                                    >
                                       {b.booking_id.slice(0, 8)}...
                                    </button>
                                 </td>
                                 <td className="px-6 py-4 text-primary font-semibold">
                                    {b.equipment?.equipment_name}
                                 </td>
                                 <td className="px-6 py-4 text-primary">
                                    <div className="font-semibold">{b.equipment?.lab?.lab_name}</div>
                                    <div className="text-xs text-secondary">{b.equipment?.lab?.location}</div>
                                 </td>
                                 <td className="px-6 py-4 text-primary">
                                    <div className="font-semibold">{formatDate(b.start_time)}</div>
                                    <div className="text-xs text-secondary">
                                       {new Date(b.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(b.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </div>
                                    {b.num_samples && (
                                       <div className="mt-1 text-primary text-xs font-semibold bg-primary/10 rounded px-1.5 py-0.5 w-max">
                                          {b.num_samples} {t('samples')}
                                       </div>
                                    )}
                                 </td>
                                 <td className="px-6 py-4 text-right font-semibold text-primary">
                                    RM {Number(b.cost).toFixed(2)}
                                 </td>
                                 <td className="px-6 py-4 text-primary font-semibold">
                                    {b.booking_method === 'CREDIT' ? t('lims_credit') : t('payment_proof')}
                                 </td>
                                 <td className="px-6 py-4">
                                    <div className="flex flex-col gap-1">
                                        <span className={`inline-flex items-center justify-center w-28 rounded-full border py-1 text-xs font-bold uppercase ${getStatusBadgeStyle(b.status)}`}>
                                           {String(t('status_' + b.status.toLowerCase())).toLocaleUpperCase()}
                                        </span>
                                    </div>
                                 </td>
                                 <td className="px-6 py-4">
                                    <div className="flex items-center justify-center gap-2">
                                       <button
                                          onClick={() => setSelectedBooking(b)}
                                          disabled={actionLoading}
                                          title={t('view_details')}
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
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

               <TablePagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  onPageChange={setPage}
                  onPrev={() => setPage((p) => Math.max(p - 1, 1))}
                  onNext={() => setPage((p) => Math.min(p + 1, Math.ceil(total / PAGE_SIZE)))}
               />
            </>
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
                  className="px-4 py-2 border border-light-gray bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
               >
                  <Mail size={14} /> {t('contact_pic')}
               </button>
            )}

             {(selectedBooking?.status === 'EXPIRED' ||
                (selectedBooking?.status === 'PENDING' && new Date(selectedBooking.start_time) < new Date())) && (
                <button
                   type="button"
                   onClick={handleBookAgain}
                   className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                >
                   {t('book_again')}
                </button>
             )}

             {selectedBooking?.status === 'REJECTED' && canModifyRejected(selectedBooking.start_time) && (
                <button
                   type="button"
                   onClick={handleModalModify}
                   className="px-4 py-2 bg-light-indigo text-indigo hover:bg-light-gray text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                >
                   {t('modify_booking')}
                </button>
             )}

             {((selectedBooking?.status === 'PENDING' && new Date(selectedBooking.start_time) >= new Date()) ||
                (selectedBooking?.status === 'APPROVED' && canCancelApproved(selectedBooking.start_time))) && (
                <button
                   type="button"
                   onClick={handleModalCancel}
                   className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer flex items-center gap-1.5 active:scale-95 transition"
                >
                   {t('cancel_booking')}
                </button>
             )}

            <button
               type="button"
               onClick={() => setSelectedBooking(null)}
               className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
            >
               {t('close')}
            </button>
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
