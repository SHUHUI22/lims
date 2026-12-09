import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentMaintenanceHistory,
   createEquipmentMaintenance,
   updateEquipmentMaintenance,
   deleteEquipmentMaintenance,
   type MaintenanceHistory,
} from '../../../services/equipment.management';
import { formatDate, filterByDateRange } from '../../../utils/dateUtils';
import { Plus, Trash2, Pencil, ChevronDown } from 'lucide-react';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import DateRangeFilter from './shared/DateRangeFilter';
import ModalFooter from './shared/ModalFooter';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';
import { getApiErrorText, type ErrorText } from '../../../utils/apiMessage';
import { useErrorPopup } from '../../../hooks/useErrorPopup';

export type MaintenanceHistoryTabProps = {
   equipmentId: string;
};

const PAGE_SIZE = 4;

export default function MaintenanceHistoryTab({ equipmentId }: MaintenanceHistoryTabProps) {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const [history, setHistory] = useState<MaintenanceHistory[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);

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
         setError(getApiErrorText(err, 'equipment.maintenance.load_failed'));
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
         setDeleteTargetId(null);
         showActionError(err, 'common.delete_failed', 'equipment.maintenance.failed_delete_maintenance_record');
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
         showActionError(err, 'common.save_failed', 'equipment.maintenance.failed_save_maintenance_record');
      }
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} onRetry={() => void fetchHistory()} />;

   return (
      <div className="space-y-4">
         {errorPopup}
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('equipment.common.maintenance_history')}</h3>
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
               <button
                  type="button"
                  onClick={handleAddClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
               >
                  <Plus size={14} />
                  {t('equipment.common.add_record')}
               </button>
            </div>
         </div>

         <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
            <div className="overflow-x-auto">
               <table className="w-full text-left border-collapse">
                  <thead>
                     <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                        <th className="px-6 py-3.5">{t('common.date')}</th>
                        <th className="px-4 py-3.5 text-center">{t('equipment.maintenance.maintenance_type')}</th>
                        <th className="px-4 py-3.5">{t('equipment.maintenance.performed_by')}</th>
                        <th className="px-4 py-3.5">{t('common.description')}</th>
                        <th className="px-4 py-3.5 text-center">{t('common.status')}</th>
                        <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>
                     </tr>
                  </thead>
                  <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                     {paginatedHistory.length === 0 ? (
                        <tr>
                           <td className="px-6 py-8 text-center text-secondary font-medium" colSpan={6}>
                              {t('equipment.maintenance.no_maintenance_history')}
                           </td>
                        </tr>
                     ) : (
                        paginatedHistory.map((record) => (
                           <tr
                              key={record.maintenance_id}
                              className="hover:bg-slate-50/50 transition"
                           >
                              <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary whitespace-nowrap">
                                 {formatDate(record.date)}
                              </td>
                              <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${record.type === 'PREVENTIVE' ? 'bg-blue-50 border-selected/20 text-selected' : 'bg-light-orange border-orange/20 text-orange'}`}
                                 >
                                    {record.type === 'PREVENTIVE' ? t('equipment.maintenance.preventive', 'Preventive') : t('equipment.maintenance.corrective', 'Corrective')}
                                 </span>
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">{record.performed_by}</td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary max-w-xs truncate">{record.description}</td>
                              <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${record.status === 'COMPLETED' ? 'bg-light-green border-green/20 text-green' : 'bg-light-yellow border-yellow/20 text-yellow'}`}
                                 >
                                    {record.status === 'COMPLETED' ? t('common.status_completed', 'Completed') : t('equipment.maintenance.scheduled', 'Scheduled')}
                                 </span>
                              </td>
                              <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                 <div className="flex items-center justify-end gap-2">
                                    <button
                                       type="button"
                                       onClick={() => handleEditClick(record)}
                                       className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                       title={t('common.edit')}
                                    >
                                       <Pencil size={18} />
                                    </button>
                                    <button
                                       type="button"
                                       onClick={() => handleDeleteClick(record.maintenance_id)}
                                       className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                       title={t('common.delete')}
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

            {/* Pagination (card footer) */}
            {filteredHistory.length > PAGE_SIZE && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                  <TablePagination
                     page={page}
                     pageSize={PAGE_SIZE}
                     total={filteredHistory.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>

         {/* Add/Edit Modal */}
         {showModal && (
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={() => setShowModal(false)}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editingRecord ? t('equipment.maintenance.edit_maintenance_record', 'Edit Maintenance Record') : t('equipment.maintenance.add_maintenance_record', 'Add Maintenance Record')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1">
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.date')} <span className="text-red">*</span>
                           </label>
                           <input
                              type="date"
                              required
                              value={formDate}
                              onChange={(e) => setFormDate(e.target.value)}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110"
                           />
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.maintenance.maintenance_type')} <span className="text-red">*</span>
                           </label>
                           <div className="relative">
                              <select
                                 value={formType}
                                 onChange={(e) => setFormType(e.target.value as any)}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                              >
                                 <option value="PREVENTIVE">{t('equipment.maintenance.preventive', 'Preventive')}</option>
                                 <option value="CORRECTIVE">{t('equipment.maintenance.corrective', 'Corrective')}</option>
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('equipment.maintenance.performed_by')} <span className="text-red">*</span>
                           </label>
                           <input
                              type="text"
                              required
                              value={formPerformedBy}
                              onChange={(e) => setFormPerformedBy(e.target.value)}
                              placeholder={t('equipment.maintenance.performed_by_placeholder')}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.status')} <span className="text-red">*</span>
                           </label>
                           <div className="relative">
                              <select
                                 value={formStatus}
                                 onChange={(e) => setFormStatus(e.target.value as any)}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer"
                              >
                                 <option value="COMPLETED">{t('common.status_completed', 'Completed')}</option>
                                 <option value="SCHEDULED">{t('equipment.maintenance.scheduled', 'Scheduled')}</option>
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.description')} <span className="text-red">*</span>
                           </label>
                           <textarea
                              required
                              rows={3}
                              value={formDescription}
                              onChange={(e) => setFormDescription(e.target.value)}
                              placeholder={t('equipment.maintenance.maintenance_description_placeholder')}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                           />
                        </div>
                     </div>

                     <ModalFooter
                        onCancel={() => setShowModal(false)}
                        submitLabel={editingRecord ? 'common.save_changes' : 'common.save'}
                     />
                  </form>
               </div>
            </div>
         )}
         {/* Confirm Delete Modal */}
         <ConfirmModal
            open={deleteTargetId !== null}
            title={t('common.confirm_delete') || 'Confirm Delete'}
            message={t('equipment.maintenance.delete_maintenance_record_confirmation')}
            confirmLabel={t('common.delete') || 'Delete'}
            cancelLabel={t('common.cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />
      </div>
   );
}
