import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Award,
   Building2,
   ChevronDown,
   Eye,
   FileSpreadsheet,
   Megaphone,
   Search,
   ShieldAlert,
   Star,
   UserPlus,
} from 'lucide-react';
import {
   getStarMonitoringOverview,
   type StarMonitoringOverviewResponse,
   type AuditStage,
} from '../../services/star';
import TablePagination from '../../components/equipment/tabs/shared/TablePagination';
import { apiErrorMessage } from '../../utils/apiMessage';

export default function StarMonitoringDashboard() {
   const { t } = useTranslation();
   const navigate = useNavigate();

   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [data, setData] = useState<StarMonitoringOverviewResponse | null>(null);

   // Filter states
   const [searchQuery, setSearchQuery] = useState('');
   const [selectedFaculty, setSelectedFaculty] = useState('ALL');
   const [selectedStage, setSelectedStage] = useState<'ALL' | 'NOT_STARTED' | 'COMPLETED' | 'EXPIRED' | AuditStage>('ALL');
   const [selectedStarFilter, setSelectedStarFilter] = useState<'ALL' | '6' | '5' | '4' | '3' | '2' | '1' | 'IN_PROGRESS'>('ALL');
   const [selectedActionFilter, setSelectedActionFilter] = useState<'ALL' | 'VERIFY_RTP' | 'ASSIGN_AUDITOR' | 'COMMITTEE_DECISION'>('ALL');
   const [hoveredRating, setHoveredRating] = useState<{ rating: string; count: number; percentage: number; x: number; y: number } | null>(null);

   // Pagination state
   const [page, setPage] = useState(1);
   const pageSize = 10;

   // Fetch monitoring overview data
   const fetchOverview = async () => {
      try {
         setLoading(true);
         setError('');
         const res = await getStarMonitoringOverview();
         setData((res as any)?.data || res);
      } catch (err: any) {
         console.error('Failed to load STAR monitoring overview:', err);
         setError(apiErrorMessage(err, 'star.monitoring.load_overview_failed'));
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      void fetchOverview();
   }, []);

   // Filtered lab list
   const filteredLabs = useMemo(() => {
      if (!data?.labs) return [];

      return data.labs.filter((lab) => {
         // Search text filter
         if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase().trim();
            const matchName = lab.lab_name.toLowerCase().includes(query);
            const matchFaculty = (lab.faculty_name || '').toLowerCase().includes(query);
            const matchDept = (lab.department_name || '').toLowerCase().includes(query);
            const matchLoc = (lab.location || '').toLowerCase().includes(query);
            if (!matchName && !matchFaculty && !matchDept && !matchLoc) {
               return false;
            }
         }

         // Faculty filter
         if (selectedFaculty !== 'ALL') {
            if (lab.faculty_id !== selectedFaculty) {
               return false;
            }
         }

         // Stage filter
         if (selectedStage !== 'ALL') {
            const isCompleted = Boolean(lab.completed_at && lab.committee_decision);
            const isExpired = Boolean(lab.expired_past_achievement && !isCompleted && !lab.audit_cycle_id);
            const isNotStarted = !lab.audit_cycle_id && !isExpired;
            if (
               selectedStage === 'EXPIRED'
                  ? !isExpired
                  : selectedStage === 'COMPLETED'
                     ? !isCompleted
                     : selectedStage === 'NOT_STARTED'
                        ? !isNotStarted
                        : isNotStarted || isExpired || lab.current_stage !== selectedStage
            ) {
               return false;
            }
         }

         // Star rating filter
         if (selectedStarFilter !== 'ALL') {
            if (selectedStarFilter === 'IN_PROGRESS') {
               if (lab.completed_at && lab.committee_decision) return false;
               if (lab.latest_past_achievement) return false;
            } else {
               const targetRating = parseInt(selectedStarFilter, 10);
               const currentAwardedRating = lab.completed_at && lab.committee_decision
                  ? Number(lab.committee_decision.awarded_star)
                  : lab.latest_past_achievement?.star_rating;
               if (currentAwardedRating === undefined || currentAwardedRating === null) return false;
               if (Math.floor(currentAwardedRating) !== targetRating) return false;
            }
         }

         // Action Required filter
         if (selectedActionFilter === 'VERIFY_RTP') {
            if (!lab.rtp_stats?.needs_verification && !(lab as any).has_rtp_requiring_verification) return false;
         } else if (selectedActionFilter === 'ASSIGN_AUDITOR') {
            const isSubmitted = Boolean(lab.self_audit_stats?.is_submitted || lab.self_audit_stats?.status === 'SUBMITTED');
            const allRtpsVerified = !lab.rtp_stats || lab.rtp_stats.total === lab.rtp_stats.verified;
            const noAuditorAssigned =
               !lab.verification_stats?.assigned_auditor_id &&
               !lab.self_audit_stats?.assigned_auditor_id;
            const isEligibleStage = lab.current_stage === 'SELF_AUDIT' || lab.current_stage === 'VERIFICATION_AUDIT';
            const notCompleted = !(lab.completed_at && lab.committee_decision);
            if (!isSubmitted || !allRtpsVerified || !noAuditorAssigned || !isEligibleStage || !notCompleted) {
               return false;
            }
         } else if (selectedActionFilter === 'COMMITTEE_DECISION') {
            if (lab.current_stage !== 'COMMITTEE_DECISION' || (lab.completed_at && lab.committee_decision)) return false;
         }

         return true;
      });
   }, [data?.labs, searchQuery, selectedFaculty, selectedStage, selectedStarFilter, selectedActionFilter]);

   // Paginated lab list
   const paginatedLabs = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredLabs.slice(start, start + pageSize);
   }, [filteredLabs, page, pageSize]);

   // Reset page when filters change
   useEffect(() => {
      setPage(1);
   }, [searchQuery, selectedFaculty, selectedStage, selectedStarFilter, selectedActionFilter]);

   const resetFilters = () => {
      setSearchQuery('');
      setSelectedFaculty('ALL');
      setSelectedStage('ALL');
      setSelectedStarFilter('ALL');
      setSelectedActionFilter('ALL');
      setPage(1);
   };

   const hasActiveFilters =
      Boolean(searchQuery.trim()) ||
      selectedFaculty !== 'ALL' ||
      selectedStage !== 'ALL' ||
      selectedStarFilter !== 'ALL' ||
      selectedActionFilter !== 'ALL';

   // Unique faculties for filter dropdown
   const faculties = useMemo(() => {
      if (!data?.labs) return [];
      const map = new Map<string, string>();
      data.labs.forEach((l) => {
         if (l.faculty_id && l.faculty_name) {
            map.set(l.faculty_id, l.faculty_name);
         }
      });
      return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
   }, [data?.labs]);

   // Summary counts from API
   const summary = data?.summary || {
      total_labs: 0,
      stage_breakdown: {
         stage_1_safety_compliance: 0,
         stage_2_self_audit: 0,
         stage_3_verification_audit: 0,
         stage_4_committee_endorsement: 0,
      },
      verification_queue_count: 0,
      star_distribution: {
         six_star: 0,
         five_star: 0,
         four_star: 0,
         three_star: 0,
         two_star: 0,
         one_star: 0,
         in_progress: 0,
      },
   };

   const verifyRtpCount = useMemo(() => {
      if (summary?.verification_queue_count !== undefined) return summary.verification_queue_count;
      if (!data?.labs) return 0;
      return data.labs.filter((l) => Boolean(l.rtp_stats?.needs_verification)).length;
   }, [summary?.verification_queue_count, data?.labs]);

   const readyToAssignCount = useMemo(() => {
      if ((summary as any)?.stage_details?.stage_2?.ready_to_assign !== undefined) {
         return (summary as any).stage_details.stage_2.ready_to_assign;
      }
      if (!data?.labs) return 0;
      return data.labs.filter((l) => {
         const isEligibleStage = l.current_stage === 'SELF_AUDIT' || l.current_stage === 'VERIFICATION_AUDIT';
         const notCompleted = !(l.completed_at && l.committee_decision);
         if (!isEligibleStage || !notCompleted) return false;
         const isSubmitted = Boolean(l.self_audit_stats?.is_submitted || l.self_audit_stats?.status === 'SUBMITTED');
         const allRtpsVerified = !l.rtp_stats || l.rtp_stats.total === l.rtp_stats.verified;
         const noAuditorAssigned =
            !l.verification_stats?.assigned_auditor_id &&
            !l.self_audit_stats?.assigned_auditor_id;
         return isSubmitted && allRtpsVerified && noAuditorAssigned;
      }).length;
   }, [(summary as any)?.stage_details?.stage_2?.ready_to_assign, data?.labs]);

   const committeeDecisionCount = useMemo(() => {
      if ((summary as any)?.stage_details?.stage_4?.pending !== undefined) {
         return (summary as any).stage_details.stage_4.pending;
      }
      if (!data?.labs) return 0;
      return data.labs.filter((l) => l.current_stage === 'COMMITTEE_DECISION').length;
   }, [(summary as any)?.stage_details?.stage_4?.pending, data?.labs]);

   const totalActionRequired = verifyRtpCount + readyToAssignCount + committeeDecisionCount;

   const starDist = summary.star_distribution || {
      six_star: 0,
      five_star: 0,
      four_star: 0,
      three_star: 0,
      two_star: 0,
      one_star: 0,
      in_progress: 0,
   };

   const totalRatedLabs =
      (starDist.six_star || 0) +
      (starDist.five_star || 0) +
      (starDist.four_star || 0) +
      (starDist.three_star || 0) +
      (starDist.two_star || 0) +
      (starDist.one_star || 0);

   const getStageBadge = (
      stage: AuditStage,
      isNotStarted?: boolean,
      isCompleted?: boolean,
      isExpired?: boolean
   ) => {
      if (isExpired) {
         return (
            <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-red/20 bg-light-red text-red whitespace-nowrap">
               {t('common.status_expired', 'Expired')}
            </span>
         );
      }

      if (isNotStarted) {
         return (
            <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-slate-200 bg-slate-100 text-secondary whitespace-nowrap">
               {t('common.not_started', 'Not Started')}
            </span>
         );
      }

      if (isCompleted) {
         return (
            <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-primary/20 bg-blue/80 text-primary whitespace-nowrap">
               {t('common.status_completed', 'Completed')}
            </span>
         );
      }

      switch (stage) {
         case 'SAFETY_COMPLIANCE':
            return (
               <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-orange/20 bg-light-orange text-orange whitespace-nowrap">
                  {t('star.stages.stage_1_safety_compliance', 'Stage 1: Safety Compliance')}
               </span>
            );
         case 'SELF_AUDIT':
            return (
               <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-purple/20 bg-light-purple text-purple whitespace-nowrap">
                  {t('star.stages.stage_2_self_audit', 'Stage 2: 10-Element Audit')}
               </span>
            );
         case 'VERIFICATION_AUDIT':
            return (
               <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-teal/20 bg-light-teal text-teal whitespace-nowrap">
                  {t('star.stages.stage_3_audit_verification', 'Stage 3: Audit Verification')}
               </span>
            );
         case 'COMMITTEE_DECISION':
            return (
               <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-green/20 bg-light-green text-green whitespace-nowrap">
                  {t('star.stages.stage_4_committee_decision', 'Stage 4: Committee Decision')}
               </span>
            );
         default:
            return null;
      }
   };

   return (
      <div className="flex flex-col gap-4 w-full">
         {/* Top Corporate Banner Header with Integrated 4-Stage Pipeline */}
         <div className="bg-gradient-to-r from-primary to-selected py-4.5 px-6 md:px-7 rounded-2xl shadow-sm border border-primary text-white flex flex-col relative overflow-hidden">
            <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-1/3 transform -translate-y-6 w-64 h-64 bg-selected/20 rounded-full blur-2xl pointer-events-none" />

            {/* Header Title & Subtitle */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 relative z-10">
               <div className="space-y-0.5 flex-1 min-w-0">
                  <h1 className="text-2xl md:text-3xl font-extrabold text-yellow tracking-tight leading-tight">
                     {t('star.common.module_title', 'UM Lab STAR')}
                  </h1>
                  <p className="text-white/85 font-medium text-xs leading-normal max-w-2xl">
                     {t(
                        'star.common.module_subtitle',
                        'Driving safety compliance, operational governance, and performance starring across laboratories'
                     )}
                  </p>
               </div>

               {/* Total Laboratories Frosted Glassmorphic Badge */}
               <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-white shrink-0 self-start md:self-center shadow-xs">
                  <Building2 size={15} className="text-yellow shrink-0" />
                  <span className="text-xs font-medium text-white/85">
                     {t('star.monitoring.total_laboratories', 'Total Laboratories:')}
                  </span>
                  <span className="text-xs font-extrabold text-white">
                     {loading ? '...' : `${summary.total_labs}`}
                  </span>
               </div>
            </div>

            {/* Divider Line with Balanced Equal Spacing */}
            <div className="h-px w-full bg-white/15 relative z-10 my-3" />

            {/* Dual Panels Inside Banner (Left: RFaC Action Center + Right: Star Rating Distribution) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch relative z-10">
               {/* Left Card: Action Center */}
               <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md shadow-xs overflow-hidden flex flex-col transition duration-200">
                  {/* Banner Header */}
                  <div className="px-4 py-2.5 border-b border-white/15 bg-white/5 flex items-center justify-between shrink-0">
                     <div className="flex items-center gap-2">
                        <div className="h-5.5 w-5.5 rounded-md bg-light-red text-red flex items-center justify-center shrink-0 shadow-2xs">
                           <Megaphone size={12} />
                        </div>
                        <h2 className="text-xs font-extrabold text-white leading-tight">
                           {t(
                              totalActionRequired === 1
                                 ? 'star.monitoring.rfac_action_required_single'
                                 : 'star.monitoring.rfac_action_required_plural',
                              totalActionRequired === 1
                                 ? '{{count}} lab requires RFaC action'
                                 : '{{count}} labs require RFaC action',
                              { count: totalActionRequired }
                           )}
                        </h2>
                     </div>
                  </div>

                  {/* 3 Action Horizontal Quick-Tiles */}
                  <div className="p-3 flex-1 flex flex-col justify-between">
                     <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 items-stretch">
                        {/* Action 1: Verify RTP */}
                        <div
                           onClick={() => {
                              setSelectedActionFilter((prev) =>
                                 prev === 'VERIFY_RTP' ? 'ALL' : 'VERIFY_RTP'
                              );
                              setSelectedStage('ALL');
                           }}
                           className={`group p-2.5 rounded-lg border transition cursor-pointer flex flex-col justify-between gap-1.5 ${selectedActionFilter === 'VERIFY_RTP'
                              ? 'border-orange-400 ring-2 ring-orange-400/40 bg-orange-400/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-orange-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <div className="flex items-center justify-between gap-1">
                              <div className="h-6 w-6 rounded-md bg-light-orange text-orange flex items-center justify-center shrink-0 shadow-2xs">
                                 <FileSpreadsheet size={14} />
                              </div>
                              <span
                                 className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${selectedActionFilter === 'VERIFY_RTP'
                                    ? 'bg-orange text-white'
                                    : verifyRtpCount > 0
                                       ? 'bg-orange text-white'
                                       : 'bg-white/15 text-white/80 border border-white/15'
                                    }`}
                              >
                                 {t(
                                    verifyRtpCount === 1
                                       ? 'star.common.laboratory_count'
                                       : 'star.common.laboratories_count',
                                    verifyRtpCount === 1 ? '{{count}} laboratory' : '{{count}} laboratories',
                                    { count: verifyRtpCount }
                                 )}
                              </span>
                           </div>
                           <div>
                              <h4 className="text-xs font-bold text-white truncate leading-tight">
                                 {t('star.monitoring.action_verify_rtp', '01. Verify RTP')}
                              </h4>
                              <p className="text-[10px] text-white/70 truncate leading-tight mt-0.5">
                                 {t('star.monitoring.action_verify_rtp_desc', 'Corrective action review')}
                              </p>
                           </div>
                        </div>

                        {/* Action 2: Assign Auditor */}
                        <div
                           onClick={() => {
                              setSelectedActionFilter((prev) =>
                                 prev === 'ASSIGN_AUDITOR' ? 'ALL' : 'ASSIGN_AUDITOR'
                              );
                              setSelectedStage('ALL');
                           }}
                           className={`group p-2.5 rounded-lg border transition cursor-pointer flex flex-col justify-between gap-1.5 ${selectedActionFilter === 'ASSIGN_AUDITOR'
                              ? 'border-emerald-400 ring-2 ring-emerald-400/40 bg-emerald-500/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-emerald-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <div className="flex items-center justify-between gap-1">
                              <div className="h-6 w-6 rounded-md bg-light-teal text-teal flex items-center justify-center shrink-0 shadow-2xs">
                                 <UserPlus size={14} />
                              </div>
                              <span
                                 className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${selectedActionFilter === 'ASSIGN_AUDITOR'
                                    ? 'bg-teal text-white'
                                    : readyToAssignCount > 0
                                       ? 'bg-teal text-white'
                                       : 'bg-white/15 text-white/80 border border-white/15'
                                    }`}
                              >
                                 {t(
                                    readyToAssignCount === 1
                                       ? 'star.common.laboratory_count'
                                       : 'star.common.laboratories_count',
                                    readyToAssignCount === 1 ? '{{count}} laboratory' : '{{count}} laboratories',
                                    { count: readyToAssignCount }
                                 )}
                              </span>
                           </div>
                           <div>
                              <h4 className="text-xs font-bold text-white truncate leading-tight">
                                 02. {t('star.auditor.assign_auditor', 'Assign Auditor')}
                              </h4>
                              <p className="text-[10px] text-white/70 truncate leading-tight mt-0.5">
                                 {t('star.monitoring.action_ready_for_verification', 'Ready for verification')}
                              </p>
                           </div>
                        </div>

                        {/* Action 3: Committee Decision */}
                        <div
                           onClick={() => {
                              setSelectedActionFilter((prev) =>
                                 prev === 'COMMITTEE_DECISION' ? 'ALL' : 'COMMITTEE_DECISION'
                              );
                              setSelectedStage('ALL');
                           }}
                           className={`group p-2.5 rounded-lg border transition cursor-pointer flex flex-col justify-between gap-1.5 ${selectedActionFilter === 'COMMITTEE_DECISION'
                              ? 'border-green ring-2 ring-green/40 bg-green/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-green/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <div className="flex items-center justify-between gap-1">
                              <div className="h-6 w-6 rounded-md bg-light-green text-green flex items-center justify-center shrink-0 shadow-2xs">
                                 <Award size={14} />
                              </div>
                              <span
                                 className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${selectedActionFilter === 'COMMITTEE_DECISION'
                                    ? 'bg-green text-white'
                                    : committeeDecisionCount > 0
                                       ? 'bg-green text-white'
                                       : 'bg-white/15 text-white/80 border border-white/15'
                                    }`}
                              >
                                 {t(
                                    committeeDecisionCount === 1
                                       ? 'star.common.laboratory_count'
                                       : 'star.common.laboratories_count',
                                    committeeDecisionCount === 1
                                       ? '{{count}} laboratory'
                                       : '{{count}} laboratories',
                                    { count: committeeDecisionCount }
                                 )}
                              </span>
                           </div>
                           <div>
                              <h4 className="text-xs font-bold text-white truncate leading-tight">
                                 03. {t('star.stages.stage_4_name', 'Committee Decision')}
                              </h4>
                              <p className="text-[10px] text-white/70 truncate leading-tight mt-0.5">
                                 {t(
                                    'star.monitoring.action_ready_for_committee_decision',
                                    'Ready for decision entry'
                                 )}
                              </p>
                           </div>
                        </div>
                     </div>
                  </div>
               </div>

               {/* Right Card: Star Distribution */}
               <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md shadow-xs overflow-hidden flex flex-col transition duration-200">
                  {/* Banner Header */}
                  <div className="px-4 py-2.5 border-b border-white/15 bg-white/5 flex items-center justify-between shrink-0">
                     <div className="flex items-center gap-2">
                        <div className="h-5.5 w-5.5 rounded-md bg-light-yellow text-yellow flex items-center justify-center shrink-0 shadow-2xs">
                           <Star size={12} className="fill-yellow" />
                        </div>
                        <h2 className="text-xs font-extrabold text-white leading-tight">
                           {t('star.monitoring.rating_distribution_title', 'Star Rating Distribution')}
                        </h2>
                     </div>
                  </div>

                  {/* 5 Rating Buckets Cards */}
                  <div className="p-3 flex-1 flex flex-col justify-between">
                     <span className="mb-2 text-[9px] leading-relaxed text-white/70">
                        {t(
                           'star.monitoring.rating_distribution_note',
                           'For display purposes only, ratings are grouped by whole-number ranges. E.g., a final rating of 4.86 is counted under the 4★ category.'
                        )}
                     </span>
                     {/* Multi-Segment Color Spectrum Bar */}
                     <div
                        className="relative h-1.5 w-full rounded-full overflow-visible flex bg-white/20 mb-2.5 shrink-0"
                        onMouseLeave={() => setHoveredRating(null)}
                     >
                        {totalRatedLabs > 0 ? (
                           <>
                              {starDist.six_star > 0 && (
                                 <div
                                    style={{ width: `${(starDist.six_star / totalRatedLabs) * 100}%` }}
                                    className="bg-emerald-400 hover:brightness-110 transition-all h-full cursor-pointer"
                                    onMouseEnter={(event) =>
                                       setHoveredRating({
                                          rating: '6',
                                          count: starDist.six_star,
                                          percentage: Math.round((starDist.six_star / totalRatedLabs) * 100),
                                          x: event.currentTarget.offsetLeft + event.currentTarget.offsetWidth / 2,
                                          y: 0,
                                       })
                                    }
                                    onClick={() =>
                                       setSelectedStarFilter((prev) => (prev === '6' ? 'ALL' : '6'))
                                    }
                                 />
                              )}
                              {starDist.five_star > 0 && (
                                 <div
                                    style={{
                                       width: `${(starDist.five_star / totalRatedLabs) * 100}%`,
                                    }}
                                    className="bg-purple-400 hover:brightness-110 transition-all h-full cursor-pointer"
                                    onMouseEnter={(event) =>
                                       setHoveredRating({
                                          rating: '5',
                                          count: starDist.five_star,
                                          percentage: Math.round((starDist.five_star / totalRatedLabs) * 100),
                                          x: event.currentTarget.offsetLeft + event.currentTarget.offsetWidth / 2,
                                          y: 0,
                                       })
                                    }
                                    onClick={() =>
                                       setSelectedStarFilter((prev) => (prev === '5' ? 'ALL' : '5'))
                                    }
                                 />
                              )}
                              {starDist.four_star > 0 && (
                                 <div
                                    style={{
                                       width: `${(starDist.four_star / totalRatedLabs) * 100}%`,
                                    }}
                                    className="bg-sky-400 hover:brightness-110 transition-all h-full cursor-pointer"
                                    onMouseEnter={(event) =>
                                       setHoveredRating({
                                          rating: '4',
                                          count: starDist.four_star,
                                          percentage: Math.round((starDist.four_star / totalRatedLabs) * 100),
                                          x: event.currentTarget.offsetLeft + event.currentTarget.offsetWidth / 2,
                                          y: 0,
                                       })
                                    }
                                    onClick={() =>
                                       setSelectedStarFilter((prev) => (prev === '4' ? 'ALL' : '4'))
                                    }
                                 />
                              )}
                              {starDist.three_star > 0 && (
                                 <div
                                    style={{
                                       width: `${(starDist.three_star / totalRatedLabs) * 100}%`,
                                    }}
                                    className="bg-amber-400 hover:brightness-110 transition-all h-full cursor-pointer"
                                    onMouseEnter={(event) =>
                                       setHoveredRating({
                                          rating: '3',
                                          count: starDist.three_star,
                                          percentage: Math.round((starDist.three_star / totalRatedLabs) * 100),
                                          x: event.currentTarget.offsetLeft + event.currentTarget.offsetWidth / 2,
                                          y: 0,
                                       })
                                    }
                                    onClick={() =>
                                       setSelectedStarFilter((prev) => (prev === '3' ? 'ALL' : '3'))
                                    }
                                 />
                              )}
                              {starDist.two_star > 0 && (
                                 <div
                                    style={{ width: `${(starDist.two_star / totalRatedLabs) * 100}%` }}
                                    className="bg-orange-400 hover:brightness-110 transition-all h-full cursor-pointer"
                                    onMouseEnter={(event) =>
                                       setHoveredRating({
                                          rating: '2',
                                          count: starDist.two_star,
                                          percentage: Math.round((starDist.two_star / totalRatedLabs) * 100),
                                          x: event.currentTarget.offsetLeft + event.currentTarget.offsetWidth / 2,
                                          y: 0,
                                       })
                                    }
                                    onClick={() =>
                                       setSelectedStarFilter((prev) => (prev === '2' ? 'ALL' : '2'))
                                    }
                                 />
                              )}
                              {starDist.one_star > 0 && (
                                 <div
                                    style={{ width: `${(starDist.one_star / totalRatedLabs) * 100}%` }}
                                    className="bg-rose-400 hover:brightness-110 transition-all h-full cursor-pointer"
                                    onMouseEnter={(event) =>
                                       setHoveredRating({
                                          rating: '1',
                                          count: starDist.one_star,
                                          percentage: Math.round((starDist.one_star / totalRatedLabs) * 100),
                                          x: event.currentTarget.offsetLeft + event.currentTarget.offsetWidth / 2,
                                          y: 0,
                                       })
                                    }
                                    onClick={() =>
                                       setSelectedStarFilter((prev) => (prev === '1' ? 'ALL' : '1'))
                                    }
                                 />
                              )}
                           </>
                        ) : (
                           <div className="w-full h-full bg-white/10" />
                        )}
                        {hoveredRating && (
                           <div
                              className="pointer-events-none absolute z-10 inline-flex items-center gap-1 whitespace-nowrap rounded bg-primary px-2.5 py-2 text-xs font-bold text-white shadow-lg leading-none border border-white/15"
                              style={{
                                 left: `${hoveredRating.x}px`,
                                 top: `${hoveredRating.y - 30}px`,
                                 transform: 'translateX(-50%)',
                              }}
                           >
                              <span>{hoveredRating.rating}</span>
                              <Star size={12} className="fill-yellow text-yellow" />
                              <span>:</span>
                              <span>
                                 {t(
                                    'star.monitoring.rating_distribution_count',
                                    '{{count}} Labs ({{percentage}}%)',
                                    {
                                       count: hoveredRating.count,
                                       percentage: hoveredRating.percentage,
                                    }
                                 )}
                              </span>
                           </div>
                        )}
                     </div>

                     <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 flex-1 items-stretch">
                        {/* 6 Stars */}
                        <div
                           onClick={() =>
                              setSelectedStarFilter((prev) => (prev === '6' ? 'ALL' : '6'))
                           }
                           className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '6'
                                 ? 'border-emerald-400 ring-2 ring-emerald-400/40 bg-emerald-500/30 shadow-xs'
                                 : 'border-white/15 bg-white/10 hover:border-emerald-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <span className="text-[11px] font-extrabold text-emerald-400">6★</span>
                           <div className="my-0.5">
                              <span className="text-base font-black text-white">
                                 {starDist.six_star || 0}
                              </span>
                           </div>
                           <span className="text-[9px] font-semibold text-white/70">(6.00)</span>
                        </div>

                        {/* 5 Stars */}
                        <div
                           onClick={() =>
                              setSelectedStarFilter((prev) => (prev === '5' ? 'ALL' : '5'))
                           }
                           className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '5'
                              ? 'border-purple-400 ring-2 ring-purple-400/40 bg-purple-500/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-purple-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <span className="text-[11px] font-extrabold text-purple-300">5★</span>
                           <div className="my-0.5">
                              <span className="text-base font-black text-white">
                                 {starDist.five_star || 0}
                              </span>
                           </div>
                           <span className="text-[9px] font-semibold text-white/70">(5.00–5.99)</span>
                        </div>

                        {/* 4 Stars */}
                        <div
                           onClick={() =>
                              setSelectedStarFilter((prev) => (prev === '4' ? 'ALL' : '4'))
                           }
                           className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '4'
                              ? 'border-sky-400 ring-2 ring-sky-400/40 bg-sky-400/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-sky-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <span className="text-[11px] font-extrabold text-sky-400">4★</span>
                           <div className="my-0.5">
                              <span className="text-base font-black text-white">
                                 {starDist.four_star || 0}
                              </span>
                           </div>
                           <span className="text-[9px] font-semibold text-white/70">(4.00–4.99)</span>
                        </div>

                        {/* 3 Stars */}
                        <div
                           onClick={() =>
                              setSelectedStarFilter((prev) => (prev === '3' ? 'ALL' : '3'))
                           }
                           className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '3'
                              ? 'border-amber-400 ring-2 ring-amber-400/40 bg-amber-400/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-amber-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <span className="text-[11px] font-extrabold text-amber-300">3★</span>
                           <div className="my-0.5">
                              <span className="text-base font-black text-white">
                                 {starDist.three_star || 0}
                              </span>
                           </div>
                           <span className="text-[9px] font-semibold text-white/70">(3.00–3.99)</span>
                        </div>

                        {/* 2 Stars */}
                        <div
                           onClick={() =>
                              setSelectedStarFilter((prev) => (prev === '2' ? 'ALL' : '2'))
                           }
                           className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '2'
                                 ? 'border-orange-400 ring-2 ring-orange-400/40 bg-orange-500/30 shadow-xs'
                                 : 'border-white/15 bg-white/10 hover:border-orange-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <span className="text-[11px] font-extrabold text-orange-400">2★</span>
                           <div className="my-0.5">
                              <span className="text-base font-black text-white">
                                 {starDist.two_star || 0}
                              </span>
                           </div>
                           <span className="text-[9px] font-semibold text-white/70">(2.00–2.99)</span>
                        </div>

                        {/* 1 Star */}
                        <div
                           onClick={() =>
                              setSelectedStarFilter((prev) => (prev === '1' ? 'ALL' : '1'))
                           }
                           className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '1'
                              ? 'border-rose-400 ring-2 ring-rose-400/40 bg-rose-400/30 shadow-xs'
                              : 'border-white/15 bg-white/10 hover:border-rose-400/60 hover:bg-white/15 shadow-2xs'
                              }`}
                        >
                           <span className="text-[11px] font-extrabold text-rose-400">1★</span>
                           <div className="my-0.5">
                              <span className="text-base font-black text-white">
                                 {starDist.one_star || 0}
                              </span>
                           </div>
                           <span className="text-[9px] font-semibold text-white/70">(1.00–1.99)</span>
                        </div>
                     </div>
                  </div>
               </div>
            </div>
         </div>

         {/* Filter Section */}
         <div className="bg-white rounded-2xl border border-light-gray p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[280px]">
               <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(
                     'star.monitoring.search_placeholder',
                     'Search by laboratory name, faculty, department...'
                  )}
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
                  value={selectedFaculty}
                  onChange={(e) => setSelectedFaculty(e.target.value)}
                  aria-label={t('lab.filter_by_faculty', 'Filter by faculty')}
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">{t('common.all_faculties', 'All Faculties')}</option>
                  {faculties.map((f) => (
                     <option key={f.id} value={f.id}>
                        {f.name}
                     </option>
                  ))}
               </select>
               <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Stage Dropdown Filter */}
            <div className="relative">
               <select
                  value={selectedStage}
                  onChange={(e) => setSelectedStage(e.target.value as any)}
                  aria-label={t('common.filter_by_stage', 'Filter by stage')}
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">{t('common.all_stages', 'All Stages')}</option>
                  <option value="NOT_STARTED">{t('common.not_started', 'Not Started')}</option>
                  <option value="SAFETY_COMPLIANCE">{t('star.stages.stage_1_safety_compliance', 'Stage 1: Safety Compliance')}</option>
                  <option value="SELF_AUDIT">{t('star.stages.stage_2_self_audit', 'Stage 2: 10-Element Audit')}</option>
                  <option value="VERIFICATION_AUDIT">{t('star.stages.stage_3_audit_verification', 'Stage 3: Audit Verification')}</option>
                  <option value="COMMITTEE_DECISION">{t('star.stages.stage_4_committee_decision', 'Stage 4: Committee Decision')}</option>
                  <option value="COMPLETED">{t('common.status_completed', 'Completed')}</option>
                  <option value="EXPIRED">{t('common.status_expired', 'Expired')}</option>
               </select>
               <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                  <ChevronDown size={14} />
               </span>
            </div>

            {/* Star Rating Dropdown Filter */}
            <div className="relative">
               <select
                  value={selectedStarFilter}
                  onChange={(e) => setSelectedStarFilter(e.target.value as any)}
                  aria-label={t('star.monitoring.filter_by_star_rating', 'Filter by star rating')}
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">{t('star.monitoring.filter_all_star_ratings', 'All Star Ratings')}</option>
                  <option value="6">6.00 ★</option>
                  <option value="5">5.00-5.99 ★</option>
                  <option value="4">4.00-4.99 ★</option>
                  <option value="3">3.00-3.99 ★</option>
                  <option value="2">2.00-2.99 ★</option>
                  <option value="1">1.00-1.99 ★</option>
                  <option value="IN_PROGRESS">{t('star.monitoring.filter_in_progress_unrated', 'In progress / Unrated')}</option>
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
                  title={t('common.reset_all_filters', 'Reset all filters')}
               >
                  <span>{t('common.reset_all_filters', 'Reset')}</span>
               </button>
            )}
         </div>

         {/* Monitoring Data Table */}
         {loading ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center p-12 text-center min-h-[360px]">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
               <p className="mt-4 text-sm text-secondary font-medium">
                  {t('common.loading_details') || 'Loading laboratories...'}
               </p>
            </div>
         ) : error ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center p-12 text-center min-h-[360px] text-red">
               <ShieldAlert size={48} className="mb-4 text-red" />
               <p className="font-semibold text-lg">{error}</p>
               <button
                  type="button"
                  onClick={fetchOverview}
                  className="mt-4 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:bg-selected cursor-pointer text-sm"
               >
                  {t('common.try_again')}
               </button>
            </div>
         ) : filteredLabs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Building2 size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {hasActiveFilters
                     ? t('lab.no_labs_match_filter', 'No laboratories match the filter criteria.')
                     : t('star.monitoring.no_labs_found', 'No laboratories found')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {hasActiveFilters
                     ? t(
                        'common.try_clearing_filters',
                        'Try clearing filters or changing your search term.'
                     )
                     : t(
                        'star.monitoring.no_labs_desc',
                        'There are currently no laboratories enrolled in this cycle.'
                     )}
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
                           <th className="px-4 py-4 text-center">{t('common.stage', 'Stage')}</th>
                           <th className="px-4 py-4 text-center">
                              {t('star.table.rating', 'Star Rating')}
                           </th>
                           <th className="px-4 py-4 text-center">{t('common.actions', 'Actions')}</th>
                        </tr>
                     </thead>

                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                        {paginatedLabs.map((lab, index) => {
                           const rowNum = (page - 1) * pageSize + index + 1;

                           return (
                              <tr key={lab.lab_id} className="hover:bg-slate-50/50 transition">
                                 {/* Row Index */}
                                 <td className="pl-6 pr-4 py-4 text-left font-bold text-primary align-middle">
                                    {rowNum}
                                 </td>

                                 {/* Lab & PTJ */}
                                 <td className="px-4 py-4 align-middle">
                                    <div className="flex items-center gap-2">
                                       <span
                                          className="font-bold text-primary text-xs leading-snug hover:underline cursor-pointer transition"
                                          onClick={() => navigate(`/star/monitor/${lab.lab_id}`)}
                                       >
                                          {lab.lab_name}
                                       </span>
                                    </div>
                                    <div className="text-[11px] text-secondary mt-0.5 flex flex-wrap items-center gap-1.5">
                                       <span>{lab.faculty_name}</span>
                                       {lab.department_name && (
                                          <>
                                             <span>•</span>
                                             <span>{lab.department_name}</span>
                                          </>
                                       )}
                                       {lab.location && (
                                          <>
                                             <span>•</span>
                                             <span>{lab.location}</span>
                                          </>
                                       )}
                                    </div>
                                 </td>

                                 {/* Stage */}
                                 <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                    {getStageBadge(
                                       lab.current_stage,
                                       !lab.audit_cycle_id && !lab.expired_past_achievement,
                                       Boolean(lab.completed_at && lab.committee_decision),
                                       Boolean(lab.expired_past_achievement && !(lab.completed_at && lab.committee_decision) && !lab.audit_cycle_id)
                                    )}
                                 </td>

                                 {/* Star Rating */}
                                 <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                    {lab.completed_at && lab.committee_decision ? (
                                       <div className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-primary bg-light-yellow px-2.5 py-1.5 leading-none rounded-lg border border-yellow/20 w-fit">
                                          <span>
                                             {Number(lab.committee_decision.awarded_star).toFixed(
                                                2
                                             )}
                                          </span>
                                          <Star
                                             size={13}
                                             className="text-yellow fill-yellow shrink-0"
                                          />
                                       </div>
                                    ) : lab.latest_past_achievement ? (
                                       <div className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-primary bg-light-yellow px-2.5 py-1.5 leading-none rounded-lg border border-yellow/20 w-fit">
                                          <span>
                                             {Number(lab.latest_past_achievement.star_rating).toFixed(2)}
                                          </span>
                                          <Star
                                             size={13}
                                             className="text-yellow fill-yellow shrink-0"
                                          />
                                       </div>
                                    ) : lab.expired_past_achievement ? (
                                       <div
                                          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1.5 leading-none rounded-lg border border-slate-200 w-fit"
                                          title={`Previous Rating: ${Number(lab.expired_past_achievement.star_rating).toFixed(2)} (Expired)`}
                                       >
                                          <span>
                                             {Number(lab.expired_past_achievement.star_rating).toFixed(2)}
                                          </span>
                                          <Star
                                             size={13}
                                             className="text-slate-400 fill-slate-300 shrink-0"
                                          />
                                       </div>
                                    ) : (
                                       <span className="text-secondary/60 font-semibold text-sm">
                                          -
                                       </span>
                                    )}
                                 </td>

                                 {/* Actions */}
                                 <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                    <div className="flex items-center justify-center">
                                       {/* Primary View Details drill-down */}
                                       <button
                                          type="button"
                                          onClick={() => navigate(`/star/monitor/${lab.lab_id}`)}
                                          className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                          title={t('common.view_details', 'View Details')}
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
               {filteredLabs.length > pageSize && (
                  <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                     <TablePagination
                        page={page}
                        pageSize={pageSize}
                        total={filteredLabs.length}
                        onPageChange={setPage}
                        className="w-full"
                     />
                  </div>
               )}
            </div>
         )}
      </div>
   );
}
