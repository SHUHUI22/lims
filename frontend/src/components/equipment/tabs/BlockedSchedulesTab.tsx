import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   getEquipmentBlockedSchedules,
   createEquipmentBlockedSchedule,
   updateEquipmentBlockedSchedule,
   deleteEquipmentBlockedSchedule,
   type BlockedSchedule,
} from '../../../services/equipment.management';
import { formatDatetime, toDatetimeLocal } from '../../../utils/dateUtils';
import { getUser } from '../../../services/auth.storage';
import { Plus, Trash2, Edit3, Lock, AlertTriangle } from 'lucide-react';
import TabLoadingSpinner from './shared/TabLoadingSpinner';
import TabError from './shared/TabError';
import ModalFooter from './shared/ModalFooter';
import TablePagination from './shared/TablePagination';
import ConfirmModal from '../../ConfirmModal';

const PAGE_SIZE = 4;

export type BlockedSchedulesTabProps = {
   equipmentId: string;
};

export default function BlockedSchedulesTab({ equipmentId }: BlockedSchedulesTabProps) {
   const { t } = useTranslation();
   const [history, setHistory] = useState<BlockedSchedule[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<string | null>(null);
   const [page, setPage] = useState(1);

   // Modal states
   const [showModal, setShowModal] = useState(false);
   const [editingRecord, setEditingRecord] = useState<BlockedSchedule | null>(null);

   // Form states
   const [formStart, setFormStart] = useState('');
   const [formEnd, setFormEnd] = useState('');
   const [formReason, setFormReason] = useState('');
   const [formError, setFormError] = useState<string | null>(null);

   // Delete confirmation states
   const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
   const [isDeleting, setIsDeleting] = useState(false);

   const user = getUser();
   const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'LAB_ADMIN';

   const fetchHistory = async () => {
      try {
         setLoading(true);
         const response = await getEquipmentBlockedSchedules(equipmentId);
         setHistory(
            (response.data || []).sort(
               (a: BlockedSchedule, b: BlockedSchedule) =>
                  new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
            )
         );
         setError(null);
      } catch (err: any) {
         setError('Failed to fetch blocked schedules.');
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void fetchHistory();
   }, [equipmentId]);

   const isPast = (endTimeIso: string) => new Date(endTimeIso).getTime() < Date.now();

   const paginatedHistory = useMemo(
      () => history.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      [history, page]
   );

   // CRUD Handlers
   const handleAddClick = () => {
      setEditingRecord(null);
      const now = new Date();
      const inOneHour = new Date(now.getTime() + 60 * 60 * 1000);
      setFormStart(toDatetimeLocal(now.toISOString()));
      setFormEnd(toDatetimeLocal(inOneHour.toISOString()));
      setFormReason('');
      setFormError(null);
      setShowModal(true);
   };

   const handleEditClick = (record: BlockedSchedule) => {
      if (isPast(record.end_time)) {
         alert(t('past_blocked_slots_cannot_edit'));
         return;
      }
      setEditingRecord(record);
      setFormStart(toDatetimeLocal(record.start_time));
      setFormEnd(toDatetimeLocal(record.end_time));
      setFormReason(record.reason || '');
      setFormError(null);
      setShowModal(true);
   };

   const handleDeleteClick = (id: string, endTime: string) => {
      if (isPast(endTime)) {
         alert(t('past_blocked_slots_cannot_remove'));
         return;
      }
      setDeleteTargetId(id);
   };

   const handleDeleteConfirm = async () => {
      if (!deleteTargetId) return;
      try {
         setIsDeleting(true);
         await deleteEquipmentBlockedSchedule(equipmentId, deleteTargetId);
         setHistory((prev) => prev.filter((item) => item.block_id !== deleteTargetId));
         setDeleteTargetId(null);
      } catch (err) {
         alert(t('failed_remove_blocked_schedule'));
      } finally {
         setIsDeleting(false);
      }
   };

   const handleFormSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setFormError(null);

      const start = new Date(formStart);
      const end = new Date(formEnd);

      if (start >= end) {
         setFormError('End date/time must be after start date/time.');
         return;
      }

      const payload = {
         start_time: start.toISOString(),
         end_time: end.toISOString(),
         reason: formReason,
      };

      try {
         if (editingRecord) {
            const response = await updateEquipmentBlockedSchedule(
               equipmentId,
               editingRecord.block_id,
               payload
            );
            setHistory((prev) =>
               prev.map((item) => (item.block_id === editingRecord.block_id ? response.data : item))
            );
         } else {
            const response = await createEquipmentBlockedSchedule(equipmentId, payload);
            setHistory((prev) =>
               [...prev, response.data].sort(
                  (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
               )
            );
         }
         setShowModal(false);
      } catch (err: any) {
         const code = err?.response?.data?.code;
         if (code === 'blocked_schedule_overlap') {
            setFormError('This timeframe overlaps with an existing blocked schedule.');
         } else {
            setFormError('Failed to save blocked schedule.');
         }
      }
   };

   if (loading) return <TabLoadingSpinner />;
   if (error) return <TabError message={error} />;

   return (
      <div className="space-y-4">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h3 className="text-lg font-bold text-primary">{t('manage_availability')}</h3>

            {isAdmin && (
               <div className="flex flex-wrap items-center gap-3">
                  <button
                     type="button"
                     onClick={handleAddClick}
                     className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-selected active:scale-95 transition cursor-pointer"
                  >
                     <Plus size={14} />
                     {t('block_slot')}
                  </button>
               </div>
            )}
         </div>

         <div className="overflow-x-auto rounded-2xl border border-light-gray shadow-sm">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm font-semibold text-secondary">
                     <th className="px-6 py-3">{t('start_date_time')}</th>
                     <th className="px-6 py-3">{t('end_date_time')}</th>
                     <th className="px-6 py-3">{t('reason_description')}</th>
                     <th className="px-6 py-3">Status</th>
                     {isAdmin && <th className="px-6 py-3 text-right">{t('actions')}</th>}
                  </tr>
               </thead>
               <tbody className="bg-white">
                  {paginatedHistory.length === 0 ? (
                     <tr>
                        <td
                           className="px-6 py-8 text-center text-secondary"
                           colSpan={isAdmin ? 5 : 4}
                        >
                           {t('no_blocked_schedules')}
                        </td>
                     </tr>
                  ) : (
                     paginatedHistory.map((record) => {
                        const past = isPast(record.end_time);
                        return (
                           <tr
                              key={record.block_id}
                              className={`border-b border-light-gray bg-white text-primary hover:bg-gray-50 last:border-b-0 ${past ? 'opacity-50 bg-slate-50/50' : ''}`}
                           >
                              <td className="px-6 py-4 whitespace-nowrap">
                                 {formatDatetime(record.start_time)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                 {formatDatetime(record.end_time)}
                              </td>
                              <td className="px-6 py-4 max-w-xs truncate text-primary">
                                 {record.reason || t('blocked')}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                 {past ? (
                                    <span
                                       className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${'bg-red-50 border-red text-red'}`}
                                    >
                                       <Lock size={14} className="mr-1" />
                                       {t('past')}
                                    </span>
                                 ) : (
                                    <span
                                       className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${'bg-emerald-50 border-green text-green'}`}
                                    >
                                       {t('active_future')}
                                    </span>
                                 )}
                              </td>
                              {isAdmin && (
                                 <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                       <button
                                          type="button"
                                          onClick={() => handleEditClick(record)}
                                          disabled={past}
                                          className={`rounded-lg bg-light-gray p-2 transition active:scale-95 ${past ? 'cursor-not-allowed text-secondary' : 'text-primary hover:bg-secondary cursor-pointer'}`}
                                          title={
                                             past
                                                ? t('past_blocked_slots_cannot_edit')
                                                : t('edit_blocked_slot_title')
                                          }
                                       >
                                          <Edit3 size={14} />
                                       </button>
                                       <button
                                          type="button"
                                          onClick={() =>
                                             handleDeleteClick(record.block_id, record.end_time)
                                          }
                                          disabled={past}
                                          className={`rounded-lg bg-light-gray p-2 transition active:scale-95 ${past ? 'cursor-not-allowed text-red' : 'text-red hover:bg-red-max cursor-pointer'}`}
                                          title={
                                             past
                                                ? t('past_blocked_slots_cannot_remove')
                                                : t('remove_blocked_slot_title')
                                          }
                                       >
                                          <Trash2 size={14} />
                                       </button>
                                    </div>
                                 </td>
                              )}
                           </tr>
                        );
                     })
                  )}
               </tbody>
            </table>
         </div>

         <TablePagination
            page={page}
            pageSize={PAGE_SIZE}
            total={history.length}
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
                        {editingRecord ? t('edit_blocked_slot') : t('add_blocked_slot')}
                     </h3>
                  </div>

                  {formError && (
                     <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                        <AlertTriangle size={16} className="shrink-0" />
                        <span>{formError}</span>
                     </div>
                  )}

                  <div className="space-y-3">
                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('start_date_time')}
                        </span>
                        <input
                           type="datetime-local"
                           required
                           value={formStart}
                           onChange={(e) => setFormStart(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        />
                     </label>

                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('end_date_time')}
                        </span>
                        <input
                           type="datetime-local"
                           required
                           value={formEnd}
                           onChange={(e) => setFormEnd(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-field px-4 py-2.5 outline-none text-primary cursor-pointer"
                        />
                     </label>

                     <label className="block">
                        <span className="block text-sm font-semibold text-secondary mb-1">
                           {t('reason_description')}
                        </span>
                        <textarea
                           value={formReason}
                           onChange={(e) => setFormReason(e.target.value)}
                           placeholder={t('reason_description_placeholder')}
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
            message={t('delete_blocked_schedule_confirmation')}
            confirmLabel={t('delete') || 'Delete'}
            cancelLabel={t('cancel') || 'Cancel'}
            loading={isDeleting}
            onCancel={() => setDeleteTargetId(null)}
            onConfirm={handleDeleteConfirm}
         />
      </div>
   );
}
