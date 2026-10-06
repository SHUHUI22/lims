import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   ChevronLeft,
   ChevronDown,
   FileCheck,
   Inbox,
   Loader2,
   RotateCcw,
   Search,
   ShieldAlert,
} from 'lucide-react';
import { getMyAssignedAudits, type AssignedAuditItem } from '../../services/star';

export const AssignedAuditsPage: React.FC = () => {
   const { t } = useTranslation();
   const navigate = useNavigate();

   const [audits, setAudits] = useState<AssignedAuditItem[]>([]);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');

   // Filter States (Matching RTP table filters)
   const [searchQuery, setSearchQuery] = useState('');
   const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'VERIFIED' | 'FAILED'>('ALL');

   useEffect(() => {
      const loadAssignedAudits = async () => {
         try {
            setLoading(true);
            setError('');
            const res = await getMyAssignedAudits();
            setAudits(res.data || []);
         } catch (err: any) {
            console.error('Failed to load assigned audits:', err);
            setError(err.response?.data?.message || 'Failed to load assigned audit verifications.');
         } finally {
            setLoading(false);
         }
      };

      void loadAssignedAudits();
   }, []);

   const formatDate = (dateStr?: string | null) => {
      if (!dateStr) return '—';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('en-GB', {
         day: 'numeric',
         month: 'short',
         year: 'numeric',
      });
   };

   // Compute filtered audits based on search query & status filter
   const filteredAudits = useMemo(() => {
      return audits.filter((item) => {
         const isReAuditLocked = Boolean(
            (item.current_attempt || 1) > 1 &&
            !item.is_verification_ready &&
            item.current_stage !== 'VERIFICATION_AUDIT' &&
            item.current_stage !== 'COMMITTEE_ENDORSEMENT' &&
            item.status !== 'SUBMITTED'
         );
         const isFailed = item.outcome === 'FAILED' || item.status === 'FAILED' || isReAuditLocked;
         const isCompleted =
            item.status === 'SUBMITTED' ||
            item.outcome === 'VERIFIED' ||
            item.current_stage === 'COMMITTEE_ENDORSEMENT' ||
            isFailed;
         const isVerified = isCompleted && !isFailed;
         const isPending = !isCompleted;

         // Status Filter
         if (statusFilter === 'PENDING' && !isPending) return false;
         if (statusFilter === 'VERIFIED' && !isVerified) return false;
         if (statusFilter === 'FAILED' && !isFailed) return false;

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

   return (
      <div className="space-y-6">
         {/* Page Header (Matching Survey Questions style) */}
         <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate('/star')}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('star_back_to_hub_btn', 'Back to STAR Hub')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">
                     {t('star_assigned_audits_page_title', 'Assigned Audit Verifications')}
                  </h1>
                  <p className="mt-1.5 text-secondary">
                     {t(
                        'star_assigned_audits_page_desc',
                        'You have been assigned to verify self-audit of the following laboratories and please submit your verification findings.'
                     )}
                  </p>
               </div>
            </div>
         </div>

         {/* Content Area */}
         {loading ? (
            <div className="flex flex-col items-center justify-center py-20 rounded-2xl border border-light-gray bg-white shadow-xs">
               <Loader2 size={32} className="animate-spin text-primary mb-3" />
               <p className="text-xs font-semibold text-secondary">
                  {t('loading', 'Loading assigned laboratories...')}
               </p>
            </div>
         ) : error ? (
            <div className="rounded-2xl border border-red/30 bg-light-red p-6 text-center space-y-3">
               <ShieldAlert size={32} className="mx-auto text-red" />
               <p className="text-xs font-bold text-red">{error}</p>
               <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 text-xs font-bold text-white bg-red hover:bg-red-max rounded-xl transition shadow-xs cursor-pointer"
               >
                  {t('retry', 'Retry')}
               </button>
            </div>
         ) : audits.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-2xl border border-light-gray bg-white shadow-xs space-y-3">
               <div className="h-14 w-14 rounded-2xl bg-field flex items-center justify-center text-secondary border border-light-gray/80 shadow-2xs">
                  <FileCheck size={28} />
               </div>
               <h3 className="text-sm font-bold text-primary">
                  {t('star_no_assigned_audits_title', 'No Assigned Audit Verifications')}
               </h3>
               <p className="text-xs text-secondary max-w-md leading-relaxed">
                  {t(
                     'star_no_assigned_audits_desc',
                     'You currently have no pending verification audits assigned to you for this cycle year.'
                  )}
               </p>
            </div>
         ) : (
            <div className="space-y-4">
               {/* Filter Toolbar (Matching RTP table styling) */}
               <div className="bg-white p-3 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
                  {/* Search Bar */}
                  <div className="relative min-w-[240px] flex-[1.5] flex">
                     <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                        <Search size={16} />
                     </span>
                     <input
                        type="text"
                        placeholder={t(
                           'star_search_assigned_audits_placeholder',
                           'Search by laboratory, faculty, department, location...'
                        )}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-3 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
                     />
                  </div>

                  {/* Status Filter Dropdown */}
                  <div className="relative flex-1 min-w-[140px] flex">
                     <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as any)}
                        className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                     >
                        <option value="ALL">{t('star_status_all', 'All Statuses')}</option>
                        <option value="PENDING">{t('star_status_pending', 'Pending')}</option>
                        <option value="VERIFIED">{t('star_audit_verified', 'Verified')}</option>
                        <option value="FAILED">{t('star_audit_failed', 'Audit Failed')}</option>
                     </select>
                     <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                        <ChevronDown size={14} />
                     </span>
                  </div>

                  {/* Reset Button */}
                  {(searchQuery || statusFilter !== 'ALL') && (
                     <button
                        type="button"
                        onClick={() => {
                           setSearchQuery('');
                           setStatusFilter('ALL');
                        }}
                        className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                     >
                        {t('reset', 'Reset')}
                     </button>
                  )}
               </div>

               {/* Laboratories Table or Empty Filter Results */}
               {filteredAudits.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-sm border border-light-gray">
                     <Inbox size={48} className="mb-4 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_no_labs_match_filter', 'No laboratories match the filter criteria.')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                        {t('try_clearing_filters', 'Try clearing filters or changing your search term.')}
                     </p>
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           {/* Table Header */}
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-sm font-bold text-secondary">
                                 <th className="px-6 py-4">{t('star_th_laboratory', 'Laboratory')}</th>
                                 <th className="px-6 py-4 text-center w-[170px]">
                                    {t('star_th_assigned_on', 'Assigned On')}
                                 </th>
                                 <th className="px-6 py-4 text-center w-[170px]">
                                    {t('star_th_status', 'Status')}
                                 </th>
                                 <th className="px-6 py-4 text-center w-[220px]">
                                    {t('star_th_action', 'Action')}
                                 </th>
                              </tr>
                           </thead>

                           {/* Table Body */}
                           <tbody className="divide-y divide-light-gray text-primary">
                              {filteredAudits.map((item) => {
                                 const isReAuditLocked = Boolean(
                                    (item.current_attempt || 1) > 1 &&
                                    !item.is_verification_ready &&
                                    item.current_stage !== 'VERIFICATION_AUDIT' &&
                                    item.current_stage !== 'COMMITTEE_ENDORSEMENT' &&
                                    item.status !== 'SUBMITTED'
                                 );
                                 const isFailed = item.outcome === 'FAILED' || item.status === 'FAILED' || isReAuditLocked;
                                 const isCompleted =
                                    item.status === 'SUBMITTED' ||
                                    item.outcome === 'VERIFIED' ||
                                    item.current_stage === 'COMMITTEE_ENDORSEMENT' ||
                                    isFailed;
                                 const assignedDate = formatDate(item.assigned_auditor_at);

                                 return (
                                    <tr key={item.audit_id} className="hover:bg-slate-50/50 transition">
                                       {/* 1. Laboratory & Hierarchy */}
                                       <td className="px-6 py-4 align-middle">
                                          <div className="space-y-1">
                                             <div className="font-bold text-sm text-primary leading-snug">
                                                {item.lab.lab_name}
                                             </div>
                                             <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-primary/80">
                                                <span>
                                                   {item.lab.faculty_name || t('unspecified_faculty', 'Faculty of Engineering')}
                                                </span>
                                                {item.lab.department_name && (
                                                   <>
                                                      <span className="text-light-gray font-normal">•</span>
                                                      <span>{item.lab.department_name}</span>
                                                   </>
                                                )}
                                                {item.lab.location && (
                                                   <>
                                                      <span className="text-light-gray font-normal">•</span>
                                                      <span>{item.lab.location}</span>
                                                   </>
                                                )}
                                             </div>
                                          </div>
                                       </td>

                                       {/* 2. Assigned On */}
                                       <td className="px-6 py-4 align-middle text-center whitespace-nowrap text-sm font-medium text-primary">
                                          {assignedDate}
                                       </td>

                                       {/* 3. Status Badge (Icon-free pill matching RTP table) */}
                                       <td className="px-6 py-4 align-middle text-center whitespace-nowrap">
                                          {isCompleted ? (
                                             isFailed ? (
                                                <div className="flex flex-col items-center justify-center gap-1">
                                                   <span className="inline-flex items-center justify-center font-bold text-red bg-light-red min-w-28 px-3 py-1 rounded-full text-xs border border-red/20 whitespace-nowrap">
                                                       {t('star_audit_failed', 'Audit Failed')}
                                                    </span>
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-secondary">
                                                       <RotateCcw size={11} className="text-secondary" />
                                                       <span>{t('star_re_audit_requested', 'Re-Audit Requested')}</span>
                                                    </span>
                                                 </div>
                                             ) : (
                                                <span className="inline-flex items-center justify-center font-bold text-teal bg-light-teal w-28 py-1 rounded-full text-xs border border-teal/30 whitespace-nowrap">
                                                   {t('star_audit_verified', 'Verified')}
                                                </span>
                                             )
                                          ) : (
                                             <span className="inline-flex items-center justify-center font-bold text-yellow bg-light-yellow w-28 py-1 rounded-full text-xs border border-yellow/40 whitespace-nowrap">
                                                {t('star_status_pending', 'Pending')}
                                             </span>
                                          )}
                                       </td>

                                       {/* 4. Action Button (No Icon) */}
                                       <td className="px-6 py-4 align-middle text-center whitespace-nowrap">
                                          <button
                                             type="button"
                                             onClick={() =>
                                                navigate(`/star/audit-verification/${item.lab.lab_id}`)
                                             }
                                             className="inline-flex items-center justify-center h-8.5 px-4 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer whitespace-nowrap"
                                          >
                                             {isCompleted
                                                ? t('star_view_verification_findings', 'View Verification Findings')
                                                : t('star_start_verification', 'Start Verification')}
                                          </button>
                                       </td>
                                    </tr>
                                 );
                              })}
                           </tbody>
                        </table>
                     </div>
                  </div>
               )}
            </div>
         )}
      </div>
   );
};

export default AssignedAuditsPage;
