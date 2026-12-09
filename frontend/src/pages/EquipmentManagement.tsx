import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Eye, Inbox, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ConfirmModal from '../components/ConfirmModal';
import {
   deleteEquipment,
   getEquipmentList,
   type EquipmentRow,
} from '../services/equipment.management';
import { getAvailableLabs, type LaboratorySummary } from '../services/manage.labs';
import { getUser } from '../services/auth.storage';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { getApiErrorText, type ErrorText } from '../utils/apiMessage';
import LoadError from '../components/LoadError';
import { useErrorPopup } from '../hooks/useErrorPopup';

export default function EquipmentManagement() {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const [equipmentRows, setEquipmentRows] = useState<EquipmentRow[]>([]);
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [search, setSearch] = useState('');
   const [filterStatus, setFilterStatus] = useState('ALL');
   const [filterLab, setFilterLab] = useState('ALL');
   const [loading, setLoading] = useState(true);
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [page, setPage] = useState(1);
   const pageSize = 10;
   const [deleteTarget, setDeleteTarget] = useState<EquipmentRow | null>(null);
   const [deleting, setDeleting] = useState(false);

   const role = getUser()?.role;
   const isSuperAdmin = role === 'SUPER_ADMIN';
   const navigate = useNavigate();

   const canShowEquipment = useMemo(() => role === 'SUPER_ADMIN' || role === 'LAB_ADMIN', [role]);

   const getStatusBadgeStyle = (status: string) => {
      switch (status) {
         case 'ACTIVE':
            return 'bg-light-green text-green border-green/20';
         case 'MAINTENANCE':
            return 'bg-light-yellow text-yellow border-yellow/20';
         case 'CALIBRATION':
            return 'bg-light-orange text-orange border-orange/20';
         case 'IN_BREAKDOWN':
            return 'bg-light-red text-red border-red/20';
         default:
            return 'bg-field text-secondary border-light-gray';
      }
   };

   const getStatusLabel = (status: string) => {
      switch (status) {
         case 'ACTIVE':
            return t('common.active', 'Active');
         case 'MAINTENANCE':
            return t('equipment.common.maintenance', 'Maintenance');
         case 'CALIBRATION':
            return t('equipment.common.calibration', 'Calibration');
         case 'IN_BREAKDOWN':
            return t('equipment.common.in_breakdown', 'In Breakdown');
         default:
            return status.replaceAll('_', ' ');
      }
   };

   const showLabFilter = useMemo(
      () => isSuperAdmin || (role === 'LAB_ADMIN' && labs.length > 1),
      [isSuperAdmin, role, labs.length]
   );

   const filteredEquipmentRows = useMemo(() => {
      const query = search.trim().toLowerCase();

      return equipmentRows.filter((equipment) => {
         if (filterStatus !== 'ALL' && equipment.status !== filterStatus) {
            return false;
         }

         if (showLabFilter && filterLab !== 'ALL' && equipment.lab_id !== filterLab) {
            return false;
         }

         if (!query) {
            return true;
         }

         const fields = [
            equipment.equipment_name,
            equipment.category,
            equipment.pic_name || '',
            equipment.status,
            equipment.lab_name,
         ];

         return fields.some((value) => value.toLowerCase().includes(query));
      });
   }, [equipmentRows, search, filterStatus, showLabFilter, filterLab]);

   const paginatedEquipmentRows = useMemo(() => {
      const start = (page - 1) * pageSize;
      const end = start + pageSize;

      return filteredEquipmentRows.slice(start, end);
   }, [filteredEquipmentRows, page, pageSize]);

   useEffect(() => {
      const totalPages = Math.max(1, Math.ceil(filteredEquipmentRows.length / pageSize));

      if (page > totalPages) {
         setPage(totalPages);
      }
   }, [filteredEquipmentRows, page, pageSize]);

   const hasActiveFilters = Boolean(
      search.trim() ||
         (filterStatus && filterStatus !== 'ALL') ||
         (showLabFilter && filterLab && filterLab !== 'ALL')
   );

   const resetFilters = () => {
      setSearch('');
      setFilterStatus('ALL');
      setFilterLab('ALL');
      setPage(1);
   };

   const loadEquipment = async () => {
      if (!canShowEquipment) {
         setLoading(false);
         setLoadError({ key: 'equipment.management.forbidden' });
         return;
      }

      try {
         setLoading(true);
         setLoadError(null);
         const [equipmentResponse, labsResponse] = await Promise.all([
            getEquipmentList(),
            getAvailableLabs().catch(() => ({ data: [] as LaboratorySummary[] })),
         ]);
         setEquipmentRows(equipmentResponse.data || []);
         setLabs(labsResponse.data || []);
      } catch (err: any) {
         setLoadError(getApiErrorText(err, 'equipment.common.unable_to_load_equipment'));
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
         await deleteEquipment(deleteTarget.equipment_id);
         setDeleteTarget(null);
         await loadEquipment();
      } catch (err: any) {
         setDeleteTarget(null);
         showActionError(err, 'common.delete_failed', 'equipment.management.unable_to_delete_equipment');
      } finally {
         setDeleting(false);
      }
   };

   return (
      <div className="space-y-4 flex-1 flex flex-col">
         {/* Page Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('nav.equipment_management')}</h1>
            <p className="mt-2 text-secondary">{t('equipment.management.equipment_management_message')}</p>
         </div>

         {/* Filter Section & Add Equipment Action */}
         <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="bg-white rounded-2xl border border-light-gray p-4 flex flex-1 flex-wrap items-center justify-between gap-3 shadow-xs min-w-0">
               {/* Search Input */}
               <div className="relative flex-1 min-w-[240px]">
                  <input
                     type="text"
                     value={search}
                     onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                     }}
                     placeholder={t('equipment.management.search_equipment_placeholder', 'Search by equipment name, category, lab, or PIC...')}
                     className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search
                     size={16}
                     className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                  />
               </div>

               {/* Lab Filter Dropdown (Super Admin, or Lab Admin assigned to > 1 lab) */}
               {showLabFilter && (
                  <div className="relative">
                     <select
                        value={filterLab}
                        onChange={(e) => {
                           setFilterLab(e.target.value);
                           setPage(1);
                        }}
                        aria-label={t('lab.filter_by_lab', 'Filter by lab')}
                        className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer max-w-[220px] truncate"
                     >
                        <option value="ALL">{t('lab.all_labs', 'All Labs')}</option>
                        {labs.map((lab) => (
                           <option key={lab.lab_id} value={lab.lab_id}>
                              {lab.lab_name}
                           </option>
                        ))}
                     </select>
                     <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>
               )}

               {/* Status Filter Dropdown */}
               <div className="relative">
                  <select
                     value={filterStatus}
                     onChange={(e) => {
                        setFilterStatus(e.target.value);
                        setPage(1);
                     }}
                     aria-label={t('common.filter_by_status')}
                     className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                  >
                     <option value="ALL">{t('common.all_statuses', 'All Statuses')}</option>
                     <option value="ACTIVE">{t('common.active', 'Active')}</option>
                     <option value="MAINTENANCE">{t('equipment.common.maintenance', 'Maintenance')}</option>
                     <option value="CALIBRATION">{t('equipment.common.calibration', 'Calibration')}</option>
                     <option value="IN_BREAKDOWN">{t('equipment.common.in_breakdown', 'In Breakdown')}</option>
                  </select>
                  <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                     <ChevronDown size={14} />
                  </span>
               </div>

               {/* Reset Filters Button */}
               {hasActiveFilters && (
                  <button
                     type="button"
                     onClick={resetFilters}
                     className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition cursor-pointer shrink-0 active:scale-95"
                     title={t('common.reset_all_filters')}
                  >
                     <span>{t('common.reset', 'Reset')}</span>
                  </button>
               )}
            </div>

            {/* Add Equipment Button */}
            <button
               type="button"
               onClick={() => navigate('/equipment-management/add')}
               className="flex items-center justify-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3.5 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer active:scale-95 shrink-0 whitespace-nowrap self-stretch sm:self-auto"
            >
               <Plus size={18} />
               {t('equipment.common.add_equipment')}
            </button>
         </div>

         {/* Content Results: Loading, Error, Empty or Table (Manage Labs Table Style) */}
         {loading ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-12 text-center min-h-[360px]">
               <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent mb-3" />
               <p className="text-sm font-semibold text-secondary">{t('equipment.common.loading_equipment')}</p>
            </div>
         ) : loadError ? (
            <LoadError message={loadError} onRetry={loadEquipment} />
         ) : filteredEquipmentRows.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {hasActiveFilters
                     ? t('equipment.management.no_equipment_match_filter', 'No equipment matches the filter criteria.')
                     : t('equipment.common.no_equipment_found', 'No equipment found.')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {hasActiveFilters
                     ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                     : t('equipment.management.no_equipment_sub', 'Add your first equipment to get started.')}
               </p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-6 py-3.5">{t('equipment.common.equipment_name')}</th>
                           <th className="px-4 py-3.5">{t('equipment.common.category')}</th>
                           {isSuperAdmin && <th className="px-4 py-3.5">{t('common.lab', 'Lab')}</th>}
                           <th className="px-4 py-3.5">{t('common.assigned_pic', 'Assigned PIC')}</th>
                           <th className="px-4 py-3.5 text-center">{t('common.status')}</th>
                           <th className="px-6 py-3.5 text-right">{t('common.actions')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                        {paginatedEquipmentRows.map((equipment) => (
                           <tr
                              key={equipment.equipment_id}
                              className="hover:bg-slate-50/50 transition"
                           >
                              <td className="px-6 py-3.5 align-middle font-semibold text-xs text-primary leading-snug">
                                 {equipment.equipment_name}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                 {equipment.category}
                              </td>
                              {isSuperAdmin && (
                                 <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                    {equipment.lab_name}
                                 </td>
                              )}
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                 {equipment.pic_name || '—'}
                              </td>
                              <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${getStatusBadgeStyle(equipment.status)}`}
                                 >
                                    {getStatusLabel(equipment.status)}
                                 </span>
                              </td>
                              <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap">
                                 <div className="flex items-center justify-end gap-2">
                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                       type="button"
                                       title={t('common.view')}
                                       onClick={() =>
                                          navigate(`/equipment-management/${equipment.equipment_id}`)
                                       }
                                    >
                                       <Eye size={18} />
                                    </button>

                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                       type="button"
                                       title={t('common.edit')}
                                       onClick={() =>
                                          navigate(`/equipment-management/${equipment.equipment_id}/edit`)
                                       }
                                    >
                                       <Pencil size={18} />
                                    </button>

                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                       type="button"
                                       title={t('common.delete')}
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

               {/* Pagination (card footer) */}
               {filteredEquipmentRows.length > pageSize && (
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
         )}

         <ConfirmModal
            open={Boolean(deleteTarget)}
            title={t('common.confirm_delete')}
            message={
               deleteTarget ? (
                  <span>
                     {t('equipment.management.delete_equipment_confirmation_message', {
                        equipment_name: deleteTarget.equipment_name,
                     })}
                  </span>
               ) : null
            }
            confirmLabel={t('common.delete')}
            cancelLabel={t('common.cancel')}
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
         {errorPopup}
      </div>
   );
}
