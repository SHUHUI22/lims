import { useEffect, useMemo, useState } from 'react';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ConfirmModal from '../components/ConfirmModal';
import {
   deleteEquipment,
   getEquipmentList,
   type EquipmentRow,
} from '../services/equipment.management';
import { getUser } from '../services/auth.storage';

export default function EquipmentManagement() {
   const { t } = useTranslation();
   const [equipmentRows, setEquipmentRows] = useState<EquipmentRow[]>([]);
   const [search, setSearch] = useState('');
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [page, setPage] = useState(1);
   const pageSize = 8;
   const [deleteTarget, setDeleteTarget] = useState<EquipmentRow | null>(null);
   const [deleting, setDeleting] = useState(false);

   const role = getUser()?.role;
   const isSuperAdmin = role === 'SUPER_ADMIN';
   const navigate = useNavigate();

   const canShowEquipment = useMemo(() => role === 'SUPER_ADMIN' || role === 'LAB_ADMIN', [role]);

   const getStatusBadgeStyle = (status: string) => {
      switch (status) {
         case 'ACTIVE':
            return 'bg-light-green text-green border-green';
         case 'MAINTENANCE':
            return 'bg-light-yellow text-yellow border-yellow';
         case 'CALIBRATION':
            return 'bg-light-orange text-orange border-orange';
         case 'IN_BREAKDOWN':
            return 'bg-light-red text-red border-red';
         default:
            return 'bg-field text-secondary border-light-gray';
      }
   };

   const getStatusLabel = (status: string) => status.replaceAll('_', ' ');

   const filteredEquipmentRows = useMemo(() => {
      const query = search.trim().toLowerCase();

      if (!query) {
         return equipmentRows;
      }

      return equipmentRows.filter((equipment) => {
         const fields = [
            equipment.equipment_name,
            equipment.category,
            equipment.pic_name || '',
            equipment.status,
            equipment.lab_name,
         ];

         return fields.some((value) => value.toLowerCase().includes(query));
      });
   }, [equipmentRows, search]);

   const paginatedEquipmentRows = useMemo(() => {
      const start = (page - 1) * pageSize;
      const end = start + pageSize;

      return filteredEquipmentRows.slice(start, end);
   }, [filteredEquipmentRows, page]);

   useEffect(() => {
      const totalPages = Math.max(1, Math.ceil(filteredEquipmentRows.length / pageSize));

      if (page > totalPages) {
         setPage(totalPages);
      }
   }, [filteredEquipmentRows, page]);

   const loadEquipment = async () => {
      if (!canShowEquipment) {
         setLoading(false);
         setError(t('forbidden'));
         return;
      }

      try {
         setLoading(true);
         setError('');
         const response = await getEquipmentList();
         setEquipmentRows(response.data || []);
      } catch (loadError: any) {
         const code = loadError?.response?.data?.code;
         setError(code ? t(code) : t('unable_to_load_equipment'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void loadEquipment();
   }, [canShowEquipment, t]);

   const handleDeleteClick = (equipment: EquipmentRow) => {
      setDeleteTarget(equipment);
   };

   const confirmDelete = async () => {
      if (!deleteTarget) return;

      try {
         setDeleting(true);
         setError('');
         await deleteEquipment(deleteTarget.equipment_id);
         setDeleteTarget(null);
         await loadEquipment();
      } catch (deleteError: any) {
         const code = deleteError?.response?.data?.code;
         setError(code ? t(code) : t('unable_to_load_equipment'));
      } finally {
         setDeleting(false);
      }
   };

   return (
      <div className="space-y-6">
         <div className="flex flex-col gap-4">
            <div className="max-w-2xl">
               <h1 className="text-3xl font-bold text-primary">{t('menu_equipment_management')}</h1>
               <p className="mt-2 text-secondary">{t('equipment_management_message')}</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
               <div className="relative w-full sm:flex-1 sm:max-w-xl">
                  <input
                     value={search}
                     onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                     }}
                     placeholder={t('search_equipment')}
                     className="text-secondary bg-white w-full rounded-xl border border-light-gray py-3 pl-4 pr-4 outline-none transition focus:border-primary"
                  />
               </div>

               <button
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-medium text-white transition hover:bg-selected active:scale-95 sm:w-auto cursor-pointer"
                  type="button"
                  onClick={() => navigate('/equipment-management/add')}
               >
                  <Plus size={18} />
                  {t('add_equipment')}
               </button>
            </div>
         </div>

         <div className="overflow-x-auto rounded-2xl shadow-sm border border-light-gray">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm text-secondary">
                     <th className="px-6 py-3">{t('equipment_name')}</th>
                     <th className="px-6 py-3">{t('category')}</th>
                     {isSuperAdmin && <th className="px-6 py-3">{t('lab_name')}</th>}
                     <th className="px-6 py-3">{t('pic_name')}</th>
                     <th className="px-6 py-3">{t('status')}</th>
                     <th className="px-6 py-3 text-right">{t('actions')}</th>
                  </tr>
               </thead>

               <tbody className="bg-white">
                  {!loading && filteredEquipmentRows.length === 0 && !error && (
                     <tr>
                        <td
                           className="px-6 py-8 text-center text-secondary"
                           colSpan={isSuperAdmin ? 6 : 5}
                        >
                           {t('no_equipment_found')}
                        </td>
                     </tr>
                  )}

                  {paginatedEquipmentRows.map((equipment) => (
                     <tr
                        key={equipment.equipment_id}
                        className="hover:bg-slate-50/50 transition border-b last:border-b-0 border-light-gray"
                     >
                        <td className="px-6 py-3 text-primary font-semibold">
                           {equipment.equipment_name}
                        </td>
                        <td className="px-6 py-3 text-primary font-semibold">{equipment.category}</td>
                        {isSuperAdmin && <td className="px-6 py-3 text-primary font-semibold">{equipment.lab_name}</td>}
                        <td className="px-6 py-3 text-primary font-semibold">{equipment.pic_name || '-'}</td>
                        <td className="px-6 py-3">
                           <span
                              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${getStatusBadgeStyle(equipment.status)}`}
                           >
                              {getStatusLabel(equipment.status)}
                           </span>
                        </td>
                        <td className="px-6 py-3">
                           <div className="flex items-center justify-end gap-3">
                              <button
                                 className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                 type="button"
                                 title={t('view')}
                                 onClick={() =>
                                    navigate(`/equipment-management/${equipment.equipment_id}`)
                                 }
                              >
                                 <Eye size={18} />
                              </button>

                              <button
                                 className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                 type="button"
                                 title={t('edit')}
                                 onClick={() =>
                                    navigate(`/equipment-management/${equipment.equipment_id}/edit`)
                                 }
                              >
                                 <Pencil size={18} />
                              </button>

                              <button
                                 className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
                                 type="button"
                                 title={t('delete')}
                                 onClick={() => handleDeleteClick(equipment)}
                              >
                                 <Trash2 size={18} />
                              </button>
                           </div>
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {!loading && filteredEquipmentRows.length > pageSize && (
            <div className="mt-4 flex justify-end">
               <div className="flex items-center gap-4 text-sm text-secondary">
                  <div>
                     {t('showing_pagination', {
                        start: (page - 1) * pageSize + 1,
                        end: Math.min(page * pageSize, filteredEquipmentRows.length),
                        total: filteredEquipmentRows.length,
                     })}
                  </div>

                  <div className="flex items-center gap-2">
                     <button
                        type="button"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="bg-primary rounded-lg px-3 py-1 text-sm text-white border cursor-pointer hover:bg-selected active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary disabled:active:scale-100"
                     >
                        {t('previous')}
                     </button>

                     <button
                        type="button"
                        onClick={() => setPage((p) => p + 1)}
                        disabled={page * pageSize >= filteredEquipmentRows.length}
                        className="bg-primary rounded-lg px-3 py-1 text-sm text-white border cursor-pointer hover:bg-selected active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary disabled:active:scale-100"
                     >
                        {t('next')}
                     </button>
                  </div>
               </div>
            </div>
         )}

         {loading && (
            <div className="py-10 text-center text-secondary">{t('loading_equipment')}</div>
         )}
         {!loading && error && <div className="py-10 text-center text-red">{error}</div>}

         <ConfirmModal
            open={Boolean(deleteTarget)}
            title={t('confirm_delete')}
            message={
               deleteTarget ? (
                  <span>
                     {t('delete_equipment_confirmation_message', {
                        equipment_name: deleteTarget.equipment_name,
                     })}
                  </span>
               ) : null
            }
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            loading={deleting}
            onCancel={() => {
               if (!deleting) {
                  setDeleteTarget(null);
               }
            }}
            onConfirm={() => {
               void confirmDelete();
            }}
         />
      </div>
   );
}
