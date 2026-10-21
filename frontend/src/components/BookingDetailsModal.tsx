import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Loader2, Copy, Check } from 'lucide-react';
import type { BookingRow } from '../services/booking';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import { getUser } from '../services/auth.storage';

export type BookingDetailsModalProps = {
   booking: BookingRow | null;
   isOpen: boolean;
   onClose: () => void;
   loading?: boolean;
   error?: string | null;
   children?: React.ReactNode;
   isAdmin?: boolean;
};

const getFileNameFromUrl = (value?: string | null) => {
   if (!value) return '';
   const fileName = value.split('/').pop() || '';
   return fileName ? decodeURIComponent(fileName) : '';
};

const getUserRoleName = (booking?: BookingRow | null) => {
   if (!booking) return 'N/A';
   const user = booking.user;
   const rawRole =
      (typeof (user as any)?.role === 'string'
         ? (user as any).role
         : user?.role?.role_name) ||
      (booking as any).user_role ||
      (booking as any).role;

   if (rawRole) {
      return String(rawRole).replace(/_/g, ' ');
   }

   // Fallback to session user if viewing own booking
   const currentUser = getUser();
   if (currentUser?.role && (!booking.user_id || booking.user_id === currentUser.user_id)) {
      return String(currentUser.role).replace(/_/g, ' ');
   }

   return 'N/A';
};

const getApplicantName = (booking?: BookingRow | null) => {
   if (booking?.user?.full_name) return booking.user.full_name;
   const currentUser = getUser();
   if (currentUser?.full_name && (!booking?.user_id || booking.user_id === currentUser.user_id)) {
      return currentUser.full_name;
   }
   return 'N/A';
};

export default function BookingDetailsModal({
   booking,
   isOpen,
   onClose,
   loading = false,
   error = null,
   children,
   isAdmin = false,
}: BookingDetailsModalProps) {
   const { t } = useTranslation();
   const [copied, setCopied] = useState(false);

   const handleCopyRef = () => {
      if (!booking?.booking_id) return;
      navigator.clipboard.writeText(booking.booking_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
   };

   if (!isOpen) return null;

   return (
      <div 
         className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto" 
         onClick={onClose}
      >
         <div 
            className="w-full max-w-2xl bg-white rounded-2xl p-6 shadow-2xl my-8 relative max-h-[95vh] overflow-y-auto calendar-scrollbar" 
            onClick={(e) => e.stopPropagation()}
         >


            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
               <h3 className="text-xl font-bold text-primary flex items-center gap-2">
                  {t('booking_details') || 'Booking Details'}
               </h3>
               {!loading && !error && booking && (
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1 w-fit select-none">
                     <div className="text-[9px] text-secondary uppercase font-bold tracking-wider">
                        {t('booking_ref') || 'Ref'}
                     </div>
                     <div className="h-3 w-px bg-slate-200"></div>
                     <code className="text-xs font-mono text-primary font-semibold select-all">
                        {booking.booking_id}
                     </code>
                     <button
                        onClick={handleCopyRef}
                        type="button"
                        className="p-1 rounded text-secondary hover:text-primary hover:bg-slate-200/50 transition cursor-pointer active:scale-95 ml-0.5 flex items-center justify-center"
                        title="Copy Reference ID"
                     >
                        {copied ? (
                           <Check size={12} className="text-green font-bold animate-scale-up" />
                        ) : (
                           <Copy size={12} />
                        )}
                     </button>
                  </div>
               )}
            </div>

            {loading && (
               <div className="flex flex-col items-center justify-center py-12 space-y-4">
                  <Loader2 className="animate-spin text-primary" size={32} />
                  <span className="text-sm font-semibold text-secondary">{t('loading') || 'Loading details...'}</span>
               </div>
            )}

            {error && (
               <div className="text-center py-12 text-red font-semibold">
                  {error}
               </div>
            )}

            {!loading && !error && booking && (
               <div className="space-y-6">
                  {/* Equipment Information */}
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                     <h4 className="font-bold text-xs uppercase text-secondary tracking-wider mb-3">{t('equipment') || 'Equipment'}</h4>
                     <div className="flex gap-4 items-center">
                        {booking.equipment?.image_url && (
                           <img
                              src={`http://localhost:3000${booking.equipment.image_url}`}
                              alt={booking.equipment.equipment_name}
                              className="w-30 h-25 object-cover rounded-lg border border-light-gray bg-white shrink-0 shadow-sm"
                           />
                        )}
                        <div className="space-y-1">
                           <div className="font-bold text-primary text-lg">{booking.equipment?.equipment_name}</div>
                           <div className="text-sm font-semibold text-secondary">{booking.equipment?.lab?.lab_name}</div>
                           <div className="text-sm text-secondary">{booking.equipment?.lab?.location}</div>
                        </div>
                     </div>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                      {(isAdmin || !!booking.user || !!getUser()) && (
                         <>
                            <div>
                               <span className="block text-sm font-semibold text-secondary mb-1">{t('applicant') || 'Applicant'}</span>
                               <span className="block text-base font-bold text-primary leading-tight">{getApplicantName(booking)}</span>
                            </div>
                            <div>
                               <span className="block text-sm font-semibold text-secondary mb-1">{t('role_label_static') || 'Role'}</span>
                               <span className="block text-base font-bold text-primary leading-tight">{getUserRoleName(booking)}</span>
                            </div>
                         </>
                      )}
                      <div>
                         <span className="block text-sm font-semibold text-secondary mb-1">{t('project_title') || 'Project Title'}</span>
                         <span className="block text-base font-bold text-primary leading-tight break-words">{booking.project_title}</span>
                      </div>
                      {booking.supervisor && (
                         <div>
                            <span className="block text-sm font-semibold text-secondary mb-1">{t('supervisor_req') || 'Supervisor'}</span>
                            <span className="block text-base font-bold text-primary leading-tight break-words">{booking.supervisor}</span>
                         </div>
                      )}
                     <div>
                        <span className="block text-sm font-semibold text-secondary mb-1">{t('date') || 'Date'}</span>
                        <span className="block text-base font-bold text-primary">{formatDate(booking.start_time)}</span>
                     </div>
                     <div>
                        <span className="block text-sm font-semibold text-secondary mb-1">{t('time_slot') || 'Time Slot'}</span>
                        <span className="block text-base font-bold text-primary">
                           {new Date(booking.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(booking.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                        </span>
                     </div>
                     <div>
                        <span className="block text-sm font-semibold text-secondary mb-1">{t('cost') || 'Cost'}</span>
                        <span className="block text-base font-bold text-primary">RM {Number(booking.cost).toFixed(2)}</span>
                     </div>
                     {booking.num_samples && (
                        <div>
                           <span className="block text-sm font-semibold text-secondary mb-1">{t('num_samples') || 'Number of Samples'}</span>
                           <span className="block text-base font-bold text-primary">{booking.num_samples}</span>
                        </div>
                     )}
                     <div>
                        <span className="block text-sm font-semibold text-secondary mb-1">{t('payment_method') || 'Payment Method'}</span>
                        <span className="block text-base font-bold text-primary">
                           {booking.booking_method === 'CREDIT' ? t('lims_credit') || 'LIMS Credit' : t('payment_proof') || 'Payment Proof'}
                        </span>
                     </div>
                  </div>

                  {/* Uploaded Documents */}
                  <div className="space-y-3">
                     <span className="block text-sm text-secondary font-semibold">{t('uploaded_documents') || 'Uploaded Documents'}</span>
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Payment Proof / Receipt */}
                        {booking.booking_method === 'PAYMENT_PROOF' && (
                           <div className="flex items-center justify-between p-3 rounded-lg border border-light-gray bg-field">
                              <div className="flex items-center gap-2 min-w-0">
                                 <FileText size={18} className="text-primary shrink-0" />
                                 <div className="text-xs truncate">
                                    <span className="font-bold block text-primary">{t('payment_receipt_req') || 'Payment Receipt'}</span>
                                 </div>
                              </div>
                              {booking.payment_proof_url ? (
                                 <a
                                    href={`http://localhost:3000${booking.payment_proof_url}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs bg-primary text-white font-bold px-3 py-1.5 rounded hover:bg-selected transition cursor-pointer shrink-0 ml-2 active:scale-95"
                                 >
                                    {t('view_receipt') || 'View'}
                                 </a>
                              ) : (
                                 <span className="text-xs text-red font-semibold shrink-0 ml-2">{t('missing_proof') || 'Missing'}</span>
                              )}
                           </div>
                        )}

                        {/* Supporting Document */}
                        <div className={`flex items-center justify-between p-3 rounded-lg border border-light-gray bg-field ${booking.booking_method !== 'PAYMENT_PROOF' ? 'col-span-2' : ''}`}>
                           <div className="flex items-center gap-2 min-w-0">
                              <FileText size={18} className="text-secondary shrink-0" />
                              <div className="text-xs min-w-0 flex-1">
                                 <span className="font-bold block text-primary">{t('supporting_document') || 'Supporting Document'}</span>
                                 <span className="text-xs text-secondary truncate block">
                                    {booking.supporting_document_url
                                       ? getFileNameFromUrl(booking.supporting_document_url)
                                       : t('no_doc_uploaded') || 'None'}
                                 </span>
                              </div>
                           </div>
                           {booking.supporting_document_url && (
                              <a
                                 href={`http://localhost:3000${booking.supporting_document_url}`}
                                 target="_blank"
                                 rel="noreferrer"
                                 className="text-xs bg-primary text-white font-bold px-3 py-1.5 rounded hover:bg-selected transition cursor-pointer shrink-0 ml-2 active:scale-95"
                              >
                                 {t('view_document') || 'View'}
                              </a>
                           )}
                        </div>
                     </div>
                  </div>

                  {/* Status */}
                  <div className="space-y-3">
                     <div>
                        <span className="block text-sm font-semibold text-secondary">{t('status') || 'Status'}</span>
                        <div className="flex flex-wrap items-center gap-3 mt-1.5">
                           <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                              booking.status === 'APPROVED' ? 'bg-light-green text-green' :
                              booking.status === 'REJECTED' ? 'bg-light-red text-red' :
                              booking.status === 'CANCELLED' ? 'bg-light-orange text-orange' :
                              booking.status === 'EXPIRED' ? 'bg-light-brown text-brown border-brown' :
                              booking.status === 'COMPLETED' ? 'bg-light-teal text-teal' :
                              booking.status === 'NO_SHOW' ? 'bg-light-indigo text-indigo' :
                              'bg-light-yellow text-yellow border-yellow'
                           }`}>
                              {t('status_' + booking.status.toLowerCase())}
                           </span>
                           <span className="text-xs text-primary font-medium">
                              {t('submitted_at') || 'Submitted At'}: {formatDatetime(booking.submitted_at)}
                           </span>
                           {(booking.status === 'APPROVED' || booking.status === 'COMPLETED' || booking.status === 'NO_SHOW') && booking.approved_at && (
                              <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                 {t('approved_at') || 'Approved At'}: {formatDatetime(booking.approved_at)}
                              </span>
                           )}
                           {booking.status === 'REJECTED' && booking.rejected_at && (
                              <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                 {t('rejected_at') || 'Rejected At'}: {formatDatetime(booking.rejected_at)}
                              </span>
                           )}
                           {booking.status === 'CANCELLED' && booking.cancelled_at && (
                              <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                 {t('cancelled_at') || 'Cancelled At'}: {formatDatetime(booking.cancelled_at)}
                              </span>
                           )}
                           {booking.status === 'EXPIRED' && booking.expired_at && (
                              <span className="text-xs text-primary font-medium border-l border-yellow pl-3">
                                 {t('expired_at') || 'Expired At'}: {formatDatetime(booking.expired_at)}
                              </span>
                           )}
                        </div>
                        {(booking.status === 'REJECTED' || booking.status === 'EXPIRED') && (booking.remark || booking.status === 'EXPIRED') && (
                           <div className={`p-3 rounded-lg border text-sm mt-3 ${booking.status === 'EXPIRED' ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-light-red border-red text-red-max'}`}>
                              {booking.remark || t('booking_expired_remark')}
                           </div>
                        )}
                     </div>

                     {/* Footer Actions */}
                     <div className="flex gap-2.5 justify-end pt-6 border-t border-light-gray">
                        {children ? (
                           children
                        ) : (
                           <button
                              type="button"
                              onClick={onClose}
                              className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer active:scale-95 transition"
                           >
                              {t('close') || 'Close'}
                           </button>
                        )}
                     </div>
                  </div>
               </div>
            )}
         </div>
      </div>
   );
}
