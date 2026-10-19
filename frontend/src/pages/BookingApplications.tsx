import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getAdminApplications, decideBooking, deleteBooking, type BookingRow } from '../services/booking';
import StatusModal from '../components/StatusModal';
import ConfirmModal from '../components/ConfirmModal';
import BookingDetailsModal from '../components/BookingDetailsModal';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { FileText, ShieldAlert, Eye, MessageSquare, Search, Trash2 } from 'lucide-react';

const PAGE_SIZE = 10;

const getFileNameFromUrl = (value?: string | null) => {
   if (!value) return '';
   const fileName = value.split('/').pop() || '';
   return fileName ? decodeURIComponent(fileName) : '';
};

export default function BookingApplications() {
   const { t } = useTranslation();
   const [searchParams] = useSearchParams();
   const bookingIdParam = searchParams.get('booking_id');
   const [bookings, setBookings] = useState<BookingRow[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [filterStatus, setFilterStatus] = useState<'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'ALL'>('PENDING');
   const [page, setPage] = useState(1);
   const [searchQuery, setSearchQuery] = useState('');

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
         const response = await getAdminApplications();
         setBookings(response.data);
         setError('');
      } catch (err: any) {
         setError(t('unable_to_load_bookings'));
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
            setFilterStatus('ALL');
         }
      }
   }, [bookingIdParam, bookings]);

   const handleApprove = (bookingId: string) => {
      setConfirmModal({
         open: true,
         title: t('confirm_booking'),
         message: t('confirm_approve_booking'),
         onConfirm: async () => {
            setConfirmModal(null);
            setActionLoading(true);
            try {
               await decideBooking(bookingId, 'APPROVE');
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('approve_success_title'),
                  message: t('decision_success'),
                  onClose: () => loadApplications(),
               });
            } catch (err: any) {
               const errData = err.response?.data;
               const code = errData?.code || errData?.message || 'error';
               if (code === 'insufficient_credits_for_approval' || code === 'insufficient_credits') {
                  const req = errData?.required !== undefined ? Number(errData.required).toFixed(2) : '0.00';
                  const avail = errData?.available !== undefined ? Number(errData.available).toFixed(2) : '0.00';
                  setStatusModal({
                     open: true,
                     type: 'error',
                     title: t('cannot_approve_booking', 'Cannot approve booking'),
                     message: errData?.message || `Applicant has insufficient remaining credit balance (Required: RM ${req}, Available: RM ${avail}).`,
                  });
               } else {
                  setStatusModal({
                     open: true,
                     type: 'error',
                     title: t('approve_failed_title'),
                     message: `${t('booking_action_failed')}: ${code}`,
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
         title: t('delete_booking'),
         message: t('confirm_delete_booking'),
         onConfirm: async () => {
            setConfirmModal(null);
            setActionLoading(true);
            try {
               await deleteBooking(bookingId);
               setStatusModal({
                  open: true,
                  type: 'success',
                  title: t('delete_success_title'),
                  message: t('delete_success_msg'),
                  onClose: () => loadApplications(),
               });
            } catch (err: any) {
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('delete_failed_title'),
                  message: `${t('booking_action_failed')}: ${code}`,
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
         setRejectionError(t('reason_description_placeholder'));
         return;
      }
      if (!rejectId) return;

      setActionLoading(true);
      try {
         await decideBooking(rejectId, 'REJECT', rejectionRemark);
         closeRejectModal();
         setStatusModal({
            open: true,
            type: 'success',
            title: t('reject_success_title'),
            message: t('decision_success'),
            onClose: () => loadApplications(),
         });
      } catch (err: any) {
         const code = err.response?.data?.code || err.response?.data?.message || 'error';
         setStatusModal({
            open: true,
            type: 'error',
            title: t('reject_failed_title'),
            message: `${t('booking_action_failed')}: ${code}`,
         });
      } finally {
         setActionLoading(false);
      }
   };

   // Filtering logic
   const filteredBookings = bookings
      .filter((b) => {
         // Status Filter
         if (filterStatus !== 'ALL' && b.status !== filterStatus) {
            return false;
         }
         // Search Query Filter (Booking ID, User Name, Email, Equipment Name)
         if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const matchRef = b.booking_id.toLowerCase().includes(query);
            const matchUser = b.user?.full_name?.toLowerCase().includes(query) || b.user?.email?.toLowerCase().includes(query);
            const matchEquip = b.equipment?.equipment_name?.toLowerCase().includes(query) || b.equipment?.lab?.lab_name?.toLowerCase().includes(query);
            return matchRef || matchUser || matchEquip;
         }
         return true;
      })
      .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

   // Pagination logic
   const total = filteredBookings.length;
   const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   const handleTabChange = (status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'NO_SHOW' | 'ALL') => {
      setFilterStatus(status);
      setPage(1);
      void loadApplications();
   };

   return (
      <div className="space-y-6">
         {/* Page Header */}
         <div className="flex flex-col gap-4">
            <div className="max-w-2xl">
               <h1 className="text-3xl font-bold text-primary">{t('menu_booking_applications')}</h1>
               <p className="mt-2 text-secondary">
                  {t('booking_applications_desc')}
               </p>
            </div>
         </div>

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
                  {t('try_again')}
               </button>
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

               {/* Table Content */}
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
                              <tr className="bg-slate-50 border-b border-light-gray text-sm font-bold text-secondary">
                                 <th className="px-6 py-4">{t('booking_ref') || 'Booking Ref'}</th>
                                 <th className="px-6 py-4">{t('applicant')}</th>
                                 <th className="px-6 py-4">{t('table_equipment_lab')}</th>
                                 <th className="px-6 py-4">{t('booking_date_time')}</th>
                                 <th className="px-6 py-4 text-right">{t('cost')}</th>
                                 <th className="px-6 py-4">{t('method')}</th>
                                 <th className="px-6 py-4">{t('status')}</th>
                                 <th className="px-6 py-4 text-center">{t('actions')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray text-primary">
                              {paginatedBookings.map((b) => {
                                 const isCredit = b.booking_method === 'CREDIT';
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
                                              onClick={() => setDetailBooking(b)}
                                              className="text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer text-left pb-0.5"
                                           >
                                              {b.booking_id.slice(0, 8)}...
                                           </button>
                                        </td>
                                        <td className="px-6 py-4">
                                           <div className="font-semibold">{b.user?.full_name}</div>
                                           <div className="text-xs text-secondary">{b.user?.email}</div>
                                        </td>
                                       <td className="px-6 py-4">
                                          <div className="font-semibold">{b.equipment?.equipment_name}</div>
                                          <div className="text-xs text-secondary">{b.equipment?.lab?.lab_name} @ {b.equipment?.lab?.location}</div>
                                       </td>
                                       <td className="px-6 py-4">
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
                                       <td className="px-6 py-4">
                                          <span className="font-semibold">{isCredit ? t('lims_credit') : t('payment_proof')}</span>
                                       </td>
                                       <td className="px-6 py-4">
                                           <span className={`inline-flex items-center justify-center w-28 rounded-full border py-1 text-xs font-bold uppercase ${getStatusBadgeStyle(b.status)}`}>
                                              {String(t('status_' + b.status.toLowerCase())).toLocaleUpperCase()}
                                           </span>
                                       </td>
                                       <td className="px-6 py-4">
                                          <div className="flex items-center justify-center gap-2">
                                             <button
                                                onClick={() => setDetailBooking(b)}
                                                title={t('view')}
                                                className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                             >
                                                <Eye size={18} />
                                             </button>
                                             <button
                                                onClick={() => handleDelete(b.booking_id)}
                                                title={t('delete')}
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

         {/* Rejection Remarks Modal */}
         {rejectId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-fade-in">
               <form onSubmit={handleRejectSubmit} className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl animate-scale-up">
                  <div className="flex items-center gap-3 mb-4">
                     <div className="p-2 bg-red/10 text-red rounded-lg">
                        <MessageSquare size={20} />
                     </div>
                     <h3 className="text-xl font-bold text-primary">{t('reject_booking_title')}</h3>
                  </div>

                  {rejectionError && (
                     <div className="mb-4 bg-red/10 text-red text-xs p-3 rounded-lg font-semibold">
                        {rejectionError}
                     </div>
                  )}

                  <label className="block text-sm font-semibold text-secondary mb-2">
                     {t('rejection_reason_label')} *
                  </label>
                  <textarea
                     required
                     rows={4}
                     value={rejectionRemark}
                     onChange={(e) => setRejectionRemark(e.target.value)}
                     placeholder={t('specify_rejection_reason')}
                     className="w-full border border-light-gray rounded-lg p-3 text-sm text-primary bg-field focus:border-red focus:outline-none resize-none"
                  />

                  <div className="flex justify-end gap-2.5 mt-6">
                     <button
                        type="button"
                        onClick={closeRejectModal}
                        className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                     >
                        {t('close')}
                     </button>
                     <button
                        type="submit"
                        disabled={actionLoading}
                        className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                     >
                        {t('reject')}
                     </button>
                  </div>
               </form>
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
                        setDetailBooking(null);
                        openRejectModal(id);
                     }}
                     className="px-4 py-2 bg-red-max text-white hover:bg-red text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                  >
                     {t('reject')}
                  </button>
                  <button
                     onClick={() => {
                        const id = detailBooking.booking_id;
                        setDetailBooking(null);
                        handleApprove(id);
                     }}
                     className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
                  >
                     {t('approve')}
                  </button>
               </>
            )}
            <button
               type="button"
               onClick={() => setDetailBooking(null)}
               className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer active:scale-95 transition"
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
