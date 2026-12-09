import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getEquipmentUsageLogs, type UsageLog } from '../../../services/equipment.management';
import { formatDate, filterByDateRange } from '../../../utils/dateUtils';
import { getBookingDetails, type BookingRow } from '../../../services/booking';
import BookingDetailsModal from '../../BookingDetailsModal';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import DateRangeFilter from './shared/DateRangeFilter';
import TablePagination from './shared/TablePagination';
import { getApiErrorMessage, getApiErrorText, type ErrorText } from '../../../utils/apiMessage';

export type UsageLogsTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 5;

export default function UsageLogsTab({ equipmentId }: UsageLogsTabProps) {
   const { t } = useTranslation();
   const [logs, setLogs] = useState<UsageLog[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);

   // Booking details modal states
   const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
   const [modalBooking, setModalBooking] = useState<BookingRow | null>(null);
   const [modalLoading, setModalLoading] = useState(false);
   const [modalError, setModalError] = useState<string | null>(null);

   const [fromDate, setFromDate] = useState<string>('');
   const [toDate, setToDate] = useState<string>('');
   const [page, setPage] = useState(1);
   const [reloadKey, setReloadKey] = useState(0);

   useEffect(() => {
      let mounted = true;
      const fetchLogs = async () => {
         try {
            setLoading(true);
            const response = await getEquipmentUsageLogs(equipmentId);
            if (mounted) {
               setLogs(response.data || []);
               setError(null);
            }
         } catch (err: any) {
            if (mounted) setError(getApiErrorText(err, 'equipment.usage.load_failed'));
         } finally {
            if (mounted) setLoading(false);
         }
      };

      void fetchLogs();
      return () => {
         mounted = false;
      };
   }, [equipmentId, reloadKey]);

   const handleOpenBookingDetails = async (bookingId: string) => {
      setSelectedBookingId(bookingId);
      setModalLoading(true);
      setModalError(null);
      setModalBooking(null);
      try {
         const res = await getBookingDetails(bookingId);
         setModalBooking(res.data);
      } catch (err: any) {
         setModalError(getApiErrorMessage(t, err, 'booking.common.failed_load_booking_details'));
      } finally {
         setModalLoading(false);
      }
   };

   const handleCloseModal = () => {
      setSelectedBookingId(null);
      setModalBooking(null);
      setModalError(null);
   };

   const formatDurationOnly = (val: string) => val.replace(/[^0-9.]/g, '');

   const formatTimeSlot = (dateStr: string, durationStr: string) => {
      try {
         const startDate = new Date(dateStr);
         if (isNaN(startDate.getTime())) return dateStr;
         const hours = parseFloat(durationStr.replace(/[^0-9.]/g, '')) || 0;
         const endDate = new Date(startDate.getTime() + hours * 60 * 60 * 1000);
         const opts: Intl.DateTimeFormatOptions = {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
         };
         const fmt = (d: Date) => d.toLocaleTimeString('en-US', opts).replace(/\s+/g, ' ').trim();
         return `${fmt(startDate)} - ${fmt(endDate)}`;
      } catch {
         return dateStr;
      }
   };

   const formatTimeOnly = (dateStr?: string | null) => {
      if (!dateStr) return '-';
      try {
         const date = new Date(dateStr);
         if (isNaN(date.getTime())) return dateStr;
         const opts: Intl.DateTimeFormatOptions = {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
         };
         return date.toLocaleTimeString('en-US', opts).replace(/\s+/g, ' ').trim();
      } catch {
         return '-';
      }
   };

   const filteredLogs = useMemo(
      () => filterByDateRange(logs, (log) => log.date, fromDate, toDate),
      [logs, fromDate, toDate]
   );

   const paginatedLogs = useMemo(
      () => filteredLogs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      [filteredLogs, page]
   );

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} onRetry={() => setReloadKey((k) => k + 1)} />;

   return (
      <div className="space-y-4">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('equipment.common.usage_logs')}</h3>
            <div className="flex flex-wrap items-center gap-3">
               <DateRangeFilter
                  fromDate={fromDate}
                  toDate={toDate}
                  onFromChange={(v) => {
                     setFromDate(v);
                     setPage(1);
                  }}
                  onToChange={(v) => {
                     setToDate(v);
                     setPage(1);
                  }}
                  onClear={() => {
                     setFromDate('');
                     setToDate('');
                     setPage(1);
                  }}
               />
            </div>
         </div>

         <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
            <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse">
                  <thead>
                     <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                        <th className="px-6 py-3.5 whitespace-nowrap">{t('booking.common.booking_id')}</th>
                        <th className="px-4 py-3.5">{t('common.user')}</th>
                        <th className="px-4 py-3.5 whitespace-nowrap">{t('common.date')}</th>
                        <th className="px-4 py-3.5 whitespace-nowrap">{t('booking.common.session_time')}</th>
                        <th className="px-4 py-3.5 whitespace-nowrap">{t('booking.common.checked_in_at') || 'Checked In At'}</th>
                        <th className="px-6 py-3.5 text-right whitespace-nowrap">{t('equipment.usage.duration_hours')}</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                     {paginatedLogs.length === 0 ? (
                        <tr>
                           <td className="px-6 py-8 text-center text-secondary font-medium" colSpan={6}>
                              {t('equipment.usage.no_usage_logs')}
                           </td>
                        </tr>
                     ) : (
                        paginatedLogs.map((log) => (
                           <tr
                              key={log.log_id}
                              className="hover:bg-slate-50/50 transition"
                           >
                              <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                 <button
                                    onClick={() => handleOpenBookingDetails(log.booking_ref)}
                                    className="font-mono text-xs font-bold text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 cursor-pointer text-left pb-0.5 inline-block uppercase"
                                    title={t('common.view_details')}
                                 >
                                    {log.booking_ref.slice(0, 8)}...
                                 </button>
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">{log.user_name}</td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">{formatDate(log.date)}</td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                 {formatTimeSlot(log.date, log.duration)}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                 {log.actual_check_in_at ? formatTimeOnly(log.actual_check_in_at) : '-'}
                              </td>
                              <td className="px-6 py-3.5 align-middle text-right font-semibold text-xs text-primary whitespace-nowrap">{formatDurationOnly(log.duration)}</td>
                           </tr>
                        ))
                     )}
                  </tbody>
               </table>
            </div>

            {/* Pagination (card footer) */}
            {filteredLogs.length > PAGE_SIZE && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                  <TablePagination
                     page={page}
                     pageSize={PAGE_SIZE}
                     total={filteredLogs.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>

         <BookingDetailsModal
            booking={modalBooking}
            isOpen={!!selectedBookingId}
            onClose={handleCloseModal}
            loading={modalLoading}
            error={modalError}
            isAdmin={true}
         />
      </div>
   );
}
