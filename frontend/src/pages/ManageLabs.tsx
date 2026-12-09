import { useEffect, useState, useRef } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, Pencil, Plus, Search, Trash2, Inbox, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
   createLab,
   updateLab,
   deleteLab,
   getFaculties,
   getDepartments,
   getLabs,
   type FacultyOption,
   type DepartmentOption,
   type LaboratorySummary,
} from '../services/manage.labs';
import { listLabAdmins, assignLabAdmin, unassignLabAdmin } from '../services/manage.labs';
import { searchInternalUsers, type InternalUserSearchItem } from '../services/people-directory';
import ConfirmModal from '../components/ConfirmModal';
import { useErrorPopup } from '../hooks/useErrorPopup';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import { getApiErrorText, type ErrorText } from '../utils/apiMessage';
import InlineError from '../components/InlineError';
import LoadError from '../components/LoadError';

type LabAdminListItem = {
   user_id: string;
   user: {
      user: {
         full_name: string;
         email: string;
      };
   };
};

function ManageLabs() {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const [search, setSearch] = useState('');
   const [filterFaculty, setFilterFaculty] = useState('ALL');
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [loading, setLoading] = useState(true);
   const [loadError, setLoadError] = useState<ErrorText | null>(null);
   const [reloadKey, setReloadKey] = useState(0);
   const [page, setPage] = useState(1);
   const [pageSize] = useState(10);
   const [total, setTotal] = useState(0);
   const [isCreateOpen, setIsCreateOpen] = useState(false);
   const [editingId, setEditingId] = useState<string | null>(null);
   const [deletingLab, setDeletingLab] = useState<{ lab_id: string; lab_name: string } | null>(
      null
   );
   const [isDeleting, setIsDeleting] = useState(false);
   const [admins, setAdmins] = useState<LabAdminListItem[]>([]);
   const [initialAdmins, setInitialAdmins] = useState<LabAdminListItem[]>([]);
   const [createModalSelectedAdmins, setCreateModalSelectedAdmins] = useState<
      InternalUserSearchItem[]
   >([]);
   const [searchUsersQuery, setSearchUsersQuery] = useState('');
   const [searchResults, setSearchResults] = useState<InternalUserSearchItem[]>([]);
   const [searchLoading, setSearchLoading] = useState(false);
   const [searchError, setSearchError] = useState<ErrorText | null>(null);
   const [isAdminDropdownOpen, setIsAdminDropdownOpen] = useState(false);
   const adminDropdownRef = useRef<HTMLDivElement>(null);
   const adminInputRef = useRef<HTMLInputElement>(null);

   const [facultyLoading, setFacultyLoading] = useState(false);
   const [departmentLoading, setDepartmentLoading] = useState(false);
   const [createForm, setCreateForm] = useState({
      faculty_id: '',
      department_id: '',
      lab_name: '',
      location: '',
   });
   const [isCreating, setIsCreating] = useState(false);
   const [faculties, setFaculties] = useState<FacultyOption[]>([]);
   const [departments, setDepartments] = useState<DepartmentOption[]>([]);
   // option lookups for the Add/Edit Lab form
   const [facultiesError, setFacultiesError] = useState<ErrorText | null>(null);
   const [departmentsError, setDepartmentsError] = useState<ErrorText | null>(null);
   const [adminsError, setAdminsError] = useState<ErrorText | null>(null);

   // Load faculty options for the create form
   const loadFaculties = async () => {
      try {
         setFacultyLoading(true);
         setFacultiesError(null);

         const response = await getFaculties();
         setFaculties(response.data);
      } catch (err) {
         setFaculties([]);
         setFacultiesError(getApiErrorText(err, 'common.load_faculties_failed'));
      } finally {
         setFacultyLoading(false);
      }
   };

   useEffect(() => {
      void loadFaculties();
   }, []);

   // Load department options cascading based on selected faculty
   const loadDepartmentsForFaculty = async (facultyId: string, keepDepartmentId?: string) => {
      if (!facultyId) {
         setDepartments([]);
         setDepartmentsError(null);
         setCreateForm((current) => ({ ...current, department_id: '' }));
         return;
      }

      try {
         setDepartmentLoading(true);
         setDepartmentsError(null);
         const response = await getDepartments(facultyId);
         setDepartments(response.data);
         if (keepDepartmentId) {
            setCreateForm((current) => ({ ...current, department_id: keepDepartmentId }));
         }
      } catch (err) {
         setDepartments([]);
         setDepartmentsError(getApiErrorText(err, 'lab.load_departments_failed'));
      } finally {
         setDepartmentLoading(false);
      }
   };

   useEffect(() => {
      const loadLabs = async () => {
         try {
            setLoading(true);
            setLoadError(null);

            const response = await getLabs(page, pageSize, search, filterFaculty);
            setLabs(response.data.data);
            setTotal(response.data.total);
         } catch (err: any) {
            setLoadError(getApiErrorText(err, 'lab.unable_to_load_laboratories'));
         } finally {
            setLoading(false);
         }
      };

      void loadLabs();
   }, [page, pageSize, search, filterFaculty, reloadKey]);

   const hasActiveFilters = Boolean(search.trim() || (filterFaculty && filterFaculty !== 'ALL'));

   const resetFilters = () => {
      setSearch('');
      setFilterFaculty('ALL');
      setPage(1);
   };

   // Open delete confirmation modal
   const handleDelete = (labId: string, labName: string) => {
      setDeletingLab({ lab_id: labId, lab_name: labName });
   };

   // load admins for an existing lab (used when editing)
   const loadAdminsForLab = async (labId: string) => {
      setSearchUsersQuery('');
      setSearchResults([]);
      setAdminsError(null);

      try {
         const resp = await listLabAdmins(labId);
         const loadedAdmins: LabAdminListItem[] = (resp.data || []).map((item: any) => ({
            user_id: item.user_id,
            user: {
               user: {
                  full_name: item?.user?.user?.full_name ?? '',
                  email: item?.user?.user?.email ?? '',
               },
            },
         }));
         setAdmins(loadedAdmins);
         setInitialAdmins(loadedAdmins);
      } catch (err) {
         setAdmins([]);
         setInitialAdmins([]);
         // without this the form would say the lab has no admins
         setAdminsError(getApiErrorText(err, 'lab.load_admins_failed'));
      }
   };

   const runLabAdminSearch = async (query: string) => {
      const trimmedQuery = query.trim();

      setSearchError(null);
      if (!trimmedQuery) {
         setSearchResults([]);
         return;
      }

      setSearchLoading(true);
      try {
         const resp = await searchInternalUsers(trimmedQuery, 20, 0, editingId ?? undefined);
         setSearchResults(resp.data || []);
      } catch (err) {
         console.error('people-directory search error', err);
         setSearchResults([]);
         setSearchError(getApiErrorText(err, 'lab.search_users_failed'));
      } finally {
         setSearchLoading(false);
      }
   };


   const toLabAdminListItem = (user: InternalUserSearchItem): LabAdminListItem => ({
      user_id: user.user_id,
      user: {
         user: {
            full_name: user.full_name,
            email: user.email,
         },
      },
   });

   // debounce search with loading state
   useEffect(() => {
      const t = setTimeout(async () => {
         void runLabAdminSearch(searchUsersQuery);
      }, 300);

      return () => clearTimeout(t);
   }, [searchUsersQuery, editingId]);

   // Handle click outside to close admin dropdown
   useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
         if (adminDropdownRef.current && !adminDropdownRef.current.contains(event.target as Node)) {
            setIsAdminDropdownOpen(false);
         }
      };

      document.addEventListener('mousedown', handleClickOutside);
      return () => {
         document.removeEventListener('mousedown', handleClickOutside);
      };
   }, []);

   const handleAddAdmin = (user: InternalUserSearchItem) => {
      if (editingId) {
         setAdmins((current) => {
            if (current.find((item) => item.user_id === user.user_id)) return current;
            return [...current, toLabAdminListItem(user)];
         });
      } else {
         setCreateModalSelectedAdmins((c) => {
            if (c.find((x) => x.user_id === user.user_id)) return c;
            return [...c, user];
         });
      }

      setSearchUsersQuery('');
      setSearchResults([]);
      setIsAdminDropdownOpen(false);
   };

   const handleUnassign = async (userId: string) => {
      if (editingId) {
         // editing existing lab: stage the removal until Save Changes
         setAdmins((current) => current.filter((item) => item.user_id !== userId));
      } else {
         // remove from local create modal selection
         setCreateModalSelectedAdmins((c) => c.filter((x) => x.user_id !== userId));
      }
   };

   // Confirm delete action
   const confirmDelete = async () => {
      if (!deletingLab) return;

      try {
         setIsDeleting(true);

         await deleteLab(deletingLab.lab_id);

         // Reload current page; if the page becomes empty after delete, move back one page
         const response = await getLabs(page, pageSize, search, filterFaculty);

         if (response.data.data.length === 0 && page > 1) {
            // move to previous page and reload
            setPage((p) => p - 1);
            const resp2 = await getLabs(page - 1, pageSize, search, filterFaculty);
            setLabs(resp2.data.data);
            setTotal(resp2.data.total);
         } else {
            setLabs(response.data.data);
            setTotal(response.data.total);
         }

         setDeletingLab(null);
      } catch (err: any) {
         setDeletingLab(null);
         showActionError(err, 'common.delete_failed', 'lab.unable_to_delete_laboratory');
      } finally {
         setIsDeleting(false);
      }
   };

   const openCreateDialog = () => {
      setEditingId(null);
      setIsCreateOpen(true);
      setAdmins([]);
      setInitialAdmins([]);
      setCreateModalSelectedAdmins([]);
      setDepartments([]);
      setCreateForm({
         faculty_id: '',
         department_id: '',
         lab_name: '',
         location: '',
      });
      // errors from a previous Edit do not belong to a new lab
      setDepartmentsError(null);
      setAdminsError(null);
      if (faculties.length === 0) void loadFaculties();
   };

   const handleEdit = (lab: LaboratorySummary) => {
      setEditingId(lab.lab_id);
      setCreateForm({
         faculty_id: String(lab.faculty_id),
         department_id: String(lab.department_id || ''),
         lab_name: lab.lab_name,
         location: lab.location,
      });
      setIsCreateOpen(true);
      void loadAdminsForLab(lab.lab_id);
      if (faculties.length === 0) void loadFaculties();
      void loadDepartmentsForFaculty(String(lab.faculty_id), String(lab.department_id || ''));
   };

   // Generic onChange handler for create form fields. Uses the input `name` to update `createForm`.
   const handleCreateInput = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const { name, value } = event.target;

      if (name === 'faculty_id') {
         setCreateForm((current) => ({ ...current, faculty_id: value, department_id: '' }));
         void loadDepartmentsForFaculty(value);
      } else {
         setCreateForm((current) => ({ ...current, [name]: value }));
      }
   };

   // Close the create modal and reset form state
   const closeCreateDialog = () => {
      if (isCreating) {
         return;
      }

      setIsCreateOpen(false);
      setAdmins([]);
      setInitialAdmins([]);
      setCreateModalSelectedAdmins([]);
      setSearchUsersQuery('');
      setSearchResults([]);
      setIsAdminDropdownOpen(false);
      setDepartments([]);
      setCreateForm({
         faculty_id: '',
         department_id: '',
         lab_name: '',
         location: '',
      });
   };

   // Submit handler for creating a lab
   const handleCreateLab = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();

      try {
         setIsCreating(true);

         if (editingId) {
            await updateLab(editingId, {
               faculty_id: createForm.faculty_id,
               department_id: createForm.department_id,
               lab_name: createForm.lab_name.trim(),
               location: createForm.location.trim(),
            });

            const initialAdminIds = new Set(initialAdmins.map((admin) => admin.user_id));
            const currentAdminIds = new Set(admins.map((admin) => admin.user_id));

            for (const admin of admins) {
               if (!initialAdminIds.has(admin.user_id)) {
                  // eslint-disable-next-line no-await-in-loop
                  await assignLabAdmin(editingId, admin.user_id);
               }
            }

            for (const admin of initialAdmins) {
               if (!currentAdminIds.has(admin.user_id)) {
                  // eslint-disable-next-line no-await-in-loop
                  await unassignLabAdmin(editingId, admin.user_id);
               }
            }
         } else {
            const resp = await createLab({
               faculty_id: createForm.faculty_id,
               department_id: createForm.department_id,
               lab_name: createForm.lab_name.trim(),
               location: createForm.location.trim(),
            });

            // assign any admins selected during creation
            const newLabId = resp?.data?.lab?.lab_id;
            if (newLabId && createModalSelectedAdmins.length > 0) {
               for (const u of createModalSelectedAdmins) {
                  try {
                     // ignore individual failures
                     // eslint-disable-next-line no-await-in-loop
                     await assignLabAdmin(newLabId, u.user_id);
                  } catch (_) { }
               }
            }
         }

         const response = await getLabs(page, pageSize, search, filterFaculty);
         setLabs(response.data.data);
         setTotal(response.data.total);
         closeCreateDialog();
         setEditingId(null);
      } catch (createLabError: any) {
         showActionError(createLabError, 'common.save_failed', 'lab.unable_to_create_laboratory');
      } finally {
         setIsCreating(false);
      }
   };

   return (
      <div className="space-y-4 flex-1 flex flex-col">
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('nav.manage_labs')}</h1>

            <p className="mt-2 text-secondary">{t('lab.manage_labs_message')}</p>
         </div>

         {/* Filter Section & Add Lab Action */}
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
                     placeholder={t('lab.search_lab_placeholder', 'Search by lab name, location, department, or faculty...')}
                     className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search
                     size={16}
                     className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                  />
               </div>

               {/* Faculty Dropdown Filter */}
               <div className="relative">
                  <select
                     value={filterFaculty}
                     onChange={(e) => {
                        setFilterFaculty(e.target.value);
                        setPage(1);
                     }}
                     aria-label={t('lab.filter_by_faculty')}
                     className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                  >
                     <option value="ALL">{t('common.all_faculties', 'All Faculties')}</option>
                     {faculties.map((f) => (
                        <option key={f.faculty_id} value={f.faculty_id}>
                           {f.faculty_name}
                        </option>
                     ))}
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

            {/* Add Lab Button */}
            <button
               type="button"
               onClick={openCreateDialog}
               className="flex items-center justify-center gap-2 bg-primary text-white hover:bg-selected px-5 py-3.5 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition cursor-pointer active:scale-95 shrink-0 whitespace-nowrap self-stretch sm:self-auto"
            >
               <Plus size={18} />
               {t('lab.add_lab')}
            </button>
         </div>

         {/* Content Results: Loading, Error, Empty or Table (Booking Applications Table Style) */}
         {loading ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-12 text-center min-h-[360px]">
               <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent mb-3" />
               <p className="text-sm font-semibold text-secondary">{t('lab.loading_labs')}</p>
            </div>
         ) : loadError ? (
            <LoadError message={loadError} onRetry={() => setReloadKey((k) => k + 1)} />
         ) : labs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {hasActiveFilters
                     ? t('lab.no_labs_match_filter', 'No laboratories match the filter criteria.')
                     : t('lab.no_labs_found', 'No laboratories found')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {hasActiveFilters
                     ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                     : t('lab.no_labs_sub', 'Add your first laboratory to get started.')}
               </p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-3.5">{t('lab.lab_name')}</th>
                           <th className="px-4 py-3.5">{t('common.faculty')}</th>
                           <th className="px-4 py-3.5">{t('common.department')}</th>
                           <th className="px-4 py-3.5">{t('common.location')}</th>
                           <th className="px-4 py-3.5 text-center">{t('lab.equipment_count')}</th>
                           <th className="px-4 py-3.5 text-center">{t('common.actions')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                        {labs.map((lab) => (
                           <tr
                              key={lab.lab_id}
                              className="hover:bg-slate-50/50 transition"
                           >
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary leading-snug">
                                 {lab.lab_name}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                 {lab.faculty_name}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                 {lab.department_name || '—'}
                              </td>
                              <td className="px-4 py-3.5 align-middle font-semibold text-xs text-primary">
                                 {lab.location}
                              </td>
                              <td className="px-4 py-3.5 align-middle text-center font-semibold text-xs text-primary whitespace-nowrap">
                                 {lab.equipment_count}
                              </td>
                              <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                                 <div className="flex items-center justify-center gap-2">
                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                       type="button"
                                       onClick={() => handleEdit(lab)}
                                       title={t('lab.edit_lab', 'Edit Lab')}
                                    >
                                       <Pencil size={18} />
                                    </button>
                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-light-red active:scale-95 cursor-pointer flex items-center justify-center"
                                       type="button"
                                       onClick={() => handleDelete(lab.lab_id, lab.lab_name)}
                                       title={t('lab.delete_lab', 'Delete Lab')}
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
               {total > pageSize && (
                  <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                     <TablePagination
                        page={page}
                        pageSize={pageSize}
                        total={total}
                        onPageChange={setPage}
                        className="w-full"
                     />
                  </div>
               )}
            </div>
         )}

         {isCreateOpen && (
            <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
               onClick={closeCreateDialog}
            >
               <div
                  className="bg-white rounded-2xl w-full max-w-xl shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
               >
                  {/* Modal Header */}
                  <div className="p-5 border-b border-light-gray bg-field shrink-0">
                     <h3 className="text-2xl font-semibold text-primary">
                        {editingId ? t('lab.edit_lab') : t('lab.add_lab')}
                     </h3>
                  </div>

                  {/* Modal Body & Footer */}
                  <form onSubmit={handleCreateLab} className="flex flex-col flex-1 min-h-0">
                     <div className="p-6 space-y-4 overflow-y-auto flex-1 thin-scrollbar">
                        {(facultiesError || departmentsError || adminsError) && (
                           <InlineError
                              message={(facultiesError || departmentsError || adminsError)!}
                              onRetry={() => {
                                 if (facultiesError) void loadFaculties();
                                 if (departmentsError) void loadDepartmentsForFaculty(createForm.faculty_id, createForm.department_id || undefined);
                                 if (adminsError && editingId) void loadAdminsForLab(editingId);
                              }}
                           />
                        )}

                        {/* Faculty Field */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.faculty')} <span className="text-red">*</span>
                           </label>
                           <div className="relative">
                              <select
                                 name="faculty_id"
                                 value={createForm.faculty_id}
                                 onChange={handleCreateInput}
                                 disabled={facultyLoading}
                                 required
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer disabled:bg-field disabled:cursor-not-allowed"
                              >
                                 <option value="" disabled className="text-secondary">
                                    {facultyLoading ? t('lab.loading_faculties') : t('common.select_faculty')}
                                 </option>
                                 {faculties.map((faculty) => (
                                    <option
                                       key={faculty.faculty_id}
                                       value={faculty.faculty_id}
                                       className="text-primary"
                                    >
                                       {faculty.faculty_name}
                                    </option>
                                 ))}
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        {/* Department Field */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.department')} <span className="text-red">*</span>
                           </label>
                           <div className="relative">
                              <select
                                 name="department_id"
                                 value={createForm.department_id}
                                 onChange={handleCreateInput}
                                 disabled={!createForm.faculty_id || departmentLoading}
                                 required
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium cursor-pointer disabled:bg-field disabled:cursor-not-allowed"
                              >
                                 <option value="" disabled className="text-secondary">
                                    {!createForm.faculty_id
                                       ? t('lab.select_faculty_first')
                                       : departmentLoading
                                          ? t('lab.loading_departments')
                                          : t('common.select_department')}
                                 </option>
                                 {departments.map((dept) => (
                                    <option
                                       key={dept.department_id}
                                       value={dept.department_id}
                                       className="text-primary"
                                    >
                                       {dept.department_name}
                                    </option>
                                 ))}
                              </select>
                              <span className="absolute inset-y-0 right-4 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={16} />
                              </span>
                           </div>
                        </div>

                        {/* Lab Name Field */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('lab.lab_name')} <span className="text-red">*</span>
                           </label>
                           <input
                              name="lab_name"
                              value={createForm.lab_name}
                              onChange={handleCreateInput}
                              type="text"
                              placeholder="Infra Lab"
                              required
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* Location Field */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.location')} <span className="text-red">*</span>
                           </label>
                           <input
                              name="location"
                              value={createForm.location}
                              onChange={handleCreateInput}
                              type="text"
                              placeholder="KPPI, UM"
                              required
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>

                        {/* Lab Admins Section */}
                        <div className="mt-4 border-t border-light-gray pt-4 space-y-3">
                           <label className="text-sm font-semibold text-secondary block">
                              {t('lab.lab_admins_assigned', 'Lab Admins Assigned')}
                           </label>

                           <ul className="divide-y divide-light-gray/60 rounded-xl border border-light-gray bg-field/30 overflow-hidden px-3">
                              {editingId && admins.length === 0 && (
                                 <li className="py-3 text-xs text-secondary font-medium text-center">
                                    {t('lab.no_lab_admins_assigned')}
                                 </li>
                              )}
                              {editingId &&
                                 admins.map((a: any) => (
                                    <li
                                       key={a.user_id}
                                       className="flex items-center justify-between gap-4 py-2.5 first:pt-3 last:pb-3"
                                    >
                                       <div className="min-w-0">
                                          <div className="text-xs font-semibold text-primary truncate">
                                             {a.user.user.full_name}
                                          </div>
                                          <div className="text-[11px] text-secondary truncate">
                                             {a.user.user.email}
                                          </div>
                                       </div>
                                       <button
                                          className="rounded-lg bg-light-gray p-1.5 text-red transition hover:bg-light-red active:scale-95 cursor-pointer shrink-0"
                                          type="button"
                                          onClick={() => handleUnassign(a.user_id)}
                                          title={t('lab.remove_admin')}
                                       >
                                          <Trash2 size={16} />
                                       </button>
                                    </li>
                                 ))}

                              {!editingId && createModalSelectedAdmins.length === 0 && (
                                 <li className="py-3 text-xs text-secondary font-medium text-center">
                                    {t('lab.no_lab_admins_assigned')}
                                 </li>
                              )}
                              {!editingId &&
                                 createModalSelectedAdmins.map((u) => (
                                    <li
                                       key={u.user_id}
                                       className="flex items-center justify-between gap-4 py-2.5 first:pt-3 last:pb-3"
                                    >
                                       <div className="min-w-0">
                                          <div className="text-xs font-semibold text-primary truncate">
                                             {u.full_name}
                                          </div>
                                          <div className="text-[11px] text-secondary truncate">
                                             {u.email}
                                          </div>
                                       </div>
                                       <button
                                          className="rounded-lg bg-light-gray p-1.5 text-red transition hover:bg-light-red active:scale-95 cursor-pointer shrink-0"
                                          type="button"
                                          onClick={() => handleUnassign(u.user_id)}
                                          title={t('lab.remove_admin')}
                                       >
                                          <Trash2 size={16} />
                                       </button>
                                    </li>
                                 ))}
                           </ul>

                            <div className="space-y-2 pt-1">
                               <label className="text-sm font-semibold text-secondary block">
                                  {t('lab.search_lab_admin', 'Search Lab Admin')}
                               </label>
                               <div ref={adminDropdownRef} className="relative">
                                  <div className="relative">
                                     <Search
                                        size={18}
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                                     />
                                     <input
                                        ref={adminInputRef}
                                        type="text"
                                        value={searchUsersQuery}
                                        onChange={(e) => {
                                           setSearchUsersQuery(e.target.value);
                                           setIsAdminDropdownOpen(true);
                                        }}
                                        onFocus={() => {
                                           setIsAdminDropdownOpen(true);
                                        }}
                                        placeholder={t('lab.search_lab_admin_placeholder',
                                           'Search lab admin by name or email (e.g. Ahmad or ahmad@um.edu.my)...'
                                        )}
                                        className="w-full rounded-xl border border-light-gray bg-white pl-10 pr-10 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                                     />
                                     {searchUsersQuery && (
                                        <button
                                           type="button"
                                           onClick={() => {
                                              setSearchUsersQuery('');
                                              setSearchResults([]);
                                              setIsAdminDropdownOpen(false);
                                              adminInputRef.current?.focus();
                                           }}
                                           className="absolute right-3.5 top-1/2 -translate-y-1/2 text-secondary hover:text-primary transition cursor-pointer"
                                        >
                                           <X size={16} />
                                        </button>
                                     )}
                                  </div>

                                  {/* Dropdown Results */}
                                  {isAdminDropdownOpen && (
                                     <div className="absolute z-20 mt-1.5 w-full bg-white rounded-xl border border-light-gray shadow-xl max-h-64 overflow-y-auto divide-y divide-light-gray animate-in fade-in duration-100">
                                        {searchLoading ? (
                                           <div className="p-4 text-center text-xs text-secondary font-medium">
                                              {t('common.searching', 'Searching...')}
                                           </div>
                                        ) : searchError ? (
                                           <InlineError
                                              message={searchError}
                                              onRetry={() => void runLabAdminSearch(searchUsersQuery)}
                                              className="m-2"
                                           />
                                        ) : searchResults.length > 0 ? (
                                           searchResults.map((u) => {
                                              const isAlreadyAssigned = editingId
                                                 ? admins.some((a) => a.user_id === u.user_id)
                                                 : createModalSelectedAdmins.some((a) => a.user_id === u.user_id);

                                              return (
                                                 <button
                                                    key={u.user_id}
                                                    type="button"
                                                    disabled={isAlreadyAssigned}
                                                    onClick={() => handleAddAdmin(u)}
                                                    className={`w-full text-left p-3 transition flex items-center justify-between gap-3 group ${
                                                       isAlreadyAssigned
                                                          ? 'bg-slate-50 opacity-60 cursor-not-allowed'
                                                          : 'hover:bg-slate-50 cursor-pointer'
                                                    }`}
                                                 >
                                                    <div className="min-w-0 flex-1">
                                                       <div className="text-sm font-bold text-primary group-hover:text-selected transition-colors break-words leading-snug">
                                                          {u.full_name}
                                                       </div>
                                                       <div className="text-xs font-mono text-primary/70 mt-1 break-all">
                                                          {u.email}
                                                       </div>
                                                    </div>
                                                    {isAlreadyAssigned ? (
                                                       <span className="text-xs font-semibold text-secondary shrink-0">
                                                          {t('lab.already_assigned', 'Assigned')}
                                                       </span>
                                                    ) : (
                                                       <span className="text-xs font-semibold text-primary group-hover:text-selected opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                          {t('lab.assign', 'Assign')} &rarr;
                                                       </span>
                                                    )}
                                                 </button>
                                              );
                                           })
                                        ) : (
                                           <div className="p-4 text-center text-xs text-secondary font-medium">
                                              {searchUsersQuery.trim()
                                                 ? t('lab.user_not_found', 'No matching user found')
                                                 : t('lab.type_to_search_users', 'Type name or email to search users')}
                                           </div>
                                        )}
                                     </div>
                                  )}
                               </div>
                            </div>
                           </div>
                        </div>

                     {/* Modal Actions Footer */}
                     <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                        <button
                           type="button"
                           onClick={closeCreateDialog}
                           disabled={isCreating}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                        >
                           {t('common.cancel')}
                        </button>
                        <button
                           type="submit"
                           disabled={isCreating}
                           className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50"
                        >
                           {isCreating
                              ? t('common.saving')
                              : editingId
                                 ? t('common.save_changes')
                                 : t('lab.add_lab')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         <ConfirmModal
            open={!!deletingLab}
            title={t('common.confirm_delete') || 'Confirm delete'}
            message={
               deletingLab
                  ? `${t('lab.delete_lab_confirmation_message').replace('{{lab_name}}', deletingLab.lab_name)}`
                  : ''
            }
            confirmLabel={t('common.delete') || 'Delete'}
            cancelLabel={t('common.cancel')}
            loading={isDeleting}
            onCancel={() => setDeletingLab(null)}
            onConfirm={confirmDelete}
         />
         {errorPopup}
      </div>
   );
}

export default ManageLabs;
