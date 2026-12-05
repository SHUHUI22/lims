import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
   FileText,
   Loader2,
   Check,
   X,
   Microscope,
   MapPin,
   TestTubeDiagonal,
   Calendar,
   Clock,
   DollarSign,
   CreditCard,
   User,
   UserCheck,
   Layers,
   BookOpen,
   AlertCircle,
   ExternalLink,
   Download,
   Paperclip,
   Receipt,
   Hash,
   Activity,
} from 'lucide-react';
import { parseSupportingDocItems, parsePaymentProof, type BookingRow } from '../services/booking';
import { formatDate, formatDatetime } from '../utils/dateUtils';
import { getUser } from '../services/auth.storage';
import { resolveAssetUrl } from '../services/auth.api';
import ImagePreviewModal from './ImagePreviewModal';

export type BookingDetailsModalProps = {
   booking: BookingRow | null;
   isOpen: boolean;
   onClose: () => void;
   loading?: boolean;
   error?: string | null;
   children?: React.ReactNode;
   isAdmin?: boolean;
};

const getUserRoleName = (booking?: BookingRow | null, t?: any) => {
   if (!booking) return 'N/A';
   const user = booking.user;
   const rawRole =
      (typeof (user as any)?.role === 'string'
         ? (user as any).role
         : user?.role?.role_name) ||
      (booking as any).user_role ||
      (booking as any).role ||
      ((!booking.user_id || booking.user_id === getUser()?.user_id) ? getUser()?.role : null);

   if (!rawRole) return 'N/A';

   const cleanRole = String(rawRole).trim();
   const key = `roles.${cleanRole.toLowerCase()}`;
   if (t) {
      const translated = t(key);
      if (translated && translated !== key) {
         return translated;
      }
   }

   return cleanRole
      .replace(/_/g, ' ')
      .toLowerCase()
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
};

const getApplicantName = (booking?: BookingRow | null) => {
   if (booking?.user?.full_name) return booking.user.full_name;
   const currentUser = getUser();
   if (currentUser?.full_name && (!booking?.user_id || booking.user_id === currentUser.user_id)) {
      return currentUser.full_name;
   }
   return 'N/A';
};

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

const getFormattedRemark = (remark?: string | null, status?: string, t?: any) => {
   const clean = (remark || '').trim();
   if (!clean) {
      if (status === 'EXPIRED') {
         return t ? t('booking.details.expired_before_approval', 'Booking session passed before approval.') : 'Booking session passed before approval.';
      }
      return null;
   }
   if (clean.toLowerCase() === 'booking_expired' || clean.toLowerCase() === 'booking_expired_remark') {
      return t ? t('booking.details.expired_before_approval', 'Booking session passed before approval.') : 'Booking session passed before approval.';
   }
   if (/^[a-z0-9_]+$/.test(clean) && t) {
      const translated = t(clean);
      if (translated && translated !== clean) {
         return translated;
      }
   }
   return clean;
};

export default function BookingDetailsModal({
   booking,
   isOpen,
   onClose,
   loading = false,
   error = null,
   children,
   isAdmin: _isAdmin = false,
}: BookingDetailsModalProps) {
   const { t } = useTranslation();
   const [showImagePreview, setShowImagePreview] = useState(false);

   const handleDownloadFile = async (rawUrl: string, explicitName?: string) => {
      const fileUrl = resolveAssetUrl(rawUrl);
      const downloadName = explicitName || fileUrl.split('/').pop() || 'document';
      try {
         const response = await fetch(fileUrl);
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
         window.open(fileUrl, '_blank');
      }
   };

   if (!isOpen) return null;

   return (
      <div
         className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in"
         onClick={onClose}
      >
         <div
            className="w-full max-w-7xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border border-light-gray"
            onClick={(e) => e.stopPropagation()}
         >
            {/* Modal Header Banner (matching SurveyPreviewModal) */}
            <div className="p-4 sm:p-5 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
               <div className="flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs">
                     <FileText size={15} />
                  </div>
                  <div>
                     <h2 className="text-xl font-bold text-primary">
                        {t('booking.details.booking_details') || 'Booking Details'}
                     </h2>
                  </div>
               </div>
            </div>

            {/* Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 thin-scrollbar">
               {loading && (
                  <div className="flex flex-col items-center justify-center py-16 space-y-4">
                     <Loader2 className="animate-spin text-primary" size={32} />
                     <span className="text-sm font-semibold text-secondary">{t('common.loading') || 'Loading details...'}</span>
                  </div>
               )}

               {error && (
                  <div className="text-center py-16 text-red font-semibold">
                     {error}
                  </div>
               )}

               {!loading && !error && booking && (
                  <div className="space-y-4">
                     {/* Top Card: Booking Overview */}
                     <div className="p-4 bg-slate-50 rounded-2xl border border-light-gray shadow-sm flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1 min-w-0 items-start">
                           {/* 1. Booking ID (full id) */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Hash className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                 <span className="block text-xs text-secondary font-semibold">
                                    {t('booking.common.booking_id') || 'Booking ID'}
                                 </span>
                                 <code className="text-xs font-mono text-primary font-bold select-all block pt-0.5">
                                    {booking.booking_id}
                                 </code>
                              </div>
                           </div>

                           {/* 2. Status */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Activity className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-1 min-w-0">
                                 <span className="block text-xs text-secondary font-semibold">
                                    {t('common.status') || 'Status'}
                                 </span>
                                 <div>
                                    <span className={`inline-flex items-center justify-center font-bold px-3 py-1 leading-none rounded-full text-xs border whitespace-nowrap shadow-2xs ${getStatusBadgeStyle(booking.status)}`}>
                                       {t('common.status_' + booking.status.toLowerCase(), booking.status)}
                                    </span>
                                 </div>
                              </div>
                           </div>

                           {/* 3. Equipment */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <Microscope className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                 <span className="block text-xs text-secondary font-semibold">
                                    {t('equipment.common.equipment') || 'Equipment'}
                                 </span>
                                 <span className="text-sm font-bold text-primary block leading-snug">
                                    {booking.equipment?.equipment_name || 'N/A'}
                                 </span>
                              </div>
                           </div>

                           {/* 4. Lab & Location */}
                           <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                 <MapPin className="h-5 w-5 text-secondary" />
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                 <span className="block text-xs text-secondary font-semibold">
                                    {t('booking.common.lab_and_location', 'Lab & Location')}
                                 </span>
                                 <span className="text-sm font-bold text-primary block">
                                    {booking.equipment?.lab?.lab_name || 'N/A'}
                                    {booking.equipment?.lab?.location && (
                                       <span className="text-secondary text-xs font-normal">
                                          {' '}@ {booking.equipment.lab.location}
                                       </span>
                                    )}
                                 </span>
                              </div>
                           </div>
                        </div>

                        {/* 5. Equipment Image */}
                        {booking.equipment?.image_url ? (
                           <button
                              type="button"
                              onClick={() => setShowImagePreview(true)}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-light-gray bg-white shrink-0 shadow-2xs overflow-hidden cursor-zoom-in hover:border-primary hover:shadow-md active:scale-95 transition group self-start sm:self-center"
                              title={t('equipment.common.click_to_preview_image') || 'Click to preview image'}
                              aria-label={booking.equipment.equipment_name ? `${booking.equipment.equipment_name} image preview` : 'Image preview'}
                           >
                              <img
                                 src={resolveAssetUrl(booking.equipment.image_url)}
                                 alt={booking.equipment.equipment_name}
                                 className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                           </button>
                        ) : (
                           <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-light-gray bg-field flex items-center justify-center shrink-0 text-secondary shadow-2xs self-start sm:self-center">
                              <Microscope className="h-7 w-7 text-secondary" />
                           </div>
                        )}
                     </div>

                     {/* 2-Column Responsive Grid */}
                     <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                        {/* Session & Payment Details */}
                        <div className="bg-slate-50 rounded-2xl border border-light-gray p-4 shadow-sm space-y-3.5 flex flex-col h-full">
                           <h3 className="font-bold text-primary text-base border-b border-light-gray pb-2.5 shrink-0">
                              {t('booking.details.session_details', 'Session & Payment')}
                           </h3>
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 flex-1">
                              {/* Session Date & Time */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <Calendar className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.common.session_date_time', 'Session Date & Time')}</span>
                                    <span className="text-sm font-bold text-primary block">{formatDate(booking.start_time)}</span>
                                    <span className="text-secondary text-xs font-normal block">
                                       {new Date(booking.start_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} - {new Date(booking.end_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </span>
                                 </div>
                              </div>

                              {/* Charging Type */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    {booking.num_samples ? <TestTubeDiagonal className="h-5 w-5 text-secondary" /> : <Clock className="h-5 w-5 text-secondary" />}
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">
                                       {t('equipment.common.charging_type', 'Charging Type')}
                                    </span>
                                    <span className="text-sm font-bold text-primary block">
                                       {booking.num_samples
                                          ? `${t('equipment.common.per_sample', 'Per Sample')} (${booking.num_samples} ${booking.num_samples === 1 ? t('booking.common.sample', 'sample').toLowerCase() : t('booking.details.samples', 'samples').toLowerCase()})`
                                          : t('equipment.common.per_hour', 'Per Hour')}
                                    </span>
                                 </div>
                              </div>

                              {/* Cost */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <DollarSign className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.common.cost', 'Cost')}</span>
                                    <span className="text-sm font-bold text-primary block">RM {Number(booking.cost).toFixed(2)}</span>
                                 </div>
                              </div>

                              {/* Payment Method */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <CreditCard className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.common.payment_method', 'Payment Method')}</span>
                                    <span className="text-sm font-bold text-primary block">
                                       {booking.booking_method === 'CREDIT' ? (t('common.credit') || 'Credit') : (t('booking.common.payment_proof') || 'Payment Proof')}
                                    </span>
                                 </div>
                              </div>
                           </div>
                        </div>

                        {/* User & Academic Project */}
                        <div className="bg-slate-50 rounded-2xl border border-light-gray p-4 shadow-sm space-y-3.5 flex flex-col h-full">
                           <h3 className="font-bold text-primary text-base border-b border-light-gray pb-2.5 shrink-0">
                              {t('booking.details.user_and_project', 'User & Project')}
                           </h3>
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 flex-1">
                              {/* User */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <User className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('common.user', 'User')}</span>
                                    <span className="text-sm font-bold text-primary block truncate">
                                       {getApplicantName(booking)}
                                    </span>
                                    {booking.user?.email && (
                                       <span className="text-secondary text-xs font-normal block truncate">
                                          ({booking.user.email})
                                       </span>
                                    )}
                                 </div>
                              </div>

                              {/* User Category */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <Layers className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('common.user_category', 'User Category')}</span>
                                    <span className="text-sm font-bold text-primary block">{getUserRoleName(booking, t)}</span>
                                 </div>
                              </div>

                              {/* Project Title */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <BookOpen className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.details.project_title', 'Project Title')}</span>
                                    <span className="text-sm font-bold text-primary block break-words">{booking.project_title || '—'}</span>
                                 </div>
                              </div>

                              {/* Supervisor */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <UserCheck className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('common.supervisor', 'Supervisor')}</span>
                                    {(() => {
                                       const raw = booking.supervisor || '';
                                       const match = raw.match(/^(.*?)\s*\(([^)]+)\)$/);
                                       const name = match ? match[1].trim() : raw;
                                       const email = match ? match[2].trim() : '';
                                       return (
                                          <>
                                             <span className="text-sm font-bold text-primary block truncate">{name || '—'}</span>
                                             {email && (
                                                <span className="text-secondary text-xs font-normal block truncate">
                                                   ({email})
                                                </span>
                                             )}
                                          </>
                                       );
                                    })()}
                                 </div>
                              </div>
                           </div>
                        </div>

                        {/* Uploaded Documents */}
                        <div className="bg-slate-50 rounded-2xl border border-light-gray p-4 shadow-sm space-y-3.5 flex flex-col h-full">
                           <h3 className="font-bold text-primary text-base border-b border-light-gray pb-2.5 shrink-0">
                              {t('booking.details.uploaded_documents', 'Uploaded Documents')}
                           </h3>
                           <div className="space-y-3 flex-1 min-h-0 max-h-34 sm:max-h-38 overflow-y-auto thin-scrollbar pr-1">
                              {/* Payment Proof */}
                              {booking.booking_method === 'PAYMENT_PROOF' && (
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                       <Receipt className="h-5 w-5 text-secondary" />
                                    </div>
                                    <div className="space-y-1.5 flex-1 min-w-0">
                                       <span className="block text-xs text-secondary font-semibold">{t('booking.common.payment_proof', 'Payment Proof')}</span>
                                       {(() => {
                                          const proof = parsePaymentProof(booking.payment_proof_url);
                                          if (!proof) {
                                             return <span className="text-xs text-red font-semibold block">{t('booking.details.missing_proof', 'Missing')}</span>;
                                          }
                                          return (
                                             <div className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-field/60 hover:bg-white px-3 py-2 text-sm text-primary transition shadow-2xs w-full min-w-0">
                                                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                                   <Paperclip size={14} className="shrink-0 text-primary" />
                                                   <a
                                                      href={resolveAssetUrl(proof.file_url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="text-sm font-medium text-primary truncate hover:underline hover:text-selected block min-w-0 flex-1"
                                                      title={proof.original_name}
                                                   >
                                                      {proof.original_name}
                                                   </a>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                   <a
                                                      href={resolveAssetUrl(proof.file_url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/25 bg-white text-primary shadow-2xs hover:bg-primary hover:text-white hover:border-primary active:scale-95 transition cursor-pointer"
                                                      title={t('common.view', 'View')}
                                                   >
                                                      <ExternalLink size={13} />
                                                   </a>
                                                   <button
                                                      type="button"
                                                      onClick={() => handleDownloadFile(proof.file_url, proof.original_name)}
                                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/25 bg-white text-primary shadow-2xs hover:bg-primary hover:text-white hover:border-primary active:scale-95 transition cursor-pointer"
                                                      title={t('common.download', 'Download')}
                                                   >
                                                      <Download size={13} />
                                                   </button>
                                                </div>
                                             </div>
                                          );
                                       })()}

                                    </div>
                                 </div>
                              )}

                              {/* Supporting Document */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <FileText className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-1.5 flex-1 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.details.supporting_document', 'Supporting Document')}</span>
                                    {parseSupportingDocItems(booking.supporting_document_url).length > 0 ? (
                                       <div className="space-y-1.5 w-full min-w-0">
                                          {parseSupportingDocItems(booking.supporting_document_url).map((doc, idx) => (
                                             <div key={`${doc.file_url}-${idx}`} className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-field/60 hover:bg-white px-3 py-2 text-sm text-primary transition shadow-2xs w-full min-w-0">
                                                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                                   <Paperclip size={14} className="shrink-0 text-primary" />
                                                   <a
                                                      href={resolveAssetUrl(doc.file_url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="text-sm font-medium text-primary truncate hover:underline hover:text-selected block min-w-0 flex-1"
                                                      title={doc.original_name}
                                                   >
                                                      {doc.original_name}
                                                   </a>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                   <a
                                                      href={resolveAssetUrl(doc.file_url)}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/25 bg-white text-primary shadow-2xs hover:bg-primary hover:text-white hover:border-primary active:scale-95 transition cursor-pointer"
                                                      title={t('common.view', 'View')}
                                                   >
                                                      <ExternalLink size={13} />
                                                   </a>
                                                   <button
                                                      type="button"
                                                      onClick={() => handleDownloadFile(doc.file_url, doc.original_name)}
                                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/25 bg-white text-primary shadow-2xs hover:bg-primary hover:text-white hover:border-primary active:scale-95 transition cursor-pointer"
                                                      title={t('common.download', 'Download')}
                                                   >
                                                      <Download size={13} />
                                                   </button>
                                                </div>
                                             </div>
                                          ))}
                                       </div>
                                    ) : (
                                       <span className="text-xs text-secondary italic block">{t('booking.details.no_supporting_doc', 'None')}</span>
                                    )}

                                 </div>
                              </div>
                           </div>
                        </div>

                        {/* Activity & Timeline Card */}
                        <div className="bg-slate-50 rounded-2xl border border-light-gray p-4 shadow-sm space-y-3.5 flex flex-col h-full">
                           <h3 className="font-bold text-primary text-base border-b border-light-gray pb-2.5 shrink-0">
                              {t('booking.details.activity_timeline', 'Activity & Timeline')}
                           </h3>
                           <div className="space-y-3 flex-1">
                              {/* Submitted At */}
                              <div className="flex items-start gap-3">
                                 <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-field">
                                    <Clock className="h-5 w-5 text-secondary" />
                                 </div>
                                 <div className="space-y-0.5 flex-1 min-w-0">
                                    <span className="block text-xs text-secondary font-semibold">{t('booking.details.submitted_at', 'Submitted At')}</span>
                                    <span className="text-sm font-bold text-primary block font-mono">{formatDatetime(booking.submitted_at)}</span>
                                 </div>
                              </div>

                              {booking.approved_at && (
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-light-green/60 text-green">
                                       <Check className="h-5 w-5 text-green" />
                                    </div>
                                    <div className="space-y-0.5 flex-1 min-w-0">
                                       <span className="block text-xs text-secondary font-semibold">{t('booking.details.approved_at', 'Approved At')}</span>
                                       <span className="text-sm font-bold text-primary block font-mono">{formatDatetime(booking.approved_at)}</span>
                                    </div>
                                 </div>
                              )}

                              {(booking.status === 'REJECTED' || booking.rejected_at) && (
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-light-red/60 text-red">
                                       <X className="h-5 w-5 text-red" />
                                    </div>
                                    <div className="space-y-1 flex-1 min-w-0">
                                       <span className="block text-xs text-secondary font-semibold">{t('booking.details.rejected_at', 'Rejected At')}</span>
                                       <span className="text-sm font-bold text-primary block font-mono">
                                          {booking.rejected_at ? formatDatetime(booking.rejected_at) : t('common.status_rejected', 'Rejected')}
                                       </span>
                                       {getFormattedRemark(booking.remark, booking.status, t) && (
                                          <div className="text-xs bg-light-red/30 border border-red/20 rounded-lg p-2 mt-1 leading-relaxed h-[4.15rem] overflow-y-auto thin-scrollbar break-words">
                                             <span className="font-bold text-red mr-1">{t('common.reason', 'Reason')}:</span>
                                             <span className="font-medium text-secondary">
                                                {getFormattedRemark(booking.remark, booking.status, t)}
                                             </span>
                                          </div>
                                       )}
                                    </div>
                                 </div>
                              )}

                              {booking.cancelled_at && (
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-light-orange/60 text-orange">
                                       <AlertCircle className="h-5 w-5 text-orange" />
                                    </div>
                                    <div className="space-y-0.5 flex-1 min-w-0">
                                       <span className="block text-xs text-secondary font-semibold">{t('booking.details.cancelled_at', 'Cancelled At')}</span>
                                       <span className="text-sm font-bold text-primary block font-mono">{formatDatetime(booking.cancelled_at)}</span>
                                    </div>
                                 </div>
                              )}

                              {(booking.status === 'EXPIRED' || booking.expired_at) && (
                                 <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-200/60 text-slate-600">
                                       <AlertCircle className="h-5 w-5 text-slate-600" />
                                    </div>
                                    <div className="space-y-1 flex-1 min-w-0">
                                       <span className="block text-xs text-secondary font-semibold">{t('booking.common.expired_at', 'Expired At')}</span>
                                       <span className="text-sm font-bold text-primary block font-mono">
                                          {booking.expired_at ? formatDatetime(booking.expired_at) : t('common.status_expired', 'Expired')}
                                       </span>
                                       {getFormattedRemark(booking.remark, booking.status, t) && (
                                          <div className="text-xs bg-slate-100 border border-slate-200 rounded-lg p-2 mt-1 leading-relaxed h-[4.15rem] overflow-y-auto thin-scrollbar break-words">
                                             <span className="font-bold text-slate-700 mr-1">{t('common.reason', 'Reason')}:</span>
                                             <span className="font-medium text-secondary">
                                                {getFormattedRemark(booking.remark, booking.status, t)}
                                             </span>
                                          </div>
                                       )}
                                    </div>
                                 </div>
                              )}
                           </div>
                        </div>
                     </div>
                  </div>
               )}
            </div>

            {/* Modal Footer (matching SurveyPreviewModal) */}
            <div className="p-4 sm:p-5 border-t border-light-gray bg-field flex flex-wrap items-center justify-end gap-2.5 shrink-0">
               {children}
               <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-primary hover:bg-selected text-white text-sm font-bold rounded-lg transition cursor-pointer shadow-xs active:scale-95"
               >
                  {t('common.close') || 'Close'}
               </button>
            </div>
         </div>

         {/* Equipment Image Preview Lightbox */}
         {booking?.equipment?.image_url && (
            <ImagePreviewModal
               open={showImagePreview}
               src={resolveAssetUrl(booking.equipment.image_url)}
               alt={booking.equipment.equipment_name}
               title={booking.equipment.equipment_name || t('equipment.common.image') || 'Image preview'}
               onClose={() => setShowImagePreview(false)}
               zIndex="z-[120]"
            />
         )}
      </div>
   );
}
