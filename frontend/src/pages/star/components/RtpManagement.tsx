import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
   Search,
   ChevronDown,
   Eye,
   FileSpreadsheet,
   Inbox,
   ShieldAlert,
   ShieldCheck,
} from 'lucide-react';
import {
   type StarRtp,
   type GetCycleRtpsResponse,
   getCycleRtps,
} from '../../../services/star';
import { getUser } from '../../../services/auth.storage';
import RtpModal from './RtpModal';
import TablePagination from '../../../components/equipment/tabs/shared/TablePagination';
import { formatDate } from '../../../utils/dateUtils';
import { getApiErrorMessage } from '../../../utils/apiMessage';

interface RtpManagementProps {
   labId: string;
   year?: number;
   isRfacAuditor?: boolean;
   initialSource?: 'ALL' | 'SAFETY_COMPLIANCE' | 'SELF_AUDIT';
   snapshotRtps?: StarRtp[] | null;
   readOnly?: boolean;
}

const PAGE_SIZE = 10;

export default function RtpManagement({
   labId,
   year,
   isRfacAuditor = false,
   initialSource = 'ALL',
   snapshotRtps,
   readOnly = false,
}: RtpManagementProps) {
   const { t, i18n } = useTranslation();

   const currentUser = getUser();
   const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'PTJ_ADMIN';
   const canReviewAndVerify = isRfacAuditor || isSuperAdmin;
   const isRfacMode = isRfacAuditor || (canReviewAndVerify && !readOnly);

   const [data, setData] = useState<GetCycleRtpsResponse | null>(null);
   const [loading, setLoading] = useState(!snapshotRtps);
   const [errorMsg, setErrorMsg] = useState('');

   // Filters
   const [sourceFilter, setSourceFilter] = useState<'ALL' | 'SAFETY_COMPLIANCE' | 'SELF_AUDIT'>(initialSource);
   const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'COMPLETED' | 'VERIFIED'>('ALL');
   const [searchQuery, setSearchQuery] = useState('');

   // Pagination State
   const [page, setPage] = useState(1);

   // Modal state
   const [selectedRtp, setSelectedRtp] = useState<StarRtp | null>(null);
   const [modalOpen, setModalOpen] = useState(false);

   const loadRtps = async () => {
      try {
         setLoading(true);
         setErrorMsg('');
         const res = await getCycleRtps(labId, year, sourceFilter, statusFilter);
         setData(res.data);
      } catch (err: any) {
         console.error('Failed to load cycle RTPs:', err);
         setErrorMsg(getApiErrorMessage(t, err, 'star.rtp.load_failed'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      if (snapshotRtps) {
         setLoading(false);
         return;
      }
      if (labId) {
         void loadRtps();
      }
   }, [labId, year, sourceFilter, statusFilter, snapshotRtps]);

   const handleOpenModal = (rtp: StarRtp) => {
      setSelectedRtp(rtp);
      setModalOpen(true);
   };

   const handleRtpUpdated = (updatedRtp: StarRtp) => {
      setSelectedRtp(updatedRtp);
      setData((prev) => {
         if (!prev) return prev;
         const updatedList = prev.rtps.map((r) =>
            r.rtp_id === updatedRtp.rtp_id ? updatedRtp : r
         );
         const stats = {
            total: updatedList.length,
            open: updatedList.filter((r) => r.status === 'OPEN').length,
            completed: updatedList.filter((r) => r.status === 'COMPLETED').length,
            verified: updatedList.filter((r) => r.status === 'VERIFIED').length,
         };
         return { ...prev, rtps: updatedList, stats, summary: stats };
      });
   };

   const effectiveData = useMemo<GetCycleRtpsResponse | null>(() => {
      if (snapshotRtps) {
         const list = Array.isArray(snapshotRtps) ? snapshotRtps : [];
         let sFiltered = list;
         if (sourceFilter === 'SAFETY_COMPLIANCE') {
            sFiltered = list.filter((r) => r.source === 'SAFETY_COMPLIANCE' || Boolean(r.sc_response_id));
         } else if (sourceFilter === 'SELF_AUDIT') {
            sFiltered = list.filter((r) => r.source === 'SELF_AUDIT' || Boolean(r.audit_response_id));
         }

         if (statusFilter !== 'ALL') {
            sFiltered = sFiltered.filter((r) => r.status === statusFilter);
         }

         const summary = {
            total: list.length,
            open: list.filter((r) => !r.status || r.status === 'OPEN').length,
            completed: list.filter((r) => r.status === 'COMPLETED').length,
            verified: list.filter((r) => r.status === 'VERIFIED').length,
         };

         return {
            cycle: {
               audit_cycle_id: '',
               cycle_year: year || new Date().getFullYear(),
               current_stage: 'VERIFICATION_AUDIT',
               is_sc_pass: true,
            },
            summary,
            rtps: sFiltered,
         };
      }
      return data;
   }, [snapshotRtps, data, sourceFilter, statusFilter, year]);

   const rtps = effectiveData?.rtps || [];
   const filteredRtps = rtps.filter((r) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const code = (r.statement_code || '').toLowerCase();
      const text = (r.statement_text || '').toLowerCase();
      const textEn = (r.statement_text_en || '').toLowerCase();
      const issue = (r.issue_description || '').toLowerCase();
      const pic = (r.responsible_user_name || r.responsible_user?.full_name || '').toLowerCase();
      return (
         code.includes(q) ||
         text.includes(q) ||
         textEn.includes(q) ||
         issue.includes(q) ||
         pic.includes(q)
      );
   });

   const sortedRtps = [...filteredRtps].sort((a, b) => {
      const codeA = a.statement_code || '';
      const codeB = b.statement_code || '';
      if (codeA && codeB) {
         return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
      }
      if (codeA) return -1;
      if (codeB) return 1;
      return 0;
   });

   const stats =
      effectiveData?.summary ||
      (effectiveData as any)?.stats ||
      (data as any)?.stats ||
      data?.summary ||
      { total: 0, open: 0, completed: 0, verified: 0 };

   // Pagination calculations
   const totalPages = Math.ceil(sortedRtps.length / PAGE_SIZE);
   const paginatedRtps = sortedRtps.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   return (
      <div className="space-y-4">
         {/* Executive RTP Status Banner (Matching Safety Compliance & Self-Audit style) */}
         <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Zone 1: Status Title */}
            <div className="flex items-center gap-2.5 min-w-[220px]">
               <div className="h-9 w-9 rounded-xl bg-light-orange text-orange flex items-center justify-center shrink-0 border border-orange/20">
                  <FileSpreadsheet size={18} className="stroke-[2.2]" />
               </div>
               <div>
                  <div className="flex items-center gap-1.5">
                     <span className="text-xs font-bold text-primary">
                        {t('star.rtp.header_status', 'Corrective Action Plan Status')}
                     </span>
                  </div>
               </div>
            </div>

            {/* Zone 2: Compliance Metrics Counter Badges */}
            <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
               {/* Total RTPs */}
               <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                  <span className="text-secondary font-medium">{t('star.common.total', 'Total')}:</span>
                  <span className="font-bold text-primary">{stats.total} {t('star.common.items', 'Items')}</span>
               </div>

               <div className="h-3.5 w-px bg-light-gray/80" />

               {/* Open */}
               <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                  <span className="font-medium text-secondary">{t('star.rtp.status_open', 'Open')}:</span>
                  <span>{stats.open}</span>
               </div>

               {/* Submitted */}
               <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-purple text-purple text-xs font-bold leading-none border border-purple/20 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple shrink-0" />
                  <span className="font-medium text-secondary">{t('common.submitted', 'Submitted')}:</span>
                  <span>{stats.completed}</span>
               </div>

               {/* Verified */}
               <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                  <span className="font-medium text-secondary">{t('star.common.status_verified', 'Verified')}:</span>
                  <span>{stats.verified}</span>
               </div>
            </div>
         </div>

         {/* Filter Options */}
         <div className="bg-white p-3 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
            {/* Search Bar */}
            <div className="relative min-w-[240px] flex-[1.5] flex">
               <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                  <Search size={16} />
               </span>
               <input
                  type="text"
                  placeholder={t('star.rtp.search_placeholder', 'Search by Finding, Ref Code, PIC, Issue...')}
                  value={searchQuery}
                  onChange={(e) => {
                     setSearchQuery(e.target.value);
                     setPage(1);
                  }}
                  className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-3 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
               />
            </div>

            {/* Status Filter */}
            <div className="relative flex-1 min-w-[140px] flex">
               <select
                  value={statusFilter}
                  onChange={(e) => {
                     setStatusFilter(e.target.value as any);
                     setPage(1);
                  }}
                  className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
               >
                  <option value="ALL">{t('common.all_statuses', 'All Statuses')}</option>
                  <option value="OPEN">{t('star.rtp.status_open', 'Open')}</option>
                  <option value="COMPLETED">{t('common.submitted', 'Submitted')}</option>
                  <option value="VERIFIED">{t('star.common.status_verified', 'Verified')}</option>
               </select>
               <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Source Filter */}
            <div className="relative flex-1 min-w-[150px] flex">
               <select
                  value={sourceFilter}
                  onChange={(e) => {
                     setSourceFilter(e.target.value as any);
                     setPage(1);
                  }}
                  className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
               >
                  <option value="ALL">{t('star.rtp.source_all', 'All Sources')}</option>
                  <option value="SAFETY_COMPLIANCE">{t('star.stages.stage_1_name', 'Safety Compliance')}</option>
                  <option value="SELF_AUDIT">{t('star.stages.stage_2_name', 'Self-Audit')}</option>
               </select>
               <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Reset Button */}
            {(searchQuery || statusFilter !== 'ALL' || sourceFilter !== 'ALL') && (
               <button
                  type="button"
                  onClick={() => {
                     setSearchQuery('');
                     setStatusFilter('ALL');
                     setSourceFilter('ALL');
                     setPage(1);
                  }}
                  className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
               >
                  {t('common.reset', 'Reset')}
               </button>
            )}
         </div>

         {/* Content Results */}
         {loading ? (
            <div className="flex h-64 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : errorMsg ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red p-6 border border-light-gray text-center">
               <ShieldAlert size={48} className="mb-4" />
               <p className="font-semibold text-lg">{errorMsg}</p>
               <button
                  onClick={loadRtps}
                  className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer text-sm"
               >
                  {t('common.try_again', 'Try Again')}
               </button>
            </div>
         ) : filteredRtps.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {stats.total === 0
                  ? t('star.rtp.empty_title', 'No corrective action plans found')
                  : t('star.rtp.no_rtps_match_filter', 'No corrective action plans match the filter criteria')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {stats.total === 0
                     ? t(
                        'star.rtp.empty_desc',
                        'This laboratory audit cycle has zero active non-compliance items requiring RTP.'
                     )
                     : t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')}
               </p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden">
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="py-3.5 px-4">{t('star.table.code_source', 'Ref & Source')}</th>
                           <th className="py-3.5 px-4">{t('star.table.finding', 'Audit Item / Finding')}</th>
                           <th className="py-3.5 px-4">{t('star.table.timeline', 'Timeline')}</th>
                           <th className="py-3.5 px-4 text-center">{t('common.status', 'Status')}</th>
                           <th className="py-3.5 px-4 text-center">{t('star.table.action', 'Actions')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                        {paginatedRtps.map((r) => {
                           const isBm = i18n.language === 'ms' || i18n.language === 'bm' || i18n.language?.startsWith('ms');
                           const statementText = isBm
                              ? r.statement_text || r.statement_text_en
                              : r.statement_text_en || r.statement_text;

                           const isVerified = r.status === 'VERIFIED';
                           const isCompleted = r.status === 'COMPLETED';
                           const isDone = isCompleted || isVerified;

                           const isOverdue =
                              !isDone &&
                              !!r.target_date &&
                              (() => {
                                 const target = new Date(r.target_date);
                                 const today = new Date();
                                 today.setHours(0, 0, 0, 0);
                                 target.setHours(0, 0, 0, 0);
                                 return target.getTime() < today.getTime();
                              })();

                           return (
                              <tr key={r.rtp_id} className="hover:bg-slate-50/50 transition">
                                 {/* Ref & Source */}
                                 <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                    <div className="font-bold text-primary font-mono text-xs">
                                       #{r.statement_code || 'SC'}
                                    </div>
                                    <div className="text-[11px] text-secondary mt-0.5">
                                       {r.source === 'SAFETY_COMPLIANCE'
                                          ? t('star.stages.stage_1_name', 'Safety Compliance')
                                          : t('star.stages.stage_2_name', 'Self-Audit')}
                                    </div>
                                 </td>

                                 {/* Audit Item / Finding */}
                                 <td className="py-3.5 px-4 align-middle min-w-[280px]">
                                    <div className="space-y-1">
                                       <div className="font-semibold text-xs text-primary leading-snug">
                                          {statementText}
                                       </div>
                                       {r.issue_description && (
                                          <div className="text-[11px] text-secondary italic line-clamp-2">
                                             "{r.issue_description}"
                                          </div>
                                       )}
                                    </div>
                                 </td>

                                 {/* Timeline */}
                                 <td className="py-3.5 px-4 align-middle whitespace-nowrap text-xs">
                                    {isDone ? (
                                       <span className="inline-flex items-center gap-1.5 font-semibold text-green">
                                          <span>✅</span>
                                          <span>
                                             {t('star.rtp.done', 'Done')}:{' '}
                                             {r.completion_date || r.target_date
                                                ? formatDate(r.completion_date || r.target_date)
                                                : ''}
                                          </span>
                                       </span>
                                    ) : isOverdue ? (
                                       <span className="inline-flex items-center gap-1.5 font-semibold text-red">
                                          <span>❌</span>
                                          <span>
                                             {t('star.rtp.overdue', 'Overdue')}: {formatDate(r.target_date)}
                                          </span>
                                       </span>
                                    ) : r.target_date ? (
                                       <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                                          <span>⏳</span>
                                          <span>
                                             {t('star.rtp.due', 'Due')}: {formatDate(r.target_date)}
                                          </span>
                                       </span>
                                    ) : (
                                       <span className="text-xs text-secondary/40 font-medium">—</span>
                                    )}
                                 </td>

                                 {/* Status Badge */}
                                 <td className="py-3.5 px-4 align-middle text-center whitespace-nowrap">
                                    {isVerified ? (
                                       <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-28 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                          {t('star.common.status_verified', 'Verified')}
                                       </span>
                                    ) : isCompleted ? (
                                       <span className="inline-flex items-center justify-center font-bold text-purple bg-light-purple w-28 py-1.5 leading-none rounded-full text-xs border border-purple/20 whitespace-nowrap">
                                          {t('common.submitted', 'Submitted')}
                                       </span>
                                    ) : (
                                       <span className="inline-flex items-center justify-center font-bold text-orange bg-light-orange w-28 py-1.5 leading-none rounded-full text-xs border border-orange/20 whitespace-nowrap">
                                          {t('star.rtp.status_open', 'Open')}
                                       </span>
                                    )}
                                 </td>

                                 {/* Actions */}
                                 <td className="py-3.5 px-4 align-middle text-center whitespace-nowrap">
                                    <div className="flex justify-center gap-2.5">
                                       {isVerified ? (
                                          <button
                                             type="button"
                                             onClick={() => handleOpenModal(r)}
                                             className="flex items-center justify-center gap-1.5 w-[130px] bg-teal text-white hover:bg-[#008f82] font-bold py-2 rounded-lg text-xs transition active:scale-95 cursor-pointer shadow-sm"
                                          >
                                             <Eye size={14} />
                                             <span>{t('star.common.view_rtp', 'View RTP')}</span>
                                          </button>
                                       ) : isRfacMode ? (
                                          <button
                                             type="button"
                                             disabled={!isCompleted}
                                             onClick={() => {
                                                if (isCompleted) handleOpenModal(r);
                                             }}
                                             title={!isCompleted
                                                ? t('star.rtp.open_cannot_verify_tip', 'Awaiting laboratory submission before verification')
                                                : t('star.rtp.review_verify_tooltip', 'Review and verify this Corrective Action Plan')}
                                             className={`flex items-center justify-center gap-1.5 w-[130px] bg-primary text-white font-bold py-2 rounded-lg text-xs transition shadow-sm ${
                                                isCompleted
                                                   ? 'hover:bg-selected active:scale-95 cursor-pointer'
                                                   : 'opacity-50 cursor-not-allowed select-none'
                                             }`}
                                          >
                                             <ShieldCheck size={14} />
                                             <span>{t('star.rtp.review_verify_btn', 'Review & Verify')}</span>
                                          </button>
                                       ) : (
                                          <button
                                             type="button"
                                             onClick={() => handleOpenModal(r)}
                                             className="flex items-center justify-center gap-1.5 w-[130px] font-bold py-2 rounded-lg text-xs transition cursor-pointer shadow-sm text-white bg-primary hover:bg-selected active:scale-95"
                                          >
                                             <Eye size={14} />
                                             <span>{t('star.common.view_rtp', 'View RTP')}</span>
                                          </button>
                                       )}
                                    </div>
                                 </td>
                              </tr>
                           );
                        })}
                     </tbody>
                  </table>
               </div>

               {/* Pagination footer */}
               {totalPages > 1 && (
                  <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                     <TablePagination
                        page={page}
                        total={filteredRtps.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setPage}
                        onPrev={() => setPage((p) => Math.max(p - 1, 1))}
                        onNext={() => setPage((p) => Math.min(p + 1, Math.ceil(filteredRtps.length / PAGE_SIZE)))}
                        className="w-full"
                     />
                  </div>
               )}
            </div>
         )}

         {/* RtpModal */}
         <RtpModal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            rtp={selectedRtp}
            labId={labId}
            onRtpUpdated={handleRtpUpdated}
            isRfacReviewer={!snapshotRtps && canReviewAndVerify}
            readOnly={readOnly || Boolean(snapshotRtps)}
         />
      </div>
   );
}
