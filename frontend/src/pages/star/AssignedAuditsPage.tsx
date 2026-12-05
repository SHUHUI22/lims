import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Building2,
   ChevronDown,
   ChevronLeft,
   Eye,
   Search,
   ShieldAlert,
} from 'lucide-react';
import { getMyAssignedAudits, type AssignedAuditItem } from '../../services/star';
import TablePagination from '../../components/equipment/tabs/shared/TablePagination';
import { formatDate as formatLocalizedDate } from '../../utils/dateUtils';

export const AssignedAuditsPage: React.FC = () => {
   const { t } = useTranslation();
   const navigate = useNavigate();

   const [audits, setAudits] = useState<AssignedAuditItem[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');

   // Filter States (Matching RFAC Monitoring Dashboard)
   const [searchQuery, setSearchQuery] = useState('');
   const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'VERIFIED' | 'RE_AUDIT'>('ALL');

   // Pagination State
   const [page, setPage] = useState(1);
   const pageSize = 10;

   useEffect(() => {
      let isMounted = true;
      getMyAssignedAudits()
         .then((res) => {
            if (!isMounted) return;
            setError('');
            setAudits(res.data || []);
         })
         .catch((err: unknown) => {
            if (!isMounted) return;
            console.error('Failed to load assigned audits:', err);
            const message =
               err && typeof err === 'object' && 'response' in err
                  ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
                  : undefined;
            setError(message || 'Failed to load assigned audit verifications.');
         })
         .finally(() => {
            if (isMounted) setLoading(false);
         });

      return () => {
         isMounted = false;
      };
   }, []);

   const formatDate = (dateStr?: string | null) => {
      if (!dateStr) return '—';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return formatLocalizedDate(d);
   };

   // Helper to extract clean verification lifecycle status
   const getItemStatus = (item: AssignedAuditItem): 'VERIFIED' | 'RE_AUDIT' | 'PENDING' => {
      if (item.verification_status) return item.verification_status;
      const isReAuditLocked = Boolean(
         (item.current_attempt || 1) > 1 &&
         !item.is_verification_ready &&
         item.current_stage !== 'VERIFICATION_AUDIT' &&
         item.current_stage !== 'COMMITTEE_DECISION' &&
         item.status !== 'SUBMITTED'
      );
      if (item.status === 'SUBMITTED') return 'VERIFIED';
      if (isReAuditLocked) return 'RE_AUDIT';
      return 'PENDING';
   };

   const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== 'ALL');

   const resetFilters = () => {
      setSearchQuery('');
      setStatusFilter('ALL');
      setPage(1);
   };

   // Compute filtered audits based on search query & status filter
   const filteredAudits = useMemo(() => {
      return audits.filter((item) => {
         const itemStatus = getItemStatus(item);

         // Status Filter
         if (statusFilter !== 'ALL' && itemStatus !== statusFilter) {
            return false;
         }

         // Search Query Filter
         if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            const matchName = item.lab.lab_name.toLowerCase().includes(q);
            const matchFaculty = (item.lab.faculty_name || '').toLowerCase().includes(q);
            const matchDept = (item.lab.department_name || '').toLowerCase().includes(q);
            const matchLocation = (item.lab.location || '').toLowerCase().includes(q);
            if (!matchName && !matchFaculty && !matchDept && !matchLocation) {
               return false;
            }
         }

         return true;
      });
   }, [audits, searchQuery, statusFilter]);

   // Paginated items
   const paginatedAudits = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredAudits.slice(start, start + pageSize);
   }, [filteredAudits, page, pageSize]);

   return (
      <div className="space-y-6">
         {/* Page Header */}
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate('/star')}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('star.common.back_to_star_hub', 'Back to STAR Hub')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">
                     {t('star.auditor.assigned_audits_page_title', 'Assigned Audit Verifications')}
                  </h1>
                  <p className="mt-1.5 text-secondary">
                     {t(
                        'star.auditor.assigned_audits_page_desc',
                        'You have been assigned to verify self-audit of the following laboratories and please submit your verification findings.'
                     )}
                  </p>
               </div>
            </div>
         </div>

         {/* Filter Section (Matching RFAC Monitoring Dashboard) */}
         <div className="bg-white rounded-2xl border border-light-gray p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[280px]">
               <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                     setSearchQuery(e.target.value);
                     setPage(1);
                  }}
                  placeholder={t(
                     'star.auditor.search_assigned_audits_placeholder',
                     'Search by laboratory name, faculty, department, location...'
                  )}
                  className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
               />
               <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
               />
            </div>

            {/* Status Dropdown Filter */}
            <div className="relative">
               <select
                  value={statusFilter}
                  onChange={(e) => {
                     setStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'VERIFIED' | 'RE_AUDIT');
                     setPage(1);
                  }}
                  aria-label={t('common.filter_by_status')}
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">{t('common.all_statuses', 'All Statuses')}</option>
                  <option value="PENDING">{t('common.status_pending', 'Pending')}</option>
                  <option value="VERIFIED">{t('star.common.status_verified', 'Verified')}</option>
                  <option value="RE_AUDIT">{t('star.reaudit.in_progress_title', 'Re-Audit in progress')}</option>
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
                  className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-sm shadow-xs hover:shadow-md transition cursor-pointer shrink-0"
                  title={t('common.reset_all_filters')}
               >
                  <span>{t('common.reset', 'Reset')}</span>
               </button>
            )}
         </div>

         {/* Content Area (Matching RFAC Monitoring Dashboard) */}
         {loading ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center p-12 text-center min-h-[360px]">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
               <p className="mt-4 text-sm text-secondary font-medium">
                  {t('star.auditor.loading_assigned_labs', 'Loading assigned laboratories...')}
               </p>
            </div>
         ) : error ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center p-12 text-center min-h-[360px] text-red">
               <ShieldAlert size={48} className="mb-4 text-red" />
               <p className="font-semibold text-lg">{error}</p>
               <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer text-sm"
               >
                  {t('common.try_again', 'Try Again')}
               </button>
            </div>
         ) : audits.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Building2 size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('star.auditor.no_assigned_audits_title', 'No Assigned Audit Verifications')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {t(
                     'star.auditor.no_assigned_audits_desc',
                     'You currently have no pending verification audits assigned to you for this cycle year.'
                  )}
               </p>
            </div>
         ) : filteredAudits.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Building2 size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {t('lab.no_labs_match_filter', 'No laboratories match the filter criteria.')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')}
               </p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="pl-6 pr-4 py-4 w-16 text-left">#</th>
                           <th className="px-4 py-4">{t('common.laboratory', 'Laboratory')}</th>
                           <th className="px-4 py-4 text-center">{t('star.table.assigned_on', 'Assigned On')}</th>
                           <th className="px-4 py-4 text-center">{t('common.status', 'Status')}</th>
                           <th className="px-4 py-4 text-center">{t('common.actions', 'Actions')}</th>
                        </tr>
                     </thead>

                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                        {paginatedAudits.map((item, index) => {
                           const rowNum = (page - 1) * pageSize + index + 1;
                           const itemStatus = getItemStatus(item);
                           const assignedDate = formatDate(item.assigned_auditor_at);

                           return (
                              <tr
                                 key={item.audit_id}
                                 className="hover:bg-slate-50/50 transition"
                              >
                                 {/* Row Index */}
                                 <td className="pl-6 pr-4 py-4 text-left font-bold text-primary align-middle">
                                    {rowNum}
                                 </td>

                                 {/* Lab & PTJ */}
                                 <td className="px-4 py-4 align-middle">
                                    <div className="font-bold text-primary text-xs leading-snug">
                                       {item.lab.lab_name}
                                    </div>
                                    <div className="text-[11px] text-secondary mt-0.5 flex flex-wrap items-center gap-1.5">
                                       <span>{item.lab.faculty_name}</span>
                                       {item.lab.department_name && (
                                          <>
                                             <span>•</span>
                                             <span>{item.lab.department_name}</span>
                                          </>
                                       )}
                                       {item.lab.location && (
                                          <>
                                             <span>•</span>
                                             <span>{item.lab.location}</span>
                                          </>
                                       )}
                                    </div>
                                 </td>

                                 {/* Assigned On */}
                                 <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                    {assignedDate}
                                 </td>

                                 {/* Status (Matching Booking table pill style) */}
                                 <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                    {itemStatus === 'VERIFIED' ? (
                                       <span className="inline-flex items-center justify-center font-bold text-teal bg-light-teal min-w-28 px-3 py-1.5 leading-none rounded-full border border-teal/20 text-xs whitespace-nowrap">
                                          {t('star.common.status_verified', 'Verified')}
                                       </span>
                                    ) : itemStatus === 'RE_AUDIT' ? (
                                       <span className="inline-flex items-center justify-center font-bold text-orange bg-light-orange min-w-28 px-3 py-1.5 leading-none rounded-full border border-orange/20 text-xs whitespace-nowrap">
                                          {t('star.reaudit.in_progress_title', 'Re-Audit in Progress')}
                                       </span>
                                    ) : (
                                       <span className="inline-flex items-center justify-center font-bold text-yellow bg-light-yellow min-w-28 px-3 py-1.5 leading-none rounded-full border border-yellow/20 text-xs whitespace-nowrap">
                                          {t('common.status_pending', 'Pending')}
                                       </span>
                                    )}
                                 </td>

                                 {/* Actions */}
                                 <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                    <div className="flex items-center justify-center">
                                       <button
                                          type="button"
                                          onClick={() =>
                                             navigate(
                                                `/star/audit-verification/${item.lab.lab_id}?year=${item.cycle_year}`
                                             )
                                          }
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                          title={
                                             itemStatus === 'VERIFIED'
                                                ? t('star.common.view_verification_findings', 'View Verification Findings')
                                                : itemStatus === 'RE_AUDIT'
                                                   ? t('common.view_details', 'View Details')
                                                   : t('star.auditor.start_verification', 'Start Verification')
                                          }
                                       >
                                          <Eye size={18} />
                                       </button>
                                    </div>
                                 </td>
                              </tr>
                           );
                        })}
                     </tbody>
                  </table>
               </div>

               {/* Pagination footer */}
               {filteredAudits.length > pageSize && (
                  <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                     <TablePagination
                        page={page}
                        pageSize={pageSize}
                        total={filteredAudits.length}
                        onPageChange={setPage}
                        className="w-full"
                     />
                  </div>
               )}
            </div>
         )}
      </div>
   );
};

export default AssignedAuditsPage;
