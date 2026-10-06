import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentBreakdownHistory,
   createEquipmentBreakdown,
   updateEquipmentBreakdown,
   deleteEquipmentBreakdown,
   type BreakdownHistory,
} from '../../../services/equipment.management';
import { formatDate, filterByDateRange, downloadCsv } from '../../../utils/dateUtils';
import { Plus, Trash2, Edit3 } from 'lucide-react';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import DateRangeFilter from './shared/DateRangeFilter';
import ExportCsvButton from './shared/ExportCsvButton';
import ModalFooter from './shared/ModalFooter';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';

export type BreakdownHistoryTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 4;

export default function BreakdownHistoryTab({ equipmentId }: BreakdownHistoryTabProps) {
   const { t } = useTranslation();
   const [history, setHistory] = useState<BreakdownHistory[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<string | null>(null);

   // Date filters
   const [fromDate, setFromDate] = useState<string>('');
   const [toDate, setToDate] = useState<string>('');

   // Pagination
   const [page, setPage] = useState(1);

   // Modal states
   const [showModal, setShowModal] = useState(false);
   const [editingRecord, setEditingRecord] = useState<BreakdownHistory | null>(null);

   // Form states
   const [formDateReported, setFormDateReported] = useState('');
   const [formIssue, setFormIssue] = useState('');
   const [formActionTaken, setFormActionTaken] = useState('');
   const [formResolvedDate, setFormResolvedDate] = useState('');
   const [formStatus, setFormStatus] = useState<'RESOLVED' | 'PENDING'>('PENDING');

   // Delete confirmation states
   const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
   const [isDeleting, setIsDeleting] = useState(false);

   useEffect(() => {
      let mounted = true;
      const fetchHistory = async () => {
         try {
            setLoading(true);
            const response = await getEquipmentBreakdownHistory(equipmentId);
            if (mounted) {
               setHistory(response.data || []);
               setError(null);
            }
         } catch (err: any) {
            if (mounted) setError('Failed to fetch breakdown history.');
         } finally {
            if (mounted) setLoading(false);
         }
      };

      void fetchHistory();
      return () => {
         mounted = false;
      };
   }, [equipmentId]);

   const filteredHistory = useMemo(
      () => filterByDateRange(history, (item) => item.date_reported, fromDate, toDate),
      [history, fromDate, toDate]
   );

   // Reset to page 1 when filters change
   useMemo(() => {
      setPage(1);
   }, [fromDate, toDate]);

   const paginatedHistory = useMemo(
      () => filteredHistory.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      [filteredHistory, page]
   );

   const handleExportCsv = () => {
      downloadCsv(
         `equipment_breakdown_history_${equipmentId}`,
         ['Date Reported', 'Issue', 'Action Taken', 'Resolved Date', 'Status'],
         filteredHistory.map((item) => [
            item.date_reported,
            item.issue,
            item.action_taken || '',
            item.resolved_date || '',
            item.status,
         ])
      );
   };

   // CRUD Handlers
   const handleAddClick = () => {
      setEditingRecord(null);
      setFormDateReported(new Date().toISOString().split('T')[0]);
      setFormIssue('');
      setFormActionTaken('');
      setFormResolvedDate('');
      setFormStatus('PENDING');
      setShowModal(true);
   };

   const handleEditClick = (record: BreakdownHistory) => {
      setEditingRecord(record);
      setFormDateReported(record.date_reported);
      setFormIssue(record.issue);
      setFormActionTaken(record.action_taken || '');
      setFormResolvedDate(record.resolved_date || '');
      setFormStatus(record.status);
      setShowModal(true);
   };

   const handleDeleteClick = (id: string) => {
      setDeleteTargetId(id);
   };

   const handleDeleteConfirm = async () => {
      if (!deleteTargetId) return;
      try {
         setIsDeleting(true);
         await deleteEquipmentBreakdown(equipmentId, deleteTargetId);
         setHistory((prev) => prev.filter((item) => item.breakdown_id !== deleteTargetId));
         setDeleteTargetId(null);
      } catch (err) {
         alert(t('failed_delete_breakdown_record'));
      } finally {
         setIsDeleting(false);
      }
   };

   const handleFormSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const actionValue = formStatus === 'RESOLVED' ? formActionTaken || 'Resolved' : null;
      const resolvedValue =
         formStatus === 'RESOLVED'
            ? formResolvedDate || new Date().toISOString().split('T')[0]
            : null;

      try {
         const payload = {
            date_reported: formDateReported,
            issue: formIssue,
            action_taken: actionValue,
            resolved_date: resolvedValue,
            status: formStatus,
         };

         if (editingRecord) {
            const response = await updateEquipmentBreakdown(
               equipmentId,
               editingRecord.breakdown_id,
               payload
            );
            setHistory((prev) =>
               prev.map((item) =>
                  item.breakdown_id === editingRecord.breakdown_id ? response.data : item
               )
            );
         } else {
            const response = await createEquipmentBreakdown(equipmentId, payload);
            setHistory((prev) => [response.data, ...prev]);
         }
         setShowModal(false);
      } catch (err) {
         alert(t('failed_save_breakdown_record'));
      }
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} />;

   return (
      <div className="space-y-4">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('breakdown_history')}</h3>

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
               <ExportCsvButton onClick={handleExportCsv} disabled={filteredHistory.length === 0} />
               <button
                  type="button"
                  onClick={handleAddClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
               >
                  <Plus size={14} />
                  {t('add_record')}
               </button>
            </div>
         </div>

         <div className="overflow-x-auto rounded-2xl border border-light-gray shadow-sm">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm font-semibold text-secondary">
                     <th className="px-6 py-3">{t('date_reported')}</th>
                     <th className="px-6 py-3">{t('issue')}</th>
                     <th className="px-6 py-3">{t('action_taken')}</th>
                     <th className="px-6 py-3">{t('resolved_date')}</th>
                     <th className="px-6 py-3">{t('status')}</th>
                     <th className="px-6 py-3 text-right">{t('actions')}</th>
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedHistory.length === 0 ? (
                     <tr>
                        <td className="px-6 py-8 text-center text-secondary" colSpan={6}>
                           {t('no_breakdown_history')}
                        </td>
                     </tr>
                  ) : (
                     paginatedHistory.map((record) => (
                        <tr
                           key={record.breakdown_id}
                           className="border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0"
                        >
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatDate(record.date_reported)}
                           </td>
                           <td className="px-6 py-4 max-w-xs truncate">{record.issue}</td>
                           <td className="px-6 py-4 max-w-xs truncate">
                              {record.action_taken || '-'}
                           </td>
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatDate(record.resolved_date)}
                           </td>
                           <td className="px-6 py-4">
                              <span
                                 className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${record.status === 'RESOLVED' ? 'bg-light-green border-green text-green' : 'bg-light-red border-red text-red'}`}
                              >
                                 {record.status === 'RESOLVED' ? t('resolved') : t('pending')}
                              </span>
                           </td>
                           <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                 <button
                                    type="button"
                                    onClick={() => handleEditClick(record)}
                                    className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                 >
                                    <Edit3 size={14} />
                                 </button>
                                 <button
                                    type="button"
                                    onClick={() => handleDeleteClick(record.breakdown_id)}
                                    className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
                                 >
                                    <Trash2 size={14} />
                                 </button>
                              </div>
                           </td>
                        </tr>
                     ))
                  )}
               </tbody>
            </table>
         </div>

         <TablePagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filteredHistory.length}
            onPageChange={setPage}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
         />

         {/* Add/Edit Modal */}
         {showModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4">
               <form
                  onSubmit={handleFormSubmit}
                  className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
               >
                  <div className="border-b border-light-gray pb-3">
                     <h3 className="text-lg font-bold text-primary">
                        {editingRecord ? t('edit_breakdown_record') : t('add_breakdown_record')}
                     </h3>
                  </div>

                  <div className="space-y-3">
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('date_reported')}
                        </span>
                        <input
                           type="date"
                           required
                           value={formDateReported}
                           onChange={(e) => setFormDateReported(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        />
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('status')}
                        </span>
                        <select
                           value={formStatus}
                           onChange={(e) => setFormStatus(e.target.value as any)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        >
                           <option value="PENDING">{t('pending')}</option>
                           <option value="RESOLVED">{t('resolved')}</option>
                        </select>
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('issue_description')}
                        </span>
                        <textarea
                           required
                           value={formIssue}
                           onChange={(e) => setFormIssue(e.target.value)}
                           placeholder={t('issue_description_placeholder')}
                           rows={3}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        />
                     </label>
                     {formStatus === 'RESOLVED' && (
                        <>
                           <label className="block">
                              <span className="block text-sm font-semibold text-secondary mb-1">
                                 {t('action_taken')}
                              </span>
                              <textarea
                                 required
                                 value={formActionTaken}
                                 onChange={(e) => setFormActionTaken(e.target.value)}
                                 placeholder={t('describe_actions_taken_placeholder')}
                                 rows={2}
                                 className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                              />
                           </label>
                           <label className="block">
                              <span className="block text-sm font-semibold text-secondary mb-1">
                                 {t('resolved_date')}
                              </span>
                              <input
                                 type="date"
                                 required
                                 value={formResolvedDate}
                                 onChange={(e) => setFormResolvedDate(e.target.value)}
                                 className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                              />
                           </label>
                        </>
                     )}
                  </div>

                  <ModalFooter onCancel={() => setShowModal(false)} />
               </form>
            </div>
         )}
         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            title={t('confirm_delete') || 'Confirm Delete'}
            message={t('delete_breakdown_record_confirmation')}
            confirmLabel={t('delete') || 'Delete'}
            cancelLabel={t('cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />
      </div>
   );
}
