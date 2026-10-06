import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentMaintenanceHistory,
   createEquipmentMaintenance,
   updateEquipmentMaintenance,
   deleteEquipmentMaintenance,
   type MaintenanceHistory,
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

export type MaintenanceHistoryTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 4;

export default function MaintenanceHistoryTab({ equipmentId }: MaintenanceHistoryTabProps) {
   const { t } = useTranslation();
   const [history, setHistory] = useState<MaintenanceHistory[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<string | null>(null);

   const [fromDate, setFromDate] = useState<string>('');
   const [toDate, setToDate] = useState<string>('');
   const [page, setPage] = useState(1);

   const [showModal, setShowModal] = useState(false);
   const [editingRecord, setEditingRecord] = useState<MaintenanceHistory | null>(null);

   const [formDate, setFormDate] = useState('');
   const [formType, setFormType] = useState<'PREVENTIVE' | 'CORRECTIVE'>('PREVENTIVE');
   const [formPerformedBy, setFormPerformedBy] = useState('');
   const [formDescription, setFormDescription] = useState('');
   const [formStatus, setFormStatus] = useState<'COMPLETED' | 'SCHEDULED'>('COMPLETED');

   // Delete confirmation states
   const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
   const [isDeleting, setIsDeleting] = useState(false);

   const fetchHistory = async () => {
      try {
         setLoading(true);
         const response = await getEquipmentMaintenanceHistory(equipmentId);
         setHistory(response.data || []);
         setError(null);
      } catch (err: any) {
         setError('Failed to fetch maintenance history.');
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void fetchHistory();
   }, [equipmentId]);

   const filteredHistory = useMemo(
      () => filterByDateRange(history, (item) => item.date, fromDate, toDate),
      [history, fromDate, toDate]
   );

   const paginatedHistory = useMemo(
      () => filteredHistory.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      [filteredHistory, page]
   );

   const handleExportCsv = () => {
      downloadCsv(
         `equipment_maintenance_history_${equipmentId}`,
         ['Date', 'Type', 'Performed By', 'Description', 'Status'],
         filteredHistory.map((item) => [
            item.date,
            item.type,
            item.performed_by,
            item.description,
            item.status,
         ])
      );
   };

   const handleAddClick = () => {
      setEditingRecord(null);
      setFormDate(new Date().toISOString().split('T')[0]);
      setFormType('PREVENTIVE');
      setFormPerformedBy('');
      setFormDescription('');
      setFormStatus('COMPLETED');
      setShowModal(true);
   };

   const handleEditClick = (record: MaintenanceHistory) => {
      setEditingRecord(record);
      setFormDate(record.date);
      setFormType(record.type);
      setFormPerformedBy(record.performed_by);
      setFormDescription(record.description);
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
         await deleteEquipmentMaintenance(equipmentId, deleteTargetId);
         setHistory((prev) => prev.filter((item) => item.maintenance_id !== deleteTargetId));
         setDeleteTargetId(null);
      } catch (err) {
         alert(t('failed_delete_maintenance_record'));
      } finally {
         setIsDeleting(false);
      }
   };

   const handleFormSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
         const payload = {
            date: formDate,
            type: formType,
            performed_by: formPerformedBy,
            description: formDescription,
            status: formStatus,
         };

         if (editingRecord) {
            const response = await updateEquipmentMaintenance(
               equipmentId,
               editingRecord.maintenance_id,
               payload
            );
            setHistory((prev) =>
               prev.map((item) =>
                  item.maintenance_id === editingRecord.maintenance_id ? response.data : item
               )
            );
         } else {
            const response = await createEquipmentMaintenance(equipmentId, payload);
            setHistory((prev) => [response.data, ...prev]);
         }
         setShowModal(false);
      } catch (err) {
         alert(t('failed_save_maintenance_record'));
      }
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} />;

   return (
      <div className="space-y-4">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('maintenance_history')}</h3>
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
                     <th className="px-6 py-3">{t('date')}</th>
                     <th className="px-6 py-3">{t('maintenance_type')}</th>
                     <th className="px-6 py-3">{t('performed_by')}</th>
                     <th className="px-6 py-3">{t('description')}</th>
                     <th className="px-6 py-3">{t('status')}</th>
                     <th className="px-6 py-3 text-right">{t('actions')}</th>
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedHistory.length === 0 ? (
                     <tr>
                        <td className="px-6 py-8 text-center text-secondary" colSpan={6}>
                           {t('no_maintenance_history')}
                        </td>
                     </tr>
                  ) : (
                     paginatedHistory.map((record) => (
                        <tr
                           key={record.maintenance_id}
                           className="border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0"
                        >
                           <td className="px-6 py-4 whitespace-nowrap">
                              {formatDate(record.date)}
                           </td>
                           <td className="px-6 py-4 whitespace-nowrap">
                              <span
                                 className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold border ${record.type === 'PREVENTIVE' ? 'bg-blue-50 border-selected text-selected' : 'bg-light-orange border-orange text-orange'}`}
                              >
                                 {record.type === 'PREVENTIVE' ? t('preventive') : t('corrective')}
                              </span>
                           </td>
                           <td className="px-6 py-4">{record.performed_by}</td>
                           <td className="px-6 py-4 max-w-xs truncate">{record.description}</td>
                           <td className="px-6 py-4">
                              <span
                                 className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${record.status === 'COMPLETED' ? 'bg-light-green border-green text-green' : 'bg-light-yellow border-yellow text-yellow'}`}
                              >
                                 {record.status === 'COMPLETED' ? t('completed') : t('scheduled')}
                              </span>
                           </td>
                           <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                 <button
                                    type="button"
                                    onClick={() => handleEditClick(record)}
                                    className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                 >
                                    <Edit3 size={18} />
                                 </button>
                                 <button
                                    type="button"
                                    onClick={() => handleDeleteClick(record.maintenance_id)}
                                    className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
                                 >
                                    <Trash2 size={18} />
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

         {showModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4">
               <form
                  onSubmit={handleFormSubmit}
                  className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
               >
                  <div className="border-b border-light-gray pb-3">
                     <h3 className="text-lg font-bold text-primary">
                        {editingRecord ? t('edit_maintenance_record') : t('add_maintenance_record')}
                     </h3>
                  </div>
                  <div className="space-y-3">
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('date')}
                        </span>
                        <input
                           type="date"
                           required
                           value={formDate}
                           onChange={(e) => setFormDate(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        />
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('maintenance_type')}
                        </span>
                        <select
                           value={formType}
                           onChange={(e) => setFormType(e.target.value as any)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        >
                           <option value="PREVENTIVE">{t('preventive')}</option>
                           <option value="CORRECTIVE">{t('corrective')}</option>
                        </select>
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('performed_by')}
                        </span>
                        <input
                           type="text"
                           required
                           value={formPerformedBy}
                           onChange={(e) => setFormPerformedBy(e.target.value)}
                           placeholder="e.g. Technician Name / Agency"
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        />
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('status')}
                        </span>
                        <select
                           value={formStatus}
                           onChange={(e) => setFormStatus(e.target.value as any)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        >
                           <option value="COMPLETED">{t('completed')}</option>
                           <option value="SCHEDULED">{t('scheduled')}</option>
                        </select>
                     </label>
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('description')}
                        </span>
                        <textarea
                           required
                           value={formDescription}
                           onChange={(e) => setFormDescription(e.target.value)}
                           placeholder={t('maintenance_description_placeholder')}
                           rows={3}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary"
                        />
                     </label>
                  </div>
                  <ModalFooter onCancel={() => setShowModal(false)} />
               </form>
            </div>
         )}
         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            title={t('confirm_delete') || 'Confirm Delete'}
            message={t('delete_maintenance_record_confirmation')}
            confirmLabel={t('delete') || 'Delete'}
            cancelLabel={t('cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />
      </div>
   );
}
