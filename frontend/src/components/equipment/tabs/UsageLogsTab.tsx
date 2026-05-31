import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getEquipmentUsageLogs, type UsageLog } from '../../../services/equipment.management';
import { formatDate, filterByDateRange, downloadCsv } from '../../../utils/dateUtils';
import {} from 'lucide-react';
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
         const fmt = (d: Date) => d.toLocaleTimeString('en-MY', opts).replace(/\s+/g, '');
         return `${fmt(startDate)} - ${fmt(endDate)}`;
      } catch {
         return dateStr;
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
         ['Booking Ref', 'User', 'Date', 'Time Session', 'Duration (Hours)'],
         filteredLogs.map((log) => [
            log.booking_ref,
            log.user_name,
            formatDate(log.date),
            formatTimeSlot(log.date, log.duration),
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
                     <th className="px-6 py-3">{t('time')}</th>
                     <th className="px-6 py-3">{t('duration_hours')}</th>
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedLogs.length === 0 ? (
                     <tr>
                        <td className="px-6 py-8 text-center text-secondary" colSpan={5}>
                           {t('no_usage_logs')}
                        </td>
                     </tr>
                  ) : (
                     paginatedLogs.map((log) => (
                        <tr
                           key={log.log_id}
                           className="border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0"
                        >
                           <td className="px-6 py-4 font-semibold text-primary">
                              {log.booking_ref}
                           </td>
                           <td className="px-6 py-4">{log.user_name}</td>
                           <td className="px-6 py-4 whitespace-nowrap">{formatDate(log.date)}</td>
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatTimeSlot(log.date, log.duration)}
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
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
         />
      </div>
   );
}
