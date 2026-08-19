import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdminApplications, decideBooking, deleteBooking, type BookingRow } from '../services/booking';
import StatusModal from '../components/StatusModal';
import ConfirmModal from '../components/ConfirmModal';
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
   const [bookings, setBookings] = useState<BookingRow[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [filterStatus, setFilterStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'ALL'>('PENDING');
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
               const code = err.response?.data?.code || err.response?.data?.message || 'error';
               setStatusModal({
                  open: true,
                  type: 'error',
                  title: t('approve_failed_title'),
                  message: `${t('booking_action_failed')}: ${code}`,
               });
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
         // Search Query Filter (User Name, Email, Equipment Name)
         if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            const matchUser = b.user?.full_name?.toLowerCase().includes(query) || b.user?.email?.toLowerCase().includes(query);
            const matchEquip = b.equipment?.equipment_name?.toLowerCase().includes(query) || b.equipment?.lab?.lab_name?.toLowerCase().includes(query);
            const matchProject = b.project_title?.toLowerCase().includes(query) || b.supervisor?.toLowerCase().includes(query);
            return matchUser || matchEquip || matchProject;
         }
         return true;
      })
      .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

   // Pagination logic
   const total = filteredBookings.length;
   const paginatedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   const handleTabChange = (status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'ALL') => {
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
                     {(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'ALL'] as const).map((status) => (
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
                                 : status === 'REJECTED'
                                 ? t('status_rejected')
                                 : status === 'CANCELLED'
                                 ? t('status_cancelled')
                                 : t('expired')
                           ).toLocaleUpperCase()}
                           {bookings.filter((b) => status === 'ALL' || b.status === status).length > 0 && (
                              <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                                 status === 'PENDING'
                                    ? 'bg-yellow/20 text-yellow'
                                    : status === 'APPROVED'
                                    ? 'bg-green/20 text-green'
                                    : status === 'REJECTED'
                                    ? 'bg-red/20 text-red'
                                    : status === 'CANCELLED'
                                    ? 'bg-orange/20 text-orange'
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
                        placeholder={t('search_placeholder_booking_apps')}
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
                                       case 'REJECTED':
                                          return 'bg-light-red text-red border-red';
                                       case 'CANCELLED':
                                          return 'bg-light-orange text-orange border-orange';
                                       case 'EXPIRED':
                                          return 'bg-light-brown text-brown border-brown';
                                       case 'PENDING':
                                       default:
                                          return 'bg-light-yellow text-yellow border-yellow';
                                    }
                                 };
                                  return (
                                    <tr key={b.booking_id} className="hover:bg-slate-50/50 transition">
                                       <td className="px-6 py-4">
                                          <div className="font-semibold">{b.user?.full_name}</div>
                                          <div className="text-sm text-secondary mt-0.5">{b.user?.email}</div>
                                       </td>
                                       <td className="px-6 py-4">
                                          <div className="font-semibold">{b.equipment?.equipment_name}</div>
                                          <div className="text-sm text-secondary mt-0.5">{b.equipment?.lab?.lab_name} @ {b.equipment?.lab?.location}</div>
                                       </td>
                                       <td className="px-6 py-4">
                                          <div className="font-semibold">{formatDate(b.start_time)}</div>
                                          <div className="mt-0.5 text-secondary text-sm ">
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
                                          <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold w-max uppercase ${getStatusBadgeStyle(b.status)}`}>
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
         {detailBooking && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
               <div className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl my-8 relative max-h-[95vh] overflow-y-auto calendar-scrollbar">
                  <h3 className="text-xl font-bold text-primary mb-6 flex items-center gap-2">
                     {t('booking_details')}
                  </h3>

                  <div className="space-y-6">
                     {/* Equipment Information */}
                     <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                        <h4 className="font-bold text-xs uppercase text-secondary tracking-wider mb-3">{t('equipment')}</h4>
                        <div className="flex gap-4 items-center">
                           {detailBooking.equipment?.image_url && (
                              <img
                                 src={`http://localhost:3000${detailBooking.equipment.image_url}`}
                                 alt={detailBooking.equipment.equipment_name}
                                 className="w-30 h-25 object-cover rounded-lg border border-light-gray bg-white shrink-0 shadow-sm"
                              />
                           )}
                           <div className="space-y-1">
                              <div className="font-bold text-primary text-lg">{detailBooking.equipment?.equipment_name}</div>
                              <div className="text-sm font-semibold text-secondary">{detailBooking.equipment?.lab?.lab_name}</div>
                              <div className="text-sm text-secondary">{detailBooking.equipment?.lab?.location}</div>
                           </div>
                        </div>
                     </div>

                     {/* Details Grid */}
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('applicant')}</span>
                           <span className="block text-base font-bold text-primary leading-tight">{detailBooking.user?.full_name}</span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('role_label_static')}</span>
                           <span className="block text-base font-bold text-primary leading-tight">{detailBooking.user?.role?.role_name.replace('_', ' ')}</span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('project_title')}</span>
                           <span className="block text-base font-bold text-primary leading-tight break-words">{detailBooking.project_title}</span>
                        </div>
                        {detailBooking.user?.role?.role_name !== 'EXTERNAL_USER' && (
                           <div>
                              <span className="block text-sm font-semibold text-secondary mb-1">{t('supervisor_req')}</span>
                              <span className="block text-base font-bold text-primary leading-tight break-words">{detailBooking.supervisor}</span>
                           </div>
                        )}
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('date')}</span>
                           <span className="block text-base font-bold text-primary">{formatDate(detailBooking.start_time)}</span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('time_slot')}</span>
                           <span className="block text-base font-bold text-primary">
                              {new Date(detailBooking.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(detailBooking.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                           </span>
                        </div>
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('cost')}</span>
                           <span className="block text-base font-bold text-primary">RM {Number(detailBooking.cost).toFixed(2)}</span>
                        </div>
                        {detailBooking.num_samples && (
                           <div>
                              <span className="block text-sm font-semibold text-secondary mb-1">{t('num_samples')}</span>
                              <span className="block text-base font-bold text-primary">{detailBooking.num_samples}</span>
                           </div>
                        )}
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('payment_method')}</span>
                           <span className="block text-base font-bold text-primary">
                              {detailBooking.booking_method === 'CREDIT' ? t('lims_credit') : t('payment_proof')}
                           </span>
                        </div>
                     </div>

                     {/* Uploaded Documents */}
                     <div className="space-y-3">
                        <span className="block text-sm text-secondary font-semibold">{t('uploaded_documents')}</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                           {/* Payment Proof / Receipt */}
                           {detailBooking.booking_method === 'PAYMENT_PROOF' && (
                              <div className="flex items-center justify-between p-3 rounded-lg border border-light-gray bg-field">
                                 <div className="flex items-center gap-2 min-w-0">
                                    <FileText size={18} className="text-primary shrink-0" />
                                    <div className="text-xs truncate">
                                       <span className="font-bold block text-primary">{t('payment_receipt_req')}</span>
                                    </div>
                                 </div>
                                 {detailBooking.payment_proof_url ? (
                                    <a
                                       href={`http://localhost:3000${detailBooking.payment_proof_url}`}
                                       target="_blank"
                                       rel="noreferrer"
                                       className="text-xs bg-primary text-white font-bold px-3 py-1.5 rounded hover:bg-selected transition cursor-pointer shrink-0 ml-2 active:scale-95"
                                    >
                                       {t('view_receipt')}
                                    </a>
                                 ) : (
                                    <span className="text-xs text-red font-semibold shrink-0 ml-2">{t('missing_proof')}</span>
                                 )}
                              </div>
                           )}

                           {/* Supporting Document */}
                           <div className={`flex items-center justify-between p-3 rounded-lg border border-light-gray bg-field ${detailBooking.booking_method !== 'PAYMENT_PROOF' ? 'col-span-2' : ''}`}>
                              <div className="flex items-center gap-2 min-w-0">
                                 <FileText size={18} className="text-secondary shrink-0" />
                                 <div className="text-xs min-w-0 flex-1">
                                    <span className="font-bold block text-primary">{t('supporting_document')}</span>
                                    <span className="text-xs text-secondary truncate block">
                                       {detailBooking.supporting_document_url
                                          ? getFileNameFromUrl(detailBooking.supporting_document_url)
                                          : t('no_doc_uploaded')}
                                    </span>
                                 </div>
                              </div>
                              {detailBooking.supporting_document_url && (
                                 <a
                                    href={`http://localhost:3000${detailBooking.supporting_document_url}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs bg-primary text-white font-bold px-3 py-1.5 rounded hover:bg-selected transition cursor-pointer shrink-0 ml-2 active:scale-95"
                                 >
                                    {t('view_document')}
                                 </a>
                              )}
                           </div>
                        </div>
                     </div>

                     {/* Status & Remarks */}
                     <div className="space-y-3">
                        <div>
                           <span className="block text-sm font-semibold text-secondary">{t('status')}</span>
                           <div className="flex flex-wrap items-center gap-3 mt-1.5">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                                 detailBooking.status === 'APPROVED' ? 'bg-light-green text-green' :
                                 detailBooking.status === 'REJECTED' ? 'bg-light-red text-red' :
                                 detailBooking.status === 'CANCELLED' ? 'bg-light-orange text-orange' :
                                 detailBooking.status === 'EXPIRED' ? 'bg-light-brown text-brown border-brown' :
                                 'bg-light-yellow text-yellow border-yellow'
                              }`}>
                                 {t('status_' + detailBooking.status.toLowerCase())}
                              </span>
                              <span className="text-xs text-primary font-medium">
                                 {t('submitted_at')}: {formatDatetime(detailBooking.submitted_at)}
                              </span>
                              {detailBooking.status === 'APPROVED' && detailBooking.approved_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('approved_at')}: {formatDatetime(detailBooking.approved_at)}
                                 </span>
                              )}
                              {detailBooking.status === 'REJECTED' && detailBooking.rejected_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('rejected_at')}: {formatDatetime(detailBooking.rejected_at)}
                                 </span>
                              )}
                              {detailBooking.status === 'CANCELLED' && detailBooking.cancelled_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('cancelled_at')}: {formatDatetime(detailBooking.cancelled_at)}
                                 </span>
                              )}
                              {detailBooking.status === 'EXPIRED' && detailBooking.expired_at && (
                                 <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                    {t('expired_at')}: {formatDatetime(detailBooking.expired_at)}
                                 </span>
                              )}
                           </div>
                        </div>

                        {(detailBooking.status === 'REJECTED' || detailBooking.status === 'EXPIRED') && (detailBooking.remark || detailBooking.status === 'EXPIRED') && (
                           <div className={`p-3 rounded-lg border text-sm ${detailBooking.status === 'EXPIRED' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-light-red border-red text-red-max'}`}>
                              <strong className="block mb-1">{t('remark')}:</strong>
                              {detailBooking.remark || t('booking_expired_remark')}
                           </div>
                        )}
                     </div>

                     {/* Action Buttons for Details Modal */}
                     <div className="flex gap-2.5 justify-end pt-6 border-t border-light-gray">
                        {detailBooking.status === 'PENDING' && (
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
                     </div>
                  </div>
               </div>
            </div>
         )}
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
