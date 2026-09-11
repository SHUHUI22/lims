import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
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

type LabAdminListItem = {
   user_id: string;
   user: {
      user: {
         full_name: string;
         email: string;
      };
   };
};

export default function ManageLabs() {
   const { t } = useTranslation();
   const [search, setSearch] = useState('');
   // when search changes, reset to first page
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [page, setPage] = useState(1);
   const [pageSize] = useState(8);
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
   const [selectedUser, setSelectedUser] = useState<InternalUserSearchItem | null>(null);
   const [isAssigning, setIsAssigning] = useState(false);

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

   // Load faculty options for the create form
   const loadFaculties = async () => {
      try {
         setFacultyLoading(true);

         const response = await getFaculties();
         setFaculties(response.data);
      } catch {
         setFaculties([]);
      } finally {
         setFacultyLoading(false);
      }
   };

   // Load department options cascading based on selected faculty
   const loadDepartmentsForFaculty = async (facultyId: string, keepDepartmentId?: string) => {
      if (!facultyId) {
         setDepartments([]);
         setCreateForm((current) => ({ ...current, department_id: '' }));
         return;
      }

      try {
         setDepartmentLoading(true);
         const response = await getDepartments(facultyId);
         setDepartments(response.data);
         if (keepDepartmentId) {
            setCreateForm((current) => ({ ...current, department_id: keepDepartmentId }));
         }
      } catch {
         setDepartments([]);
      } finally {
         setDepartmentLoading(false);
      }
   };

   useEffect(() => {
      const loadLabs = async () => {
         try {
            setLoading(true);
            setError('');

            const response = await getLabs(page, pageSize, search);
            setLabs(response.data.data);
            setTotal(response.data.total);
         } catch (loadError: any) {
            const code = loadError?.response?.data?.code;
            setError(code ? t(code) : t('unable_to_load_laboratories'));
         } finally {
            setLoading(false);
         }
      };

      void loadLabs();
   }, [page, pageSize, search]);

   // Open delete confirmation modal
   const handleDelete = (labId: string, labName: string) => {
      setDeletingLab({ lab_id: labId, lab_name: labName });
   };

   // load admins for an existing lab (used when editing)
   const loadAdminsForLab = async (labId: string) => {
      setSearchUsersQuery('');
      setSearchResults([]);
      setSelectedUser(null);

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
      }
   };

   const runLabAdminSearch = async (query: string) => {
      const trimmedQuery = query.trim();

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
      } finally {
         setSearchLoading(false);
      }
   };

   const handleSelectAdminSearchResult = (user: InternalUserSearchItem) => {
      setSelectedUser(user);
      setSearchUsersQuery(user.full_name);
      setSearchResults([]);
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

   const handleAssign = async () => {
      if (!selectedUser) return;

      try {
         setIsAssigning(true);

         if (editingId) {
            // editing existing lab: stage the assignment until Save Changes
            setAdmins((current) => {
               if (current.find((item) => item.user_id === selectedUser.user_id)) return current;
               return [...current, toLabAdminListItem(selectedUser)];
            });
         } else {
            // creating new lab: add to local selected list
            setCreateModalSelectedAdmins((c) => {
               if (c.find((x) => x.user_id === selectedUser.user_id)) return c;
               return [...c, selectedUser];
            });
         }

         setSelectedUser(null);
         setSearchUsersQuery('');
         setSearchResults([]);
      } catch (err: any) {
         // ignore for now
      } finally {
         setIsAssigning(false);
      }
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
         setError('');

         await deleteLab(deletingLab.lab_id);

         // Reload current page; if the page becomes empty after delete, move back one page
         const response = await getLabs(page, pageSize, search);

         if (response.data.data.length === 0 && page > 1) {
            // move to previous page and reload
            setPage((p) => p - 1);
            const resp2 = await getLabs(page - 1, pageSize, search);
            setLabs(resp2.data.data);
            setTotal(resp2.data.total);
         } else {
            setLabs(response.data.data);
            setTotal(response.data.total);
         }

         setDeletingLab(null);
      } catch (deleteError: any) {
         const code = deleteError?.response?.data?.code;
         setError(code ? t(code) : t('unable_to_delete_laboratory'));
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
      setError('');
      setAdmins([]);
      setInitialAdmins([]);
      setCreateModalSelectedAdmins([]);
      setSearchUsersQuery('');
      setSearchResults([]);
      setSelectedUser(null);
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
         setError('');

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

         const response = await getLabs(page, pageSize, search);
         setLabs(response.data.data);
         setTotal(response.data.total);
         closeCreateDialog();
         setEditingId(null);
      } catch (createLabError: any) {
         const code = createLabError?.response?.data?.code;
         setError(code ? t(code) : t('unable_to_create_laboratory'));
      } finally {
         setIsCreating(false);
      }
   };

   return (
      <div className="space-y-6">
         <div className="flex flex-col gap-4">
            <div className="max-w-2xl">
               <h1 className="text-3xl font-bold text-primary">{t('manage_labs')}</h1>

               <p className="mt-2 text-secondary">{t('manage_labs_message')}</p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
               <div className="relative w-full sm:flex-1 sm:max-w-xl">
                  <Search
                     size={18}
                     className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                  />

                  <input
                     value={search}
                     onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                     }}
                     placeholder={t('search_lab')}
                     className="text-secondary bg-white w-full rounded-xl border border-light-gray py-3 pl-10 pr-4 outline-none transition focus:border-primary"
                  />
               </div>

               <button
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-medium text-white transition hover:bg-selected active:scale-95 sm:w-auto"
                  type="button"
                  onClick={openCreateDialog}
               >
                  <Plus size={18} />
                  {t('add_lab')}
               </button>
            </div>
         </div>

         {/* Main table card */}
         {/* Table */}
         <div className="overflow-x-auto rounded-2xl shadow-sm border border-light-gray">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm text-secondary">
                     <th className="px-6 py-3">{t('lab_name')}</th>
                     <th className="px-6 py-3">{t('faculty')}</th>
                     <th className="px-6 py-3">{t('department')}</th>
                     <th className="px-6 py-3">{t('location')}</th>
                     <th className="px-6 py-3">{t('equipment_count')}</th>
                     <th className="px-6 py-3 text-right">{t('actions')}</th>
                  </tr>
               </thead>

               <tbody className="bg-white">
                  {!loading && labs.length === 0 && (
                     <tr>
                        <td className="px-6 py-8 text-center text-secondary" colSpan={6}>
                           {t('no_labs_found')}
                        </td>
                     </tr>
                  )}

                  {labs.map((lab) => (
                     <tr
                        key={lab.lab_id}
                        className="hover:bg-slate-50/50 transition border-b last:border-b-0 border-light-gray text-sm"
                     >
                        <td className="px-6 py-3 text-primary font-semibold">{lab.lab_name}</td>

                        <td className="px-6 py-3 text-primary font-semibold">{lab.faculty_name}</td>

                        <td className="px-6 py-3 text-primary font-semibold">
                           {lab.department_name || '-'}
                        </td>

                        <td className="px-6 py-3 text-primary font-semibold">{lab.location}</td>

                        <td className="px-6 py-3 text-primary font-semibold">{lab.equipment_count}</td>

                        <td className="px-6 py-3">
                           <div className="flex justify-end gap-2">
                              <button
                                 className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer"
                                 type="button"
                                 onClick={() => handleEdit(lab)}
                                 title="Edit lab"
                              >
                                 <Pencil size={18} />
                              </button>

                              <button
                                 className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
                                 type="button"
                                 onClick={() => handleDelete(lab.lab_id, lab.lab_name)}
                              >
                                 <Trash2 size={18} />
                              </button>
                              {/* Manage admins moved into add/edit modal; no extra button here */}
                           </div>
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {loading && <div className="py-10 text-center text-secondary">{t('loading_labs')}</div>}
         {!loading && error && <div className="py-10 text-center text-red">{error}</div>}

         {/* Pagination (card footer) - appears only when more rows than pageSize */}
         {total > pageSize && (
            <div className="mt-4 flex justify-end">
               <div className="flex items-center gap-4 text-sm text-secondary">
                  <div>{`Showing ${(page - 1) * pageSize + 1} - ${Math.min(page * pageSize, total)} of ${total}`}</div>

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
                        disabled={page * pageSize >= total}
                        className="bg-primary rounded-lg px-3 py-1 text-sm text-white border cursor-pointer hover:bg-selected active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary disabled:active:scale-100"
                     >
                        {t('next')}
                     </button>
                  </div>
               </div>
            </div>
         )}

         {isCreateOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4">
               <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-in fade-in zoom-in-95 duration-200 max-h-[95vh]">
                  {/* Modal Header */}
                  <div className="flex items-start justify-between gap-4 p-6 border-b border-light-gray bg-field">
                     <div>
                        <h3 className="text-2xl font-semibold text-primary">
                           {editingId ? t('edit_lab') : t('add_lab')}
                        </h3>
                     </div>
                  </div>

                  {/* Modal Body */}
                  <form className="p-6 space-y-4 overflow-y-auto calendar-scrollbar" onSubmit={handleCreateLab}>
                     <label className="block">
                        <span className="mb-2 block text-sm font-medium text-secondary">
                           {t('faculty')}
                        </span>
                        <div className="relative">
                           <select
                              name="faculty_id"
                              value={createForm.faculty_id}
                              onChange={handleCreateInput}
                              disabled={facultyLoading}
                              required
                              className={`w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 outline-none transition focus:border-primary disabled:bg-field disabled:cursor-not-allowed cursor-pointer ${
                                 !createForm.faculty_id ? 'text-secondary' : 'text-primary'
                              }`}
                           >
                              <option value="" className="text-secondary">
                                 {facultyLoading ? t('loading_faculties') : t('select_faculty')}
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
                     </label>

                     <label className="block">
                        <span className="mb-2 block text-sm font-medium text-secondary">
                           {t('department')}
                        </span>
                        <div className="relative">
                           <select
                              name="department_id"
                              value={createForm.department_id}
                              onChange={handleCreateInput}
                              disabled={!createForm.faculty_id || departmentLoading}
                              required
                              className={`w-full appearance-none rounded-xl border border-light-gray bg-white pl-4 pr-10 py-3 outline-none transition focus:border-primary disabled:bg-field disabled:cursor-not-allowed cursor-pointer ${
                                 !createForm.department_id ? 'text-secondary' : 'text-primary'
                              }`}
                           >
                              <option value="" className="text-secondary">
                                 {!createForm.faculty_id
                                    ? t('select_faculty_first')
                                    : departmentLoading
                                       ? t('loading_departments')
                                       : t('select_department')}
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
                     </label>

                     <label className="block">
                        <span className="mb-2 block text-sm font-medium text-secondary">
                           {t('lab_name')}
                        </span>
                        <input
                           name="lab_name"
                           value={createForm.lab_name}
                           onChange={handleCreateInput}
                           type="text"
                           placeholder="Infra Lab"
                           required
                           className="w-full rounded-xl border border-light-gray px-4 py-3 outline-none transition focus:border-primary"
                        />
                     </label>

                     <label className="block">
                        <span className="mb-2 block text-sm font-medium text-secondary">
                           {t('location')}
                        </span>
                        <input
                           name="location"
                           value={createForm.location}
                           onChange={handleCreateInput}
                           type="text"
                           placeholder="KPPI, UM"
                           required
                           className="w-full rounded-xl border border-light-gray px-4 py-3 outline-none transition focus:border-primary"
                        />
                     </label>

                     <div className="mt-6 border-t border-yellow pt-4">
                        <h4 className="text-sm font-semibold text-secondary">
                           {t('lab_admins_assigned')}
                        </h4>

                        <ul className="mt-2">
                           {editingId && admins.length === 0 && (
                              <li className="text-secondary">{t('no_lab_admins_assigned')}</li>
                           )}
                           {editingId &&
                              admins.map((a: any) => (
                                 <li
                                    key={a.user_id}
                                    className="flex items-start justify-between gap-4 py-2"
                                 >
                                    <div className="min-w-0">
                                       <div className="font-medium text-primary">
                                          {a.user.user.full_name}
                                       </div>
                                       <div className="text-xs text-secondary">
                                          {a.user.user.email}
                                       </div>
                                    </div>
                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
                                       type="button"
                                       onClick={() => handleUnassign(a.user_id)}
                                       title="Remove admin"
                                    >
                                       <Trash2 size={18} />
                                    </button>
                                 </li>
                              ))}

                           {!editingId && createModalSelectedAdmins.length === 0 && (
                              <li className="text-secondary">{t('no_lab_admins_assigned')}</li>
                           )}
                           {!editingId &&
                              createModalSelectedAdmins.map((u) => (
                                 <li
                                    key={u.user_id}
                                    className="flex items-start justify-between gap-4 py-2"
                                 >
                                    <div className="min-w-0">
                                       <div className="font-medium text-primary">{u.full_name}</div>
                                       <div className="text-xs text-secondary">{u.email}</div>
                                    </div>
                                    <button
                                       className="rounded-lg bg-light-gray p-2 text-red transition hover:bg-red-max active:scale-95 cursor-pointer"
                                       type="button"
                                       onClick={() => handleUnassign(u.user_id)}
                                       title="Remove admin"
                                    >
                                       <Trash2 size={18} />
                                    </button>
                                 </li>
                              ))}
                        </ul>

                        <div className="mt-4">
                           <h5 className="text-sm font-medium text-secondary">
                              {t('search_lab_admin')}
                           </h5>
                           <div className="mt-2 flex gap-2">
                              <input
                                 value={searchUsersQuery}
                                 onChange={(e) => {
                                    setSearchUsersQuery(e.target.value);
                                    setSelectedUser(null);
                                 }}
                                 placeholder={t('search_lab_admin_placeholder')}
                                 className="w-full rounded-xl border border-light-gray px-4 py-3 outline-none"
                                 onKeyDown={async (e) => {
                                    if (e.key === 'Enter') {
                                       e.preventDefault();
                                       void runLabAdminSearch(searchUsersQuery);
                                    }
                                 }}
                              />
                              <button
                                 onClick={handleAssign}
                                 disabled={!selectedUser || isAssigning}
                                 className="rounded-xl bg-primary px-4 py-2 text-white hover:bg-selected active:scale-95 cursor-pointer"
                                 type="button"
                              >
                                 {t('assign')}
                              </button>
                           </div>

                           <div className="mt-2 max-h-40 overflow-auto calendar-scrollbar">
                              {searchLoading && (
                                 <div className="text-secondary py-2">{t('searching')}</div>
                              )}
                              {!searchLoading &&
                                 searchUsersQuery.trim() &&
                                 searchResults.length === 0 && (
                                    <div className="text-secondary py-2">{t('user_not_found')}</div>
                                 )}

                              {searchResults.map((u) => (
                                 <div
                                    key={u.user_id}
                                    className={`p-2 cursor-pointer ${selectedUser?.user_id === u.user_id ? 'bg-field' : ''}`}
                                    onClick={() => handleSelectAdminSearchResult(u)}
                                 >
                                    <div className="text-sm font-medium">{u.full_name}</div>
                                    <div className="text-xs text-secondary">{u.email}</div>
                                 </div>
                              ))}
                           </div>
                        </div>
                     </div>

                     {/* Modal Actions */}
                     <div className="flex justify-end gap-2.5 pt-4 border-t border-light-gray">
                        <button
                           type="button"
                           onClick={closeCreateDialog}
                           disabled={isCreating}
                           className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                        >
                           {t('cancel') || 'Cancel'}
                        </button>

                        <button
                           type="submit"
                           disabled={isCreating}
                           className="rounded-xl bg-primary px-4 py-3 text-sm font-medium text-white transition hover:bg-selected active:scale-95 cursor-pointer disabled:opacity-50"
                        >
                           {isCreating
                              ? editingId
                                 ? t('saving')
                                 : t('adding')
                              : editingId
                                 ? t('save_changes')
                                 : t('add_lab')}
                        </button>
                     </div>
                  </form>
               </div>
            </div>
         )}

         <ConfirmModal
            open={!!deletingLab}
            title={t('confirm_delete') || 'Confirm delete'}
            message={
               deletingLab
                  ? `${t('delete_lab_confirmation_message').replace('{{lab_name}}', deletingLab.lab_name)}`
                  : ''
            }
            confirmLabel={t('delete') || 'Delete'}
            cancelLabel={t('cancel')}
            loading={isDeleting}
            onCancel={() => setDeletingLab(null)}
            onConfirm={confirmDelete}
         />
      </div>
   );
}
