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
import TablePagination from '../components/equipment/tabs/shared/TablePagination';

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

         {/* Main table card */}
         <div className="bg-white rounded-2xl border border-light-gray shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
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
                     {loading && (
                        <tr>
                           <td
                              className="px-6 py-12 text-center text-secondary font-medium"
                              colSpan={isSuperAdmin ? 6 : 5}
                           >
                              {t('loading_equipment')}
                           </td>
                        </tr>
                     )}

                     {!loading && error && (
                        <tr>
                           <td
                              className="px-6 py-12 text-center text-red font-medium"
                              colSpan={isSuperAdmin ? 6 : 5}
                           >
                              {error}
                           </td>
                        </tr>
                     )}

                     {!loading && !error && filteredEquipmentRows.length === 0 && (
                        <tr>
                           <td
                              className="px-6 py-12 text-center text-secondary font-medium"
                              colSpan={isSuperAdmin ? 6 : 5}
                           >
                              {t('no_equipment_found')}
                           </td>
                        </tr>
                     )}

                     {!loading &&
                        !error &&
                        paginatedEquipmentRows.map((equipment) => (
                           <tr
                              key={equipment.equipment_id}
                              className="hover:bg-slate-50/50 transition border-b last:border-b-0 border-light-gray text-sm"
                           >
                              <td className="px-6 py-3 text-primary font-semibold">
                                 {equipment.equipment_name}
                              </td>
                              <td className="px-6 py-3 text-primary font-semibold">{equipment.category}</td>
                              {isSuperAdmin && (
                                 <td className="px-6 py-3 text-primary font-semibold">{equipment.lab_name}</td>
                              )}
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

            {/* Pagination footer */}
            {!loading && !error && filteredEquipmentRows.length > pageSize && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                  <TablePagination
                     page={page}
                     pageSize={pageSize}
                     total={filteredEquipmentRows.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>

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
