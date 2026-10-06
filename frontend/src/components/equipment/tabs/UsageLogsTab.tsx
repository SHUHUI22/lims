import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getEquipmentUsageLogs, type UsageLog } from '../../../services/equipment.management';
import { formatDate, filterByDateRange, downloadCsv } from '../../../utils/dateUtils';
import { getBookingDetails, type BookingRow } from '../../../services/booking';
import BookingDetailsModal from '../../BookingDetailsModal';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import DateRangeFilter from './shared/DateRangeFilter';
import ExportCsvButton from './shared/ExportCsvButton';
import TablePagination from './shared/TablePagination';

export type UsageLogsTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 4;

export default function UsageLogsTab({ equipmentId }: UsageLogsTabProps) {
   const { t } = useTranslation();
   const [logs, setLogs] = useState<UsageLog[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<string | null>(null);

   // Booking details modal states
   const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
   const [modalBooking, setModalBooking] = useState<BookingRow | null>(null);
   const [modalLoading, setModalLoading] = useState(false);
   const [modalError, setModalError] = useState<string | null>(null);

   const [fromDate, setFromDate] = useState<string>('');
   const [toDate, setToDate] = useState<string>('');
   const [page, setPage] = useState(1);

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
            if (mounted) setError('Failed to fetch usage logs.');
         } finally {
            if (mounted) setLoading(false);
         }
      };

      void fetchLogs();
      return () => {
         mounted = false;
      };
   }, [equipmentId]);

   const handleOpenBookingDetails = async (bookingId: string) => {
      setSelectedBookingId(bookingId);
      setModalLoading(true);
      setModalError(null);
      setModalBooking(null);
      try {
         const res = await getBookingDetails(bookingId);
         setModalBooking(res.data);
      } catch (err: any) {
         setModalError(err.response?.data?.message || 'Failed to load booking details.');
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

   const handleExportCsv = () => {
      downloadCsv(
         `equipment_usage_logs_${equipmentId}`,
         ['Booking Ref', 'User', 'Date', 'Session Time', 'Checked In At', 'Duration (Hours)'],
         filteredLogs.map((log) => [
            log.booking_ref,
            log.user_name,
            formatDate(log.date),
            formatTimeSlot(log.date, log.duration),
            formatTimeOnly(log.actual_check_in_at),
            formatDurationOnly(log.duration),
         ])
      );
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} />;

   return (
      <div className="space-y-4">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('usage_logs')}</h3>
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
               <ExportCsvButton onClick={handleExportCsv} disabled={filteredLogs.length === 0} />
            </div>
         </div>

         <div className="overflow-x-auto rounded-2xl border border-light-gray shadow-sm">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm font-semibold text-secondary">
                     <th className="px-6 py-3">{t('booking_ref')}</th>
                     <th className="px-6 py-3">{t('user')}</th>
                     <th className="px-6 py-3">{t('date')}</th>
                     <th className="px-6 py-3">{t('session_time')}</th>
                     <th className="px-6 py-3">{t('checked_in_at') || 'Checked In At'}</th>
                     <th className="px-6 py-3">{t('duration_hours')}</th>
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedLogs.length === 0 ? (
                     <tr>
                        <td className="px-6 py-8 text-center text-secondary" colSpan={6}>
                           {t('no_usage_logs')}
                        </td>
                     </tr>
                  ) : (
                     paginatedLogs.map((log) => (
                        <tr
                           key={log.log_id}
                           className="border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0"
                        >
                           <td className="px-6 py-4 font-semibold">
                              <button
                                 onClick={() => handleOpenBookingDetails(log.booking_ref)}
                                 className="text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer text-left pb-0.5"
                              >
                                 {log.booking_ref.slice(0, 8)}...
                              </button>
                           </td>
                           <td className="px-6 py-4">{log.user_name}</td>
                           <td className="px-6 py-4 whitespace-nowrap">{formatDate(log.date)}</td>
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatTimeSlot(log.date, log.duration)}
                           </td>
                           <td className="px-6 py-4 whitespace-nowrap">
                              {log.actual_check_in_at ? formatTimeOnly(log.actual_check_in_at) : '-'}
                           </td>
                           <td className="px-6 py-4">{formatDurationOnly(log.duration)}</td>
                        </tr>
                     ))
                  )}
               </tbody>
            </table>
         </div>

         <TablePagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filteredLogs.length}
            onPageChange={setPage}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
         />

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
