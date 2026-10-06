import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Award,
   Building2,
   ChevronDown,
   Clock,
   Eye,
   FileCheck,
   FileSpreadsheet,
   Megaphone,
   Search,
   ShieldAlert,
   Star,
   UserCheck,
   UserPlus,
} from 'lucide-react';
import {
   getStarMonitoringOverview,
   type StarMonitoringOverviewResponse,
   type AuditStage,
} from '../../services/star';
import TablePagination from '../../components/equipment/tabs/shared/TablePagination';

export default function StarMonitoringDashboard() {
   const { t } = useTranslation();
   const navigate = useNavigate();

   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [data, setData] = useState<StarMonitoringOverviewResponse | null>(null);

   // Filter states
   const [searchQuery, setSearchQuery] = useState('');
   const [selectedFaculty, setSelectedFaculty] = useState('ALL');
   const [selectedStage, setSelectedStage] = useState<'ALL' | AuditStage>('ALL');
   const [selectedStarFilter, setSelectedStarFilter] = useState<'ALL' | '6' | '5' | '4' | '3' | '2' | 'IN_PROGRESS'>('ALL');
   const [selectedActionFilter, setSelectedActionFilter] = useState<'ALL' | 'VERIFY_RTP' | 'ASSIGN_AUDITOR' | 'COMMITTEE_DECISION'>('ALL');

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
         setError(err?.response?.data?.message || err?.message || 'Failed to load monitoring overview');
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
            if (lab.current_stage !== selectedStage) {
               return false;
            }
         }

         // Star rating filter
         if (selectedStarFilter !== 'ALL') {
            if (selectedStarFilter === 'IN_PROGRESS') {
               if (lab.latest_past_achievement) return false;
            } else {
               const targetRating = parseInt(selectedStarFilter, 10);
               if (!lab.latest_past_achievement) return false;
               if (targetRating === 2) {
                  // 1-2 Stars
                  if (lab.latest_past_achievement.star_rating > 2) return false;
               } else {
                  if (lab.latest_past_achievement.star_rating !== targetRating) return false;
               }
            }
         }

         // Action Required filter
         if (selectedActionFilter === 'VERIFY_RTP') {
            if (!lab.rtp_stats?.needs_verification && !(lab as any).has_rtp_requiring_verification) return false;
         } else if (selectedActionFilter === 'ASSIGN_AUDITOR') {
            const isSubmitted = lab.self_audit_stats?.is_submitted || lab.self_audit_stats?.status === 'SUBMITTED';
            const allRtpsVerified = !lab.rtp_stats || lab.rtp_stats.total === lab.rtp_stats.verified;
            const noAuditorAssigned =
               !lab.verification_stats?.assigned_auditor_id &&
               !lab.self_audit_stats?.assigned_auditor_id &&
               (lab as any).audit_cycle_status !== 'AUDITOR_ASSIGNED';
            if (!isSubmitted || !allRtpsVerified || !noAuditorAssigned || lab.current_stage !== 'SELF_AUDIT') {
               return false;
            }
         } else if (selectedActionFilter === 'COMMITTEE_DECISION') {
            if (lab.current_stage !== 'COMMITTEE_ENDORSEMENT') return false;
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
         one_two_star: 0,
         in_progress: 0,
      },
   };

   // Calculate specific sub-counters from lab items
   const stage1InProgress = useMemo(() => {
      if (!data?.labs) return 0;
      return data.labs.filter(
         (l) => l.current_stage === 'SAFETY_COMPLIANCE' && l.sc_stats && l.sc_stats.total_answered > 0 && !l.is_sc_pass
      ).length;
   }, [data?.labs]);

   const stage1Compliant = useMemo(() => {
      if (!data?.labs) return 0;
      return data.labs.filter((l) => l.is_sc_pass).length;
   }, [data?.labs]);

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
         if (l.current_stage !== 'SELF_AUDIT') return false;
         const isSubmitted = l.self_audit_stats?.is_submitted || l.self_audit_stats?.status === 'SUBMITTED';
         const allRtpsVerified = !l.rtp_stats || l.rtp_stats.total === l.rtp_stats.verified;
         const noAuditorAssigned =
            !l.verification_stats?.assigned_auditor_id &&
            !l.self_audit_stats?.assigned_auditor_id &&
            (l as any).audit_cycle_status !== 'AUDITOR_ASSIGNED';
         return isSubmitted && allRtpsVerified && noAuditorAssigned;
      }).length;
   }, [(summary as any)?.stage_details?.stage_2?.ready_to_assign, data?.labs]);

   const committeeDecisionCount = useMemo(() => {
      if ((summary as any)?.stage_details?.stage_4?.pending !== undefined) {
         return (summary as any).stage_details.stage_4.pending;
      }
      if (!data?.labs) return 0;
      return data.labs.filter((l) => l.current_stage === 'COMMITTEE_ENDORSEMENT').length;
   }, [(summary as any)?.stage_details?.stage_4?.pending, data?.labs]);

   const stage1Details = {
      total: (summary as any)?.stage_details?.stage_1?.total ?? (stage1InProgress + stage1Compliant),
      in_progress: (summary as any)?.stage_details?.stage_1?.in_progress ?? stage1InProgress,
      compliant: (summary as any)?.stage_details?.stage_1?.compliant ?? stage1Compliant,
   };

   const stage2Details = {
      total: (summary as any)?.stage_details?.stage_2?.total ?? summary.stage_breakdown.stage_2_self_audit,
      in_progress: (summary as any)?.stage_details?.stage_2?.in_progress ?? 0,
      submitted: (summary as any)?.stage_details?.stage_2?.submitted ?? readyToAssignCount,
   };

   const stage3Details = {
      total: (summary as any)?.stage_details?.stage_3?.total ?? summary.stage_breakdown.stage_3_verification_audit,
      pending: (summary as any)?.stage_details?.stage_3?.pending ?? 0,
      verified: (summary as any)?.stage_details?.stage_3?.verified ?? 0,
   };

   const stage4Details = {
      total: (summary as any)?.stage_details?.stage_4?.total ?? summary.stage_breakdown.stage_4_committee_endorsement,
      pending: (summary as any)?.stage_details?.stage_4?.pending ?? committeeDecisionCount,
      endorsed: (summary as any)?.stage_details?.stage_4?.endorsed ?? 0,
   };

   const totalActionRequired = verifyRtpCount + readyToAssignCount + committeeDecisionCount;

   const starDist = summary.star_distribution || {
      six_star: 0,
      five_star: 0,
      four_star: 0,
      three_star: 0,
      one_two_star: 0,
      in_progress: 0,
   };

   const totalRatedLabs =
      (starDist.six_star || 0) +
      (starDist.five_star || 0) +
      (starDist.four_star || 0) +
      (starDist.three_star || 0) +
      (starDist.one_two_star || 0);

   const getStageBadge = (stage: AuditStage, isNotStarted?: boolean) => {
      if (isNotStarted) {
         return (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-secondary border border-light-gray">
               <Clock size={13} className="text-secondary/70" />
               <span>{t('not_started', 'Not Started')}</span>
            </span>
         );
      }

      switch (stage) {
         case 'SAFETY_COMPLIANCE':
            return (
               <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-light-orange text-orange border border-light-gray">
                  <ShieldAlert size={13} />
                  <span>Stage 1: Safety Compliance</span>
               </span>
            );
         case 'SELF_AUDIT':
            return (
               <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-light-purple text-purple border border-light-gray">
                  <FileCheck size={13} />
                  <span>Stage 2: 10-Element Audit</span>
               </span>
            );
         case 'VERIFICATION_AUDIT':
            return (
               <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-light-teal text-teal border border-light-gray">
                  <UserCheck size={13} />
                  <span>Stage 3: Audit Verification</span>
               </span>
            );
         case 'COMMITTEE_ENDORSEMENT':
            return (
               <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-light-green text-green border border-light-gray">
                  <Award size={13} />
                  <span>Stage 4: Committee Decision</span>
               </span>
            );
         default:
            return null;
      }
   };

   return (
      <div className="flex flex-col gap-4 pb-12 w-full">
         {/* Top Corporate Banner Header with Integrated 4-Stage Pipeline */}
         <div className="bg-gradient-to-r from-primary to-selected py-4.5 px-6 md:px-7 rounded-2xl shadow-sm border border-primary text-white flex flex-col relative overflow-hidden">
            <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-1/3 transform -translate-y-6 w-64 h-64 bg-selected/20 rounded-full blur-2xl pointer-events-none" />

            {/* Header Title & Subtitle */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 relative z-10">
               <div className="space-y-0.5 flex-1 min-w-0">
                  <h1 className="text-2xl md:text-3xl font-extrabold text-yellow tracking-tight leading-tight">
                     {t('star_module_title', 'UM Lab STAR')}
                  </h1>
                  <p className="text-white/85 font-medium text-xs leading-normal max-w-2xl">
                     {t(
                        'star_module_subtitle',
                        'Driving safety compliance, operational governance, and performance starring across laboratories'
                     )}
                  </p>
               </div>

               {/* Total Laboratories Frosted Glassmorphic Badge */}
               <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-white shrink-0 self-start md:self-center shadow-xs">
                  <Building2 size={15} className="text-yellow shrink-0" />
                  <span className="text-xs font-medium text-white/85">Total Laboratories:</span>
                  <span className="text-xs font-extrabold text-white">
                     {loading ? '...' : `${summary.total_labs}`}
                  </span>
               </div>
            </div>

            {/* Divider Line with Balanced Equal Spacing */}
            <div className="h-px w-full bg-white/15 relative z-10 my-3" />

            {/* 4 Stage Pipeline Summary Cards (Integrated Inside Banner) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
               {/* Card 1: 01. Safety Compliance */}
               <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3 shadow-xs flex flex-col justify-between hover:bg-white/[0.14] transition">
                  <div className="flex items-start justify-between gap-2">
                     <div className="space-y-0.5 min-w-0 flex-1">
                        <p className="text-[11px] font-bold tracking-wider text-white/80 truncate" title="01. Safety Compliance (SC)">
                           01. Safety Compliance (SC)
                        </p>
                        <div className="flex items-baseline gap-2">
                           <h3 className="text-xl lg:text-2xl font-black text-white tracking-tight leading-none">
                              {loading ? '...' : `${stage1Details.total} Labs`}
                           </h3>
                        </div>
                     </div>
                     <div className="h-8 w-8 rounded-lg bg-light-orange flex items-center justify-center text-orange shrink-0 shadow-2xs">
                        <ShieldAlert size={17} />
                     </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[11px] whitespace-nowrap">
                     <span className="text-light-yellow font-medium flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-yellow shrink-0" />
                        <span>{stage1Details.in_progress} In Progress</span>
                     </span>
                     <span className="text-light-green font-bold flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-green shrink-0" />
                        <span>{stage1Details.compliant} Compliant</span>
                     </span>
                  </div>
               </div>

               {/* Card 2: 02. Self-Audit */}
               <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3 shadow-xs flex flex-col justify-between hover:bg-white/[0.14] transition">
                  <div className="flex items-start justify-between gap-2">
                     <div className="space-y-0.5 min-w-0 flex-1">
                        <p className="text-[11px] font-bold tracking-wider text-white/80 truncate" title="02. Self-Audit">
                           02. Self-Audit
                        </p>
                        <div className="flex items-baseline gap-2">
                           <h3 className="text-xl lg:text-2xl font-black text-white tracking-tight leading-none">
                              {loading ? '...' : `${stage2Details.total} Labs`}
                           </h3>
                        </div>
                     </div>
                     <div className="h-8 w-8 rounded-lg bg-light-purple flex items-center justify-center text-purple shrink-0 shadow-2xs">
                        <FileCheck size={17} />
                     </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[11px] whitespace-nowrap">
                     <span className="text-light-yellow font-medium flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-yellow shrink-0" />
                        <span>{stage2Details.in_progress} In Progress</span>
                     </span>
                     <span className="text-light-green font-bold flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-green shrink-0" />
                        <span>{stage2Details.submitted} Submitted</span>
                     </span>
                  </div>
               </div>

               {/* Card 3: 03. Audit Verification */}
               <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3 shadow-xs flex flex-col justify-between hover:bg-white/[0.14] transition">
                  <div className="flex items-start justify-between gap-2">
                     <div className="space-y-0.5 min-w-0 flex-1">
                        <p className="text-[11px] font-bold tracking-wider text-white/80 truncate" title="03. Audit Verification">
                           03. Audit Verification
                        </p>
                        <div className="flex items-baseline gap-2">
                           <h3 className="text-xl lg:text-2xl font-black text-white tracking-tight leading-none">
                              {loading ? '...' : `${stage3Details.total} Labs`}
                           </h3>
                        </div>
                     </div>
                     <div className="h-8 w-8 rounded-lg bg-light-teal flex items-center justify-center text-teal shrink-0 shadow-2xs">
                        <UserCheck size={17} />
                     </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[11px] whitespace-nowrap">
                     <span className="text-light-yellow font-medium flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-yellow shrink-0" />
                        <span>{stage3Details.pending} Pending</span>
                     </span>
                     <span className="text-light-green font-bold flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-green shrink-0" />
                        <span>{stage3Details.verified} Verified</span>
                     </span>
                  </div>
               </div>

               {/* Card 4: 04. Committee Decision */}
               <div className="rounded-xl border border-white/15 bg-white/10 backdrop-blur-md p-3 shadow-xs flex flex-col justify-between hover:bg-white/[0.14] transition">
                  <div className="flex items-start justify-between gap-2">
                     <div className="space-y-0.5 min-w-0 flex-1">
                        <p className="text-[11px] font-bold tracking-wider text-white/80 truncate" title="04. Committee Decision">
                           04. Committee Decision
                        </p>
                        <div className="flex items-baseline gap-2">
                           <h3 className="text-xl lg:text-2xl font-black text-white tracking-tight leading-none">
                              {loading ? '...' : `${stage4Details.total} Labs`}
                           </h3>
                        </div>
                     </div>
                     <div className="h-8 w-8 rounded-lg bg-light-green flex items-center justify-center text-green shrink-0 shadow-2xs">
                        <Award size={17} />
                     </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/15 flex items-center justify-between text-[11px] whitespace-nowrap">
                     <span className="text-light-yellow font-medium flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-yellow shrink-0" />
                        <span>{stage4Details.pending} Pending</span>
                     </span>
                     <span className="text-light-green font-bold flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-light-green shrink-0" />
                        <span>{stage4Details.endorsed} Endorsed</span>
                     </span>
                  </div>
               </div>
            </div>
         </div>

         {/* Dual Panels (Left: RFaC Action Center + Right: Star Rating Distribution) */}
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Left Card: Action Center */}
            <div className="bg-white rounded-xl border border-light-gray shadow-xs overflow-hidden flex flex-col hover:shadow-sm transition duration-200">
               {/* Banner Header */}
               <div className="px-4 py-2.5 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                     <div className="h-5.5 w-5.5 rounded-md bg-light-red text-red flex items-center justify-center shrink-0 shadow-2xs">
                        <Megaphone size={12} />
                     </div>
                     <h2 className="text-xs font-extrabold text-primary leading-tight">
                        {totalActionRequired} {totalActionRequired === 1 ? 'lab requires' : 'labs require'} RFaC action
                     </h2>
                  </div>

                  {selectedActionFilter !== 'ALL' && (
                     <button
                        type="button"
                        onClick={() => setSelectedActionFilter('ALL')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-white hover:bg-light-indigo px-2 py-0.5 rounded-md border border-light-gray transition cursor-pointer shrink-0 shadow-2xs"
                     >
                        <span>Clear Filter</span>
                     </button>
                  )}
               </div>

               {/* 3 Action Horizontal Quick-Tiles */}
               <div className="p-3 flex-1 flex flex-col justify-between">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 items-stretch">
                     {/* Action 1: Verify RTP */}
                     <div
                        onClick={() => {
                           setSelectedActionFilter((prev) => (prev === 'VERIFY_RTP' ? 'ALL' : 'VERIFY_RTP'));
                           setSelectedStage('ALL');
                        }}
                        className={`group p-2.5 rounded-lg border transition cursor-pointer flex flex-col justify-between gap-1.5 ${selectedActionFilter === 'VERIFY_RTP'
                           ? 'border-orange ring-2 ring-light-orange bg-light-orange/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-orange hover:bg-orange-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <div className="flex items-center justify-between gap-1">
                           <div className="h-5.5 w-5.5 rounded-md bg-light-orange text-orange flex items-center justify-center shrink-0 shadow-2xs">
                              <FileSpreadsheet size={12} />
                           </div>
                           <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${selectedActionFilter === 'VERIFY_RTP'
                              ? 'bg-orange text-white'
                              : verifyRtpCount > 0
                                 ? 'bg-orange text-white'
                                 : 'bg-slate-100 text-secondary border border-slate-200'
                              }`}>
                              {verifyRtpCount} {verifyRtpCount === 1 ? 'Lab' : 'Labs'}
                           </span>
                        </div>
                        <div>
                           <h4 className="text-xs font-bold text-primary truncate leading-tight">
                              01. Verify RTP
                           </h4>
                           <p className="text-[10px] text-secondary truncate leading-tight mt-0.5">
                              Corrective action review
                           </p>
                        </div>
                     </div>

                     {/* Action 2: Assign Auditor */}
                     <div
                        onClick={() => {
                           setSelectedActionFilter((prev) => (prev === 'ASSIGN_AUDITOR' ? 'ALL' : 'ASSIGN_AUDITOR'));
                           setSelectedStage('ALL');
                        }}
                        className={`group p-2.5 rounded-lg border transition cursor-pointer flex flex-col justify-between gap-1.5 ${selectedActionFilter === 'ASSIGN_AUDITOR'
                           ? 'border-teal ring-2 ring-light-teal bg-light-teal/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-teal hover:bg-teal-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <div className="flex items-center justify-between gap-1">
                           <div className="h-5.5 w-5.5 rounded-md bg-light-teal text-teal flex items-center justify-center shrink-0 shadow-2xs">
                              <UserPlus size={12} />
                           </div>
                           <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${selectedActionFilter === 'ASSIGN_AUDITOR'
                              ? 'bg-teal text-white'
                              : readyToAssignCount > 0
                                 ? 'bg-teal text-white'
                                 : 'bg-slate-100 text-secondary border border-slate-200'
                              }`}>
                              {readyToAssignCount} {readyToAssignCount === 1 ? 'Lab' : 'Labs'}
                           </span>
                        </div>
                        <div>
                           <h4 className="text-xs font-bold text-primary truncate leading-tight">
                              02. Assign Auditor
                           </h4>
                           <p className="text-[10px] text-secondary truncate leading-tight mt-0.5">
                              Ready for verification
                           </p>
                        </div>
                     </div>

                     {/* Action 3: Committee Decision */}
                     <div
                        onClick={() => {
                           setSelectedActionFilter((prev) => (prev === 'COMMITTEE_DECISION' ? 'ALL' : 'COMMITTEE_DECISION'));
                           setSelectedStage('ALL');
                         }}
                        className={`group p-2.5 rounded-lg border transition cursor-pointer flex flex-col justify-between gap-1.5 ${selectedActionFilter === 'COMMITTEE_DECISION'
                           ? 'border-green ring-2 ring-light-green bg-light-green/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-green hover:bg-green-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <div className="flex items-center justify-between gap-1">
                           <div className="h-5.5 w-5.5 rounded-md bg-light-green text-green flex items-center justify-center shrink-0 shadow-2xs">
                              <Award size={12} />
                           </div>
                           <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${selectedActionFilter === 'COMMITTEE_DECISION'
                              ? 'bg-green text-white'
                              : committeeDecisionCount > 0
                                 ? 'bg-green text-white'
                                 : 'bg-slate-100 text-secondary border border-slate-200'
                              }`}>
                              {committeeDecisionCount} {committeeDecisionCount === 1 ? 'Lab' : 'Labs'}
                           </span>
                        </div>
                        <div>
                           <h4 className="text-xs font-bold text-primary truncate leading-tight">
                              03. Committee Decision
                           </h4>
                           <p className="text-[10px] text-secondary truncate leading-tight mt-0.5">
                              Committee decision ready
                           </p>
                        </div>
                     </div>
                  </div>
               </div>
            </div>

            {/* Right Card: Star Distribution */}
            <div className="bg-white rounded-xl border border-light-gray shadow-xs overflow-hidden flex flex-col hover:shadow-sm transition duration-200">
               {/* Banner Header */}
               <div className="px-4 py-2.5 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                     <div className="h-5.5 w-5.5 rounded-md bg-light-yellow text-yellow flex items-center justify-center shrink-0 shadow-2xs">
                        <Star size={12} className="fill-yellow" />
                     </div>
                     <h2 className="text-xs font-extrabold text-primary leading-tight">
                        Star Rating Distribution
                     </h2>
                  </div>

                  {selectedStarFilter !== 'ALL' && (
                     <button
                        type="button"
                        onClick={() => setSelectedStarFilter('ALL')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-primary bg-white hover:bg-light-indigo px-2 py-0.5 rounded-md border border-light-gray transition cursor-pointer shrink-0 shadow-2xs"
                     >
                        <span>Clear Filter</span>
                     </button>
                  )}
               </div>

               {/* 5 Rating Buckets Cards */}
               <div className="p-3 flex-1 flex flex-col justify-between">
                  {/* Multi-Segment Color Spectrum Bar */}
                  <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-light-gray mb-2.5 shrink-0">
                     {totalRatedLabs > 0 ? (
                        <>
                           {starDist.six_star > 0 && (
                              <div
                                 style={{ width: `${(starDist.six_star / totalRatedLabs) * 100}%` }}
                                 className="bg-teal hover:brightness-110 transition-all h-full cursor-pointer"
                                 title={`6 Stars: ${starDist.six_star} Labs (${Math.round((starDist.six_star / totalRatedLabs) * 100)}%)`}
                                 onClick={() => setSelectedStarFilter((prev) => (prev === '6' ? 'ALL' : '6'))}
                              />
                           )}
                           {starDist.five_star > 0 && (
                              <div
                                 style={{ width: `${(starDist.five_star / totalRatedLabs) * 100}%` }}
                                 className="bg-purple hover:brightness-110 transition-all h-full cursor-pointer"
                                 title={`5 Stars: ${starDist.five_star} Labs (${Math.round((starDist.five_star / totalRatedLabs) * 100)}%)`}
                                 onClick={() => setSelectedStarFilter((prev) => (prev === '5' ? 'ALL' : '5'))}
                              />
                           )}
                           {starDist.four_star > 0 && (
                              <div
                                 style={{ width: `${(starDist.four_star / totalRatedLabs) * 100}%` }}
                                 className="bg-indigo hover:brightness-110 transition-all h-full cursor-pointer"
                                 title={`4 Stars: ${starDist.four_star} Labs (${Math.round((starDist.four_star / totalRatedLabs) * 100)}%)`}
                                 onClick={() => setSelectedStarFilter((prev) => (prev === '4' ? 'ALL' : '4'))}
                              />
                           )}
                           {starDist.three_star > 0 && (
                              <div
                                 style={{ width: `${(starDist.three_star / totalRatedLabs) * 100}%` }}
                                 className="bg-orange hover:brightness-110 transition-all h-full cursor-pointer"
                                 title={`3 Stars: ${starDist.three_star} Labs (${Math.round((starDist.three_star / totalRatedLabs) * 100)}%)`}
                                 onClick={() => setSelectedStarFilter((prev) => (prev === '3' ? 'ALL' : '3'))}
                              />
                           )}
                           {starDist.one_two_star > 0 && (
                              <div
                                 style={{ width: `${(starDist.one_two_star / totalRatedLabs) * 100}%` }}
                                 className="bg-secondary hover:brightness-110 transition-all h-full cursor-pointer"
                                 title={`1-2 Stars: ${starDist.one_two_star} Labs (${Math.round((starDist.one_two_star / totalRatedLabs) * 100)}%)`}
                                 onClick={() => setSelectedStarFilter((prev) => (prev === '2' ? 'ALL' : '2'))}
                              />
                           )}
                        </>
                     ) : (
                        <div className="w-full h-full bg-field" />
                     )}
                  </div>

                  <div className="grid grid-cols-5 gap-2 flex-1 items-stretch">
                     {/* 6 Stars */}
                     <div
                        onClick={() => setSelectedStarFilter((prev) => (prev === '6' ? 'ALL' : '6'))}
                        className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '6'
                           ? 'border-teal ring-2 ring-light-teal bg-light-teal/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-teal hover:bg-teal-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <span className="text-[11px] font-extrabold text-teal">6★</span>
                        <div className="my-0.5">
                           <span className="text-base font-black text-teal">
                              {starDist.six_star || 0}
                           </span>
                        </div>
                        <span className="text-[9px] font-semibold text-secondary">
                           (90–100%)
                        </span>
                     </div>

                     {/* 5 Stars */}
                     <div
                        onClick={() => setSelectedStarFilter((prev) => (prev === '5' ? 'ALL' : '5'))}
                        className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '5'
                           ? 'border-purple ring-2 ring-light-purple bg-light-purple/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-purple hover:bg-purple-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <span className="text-[11px] font-extrabold text-purple">5★</span>
                        <div className="my-0.5">
                           <span className="text-base font-black text-purple">
                              {starDist.five_star || 0}
                           </span>
                        </div>
                        <span className="text-[9px] font-semibold text-secondary">
                           (80–89%)
                        </span>
                     </div>

                     {/* 4 Stars */}
                     <div
                        onClick={() => setSelectedStarFilter((prev) => (prev === '4' ? 'ALL' : '4'))}
                        className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '4'
                           ? 'border-indigo ring-2 ring-light-indigo bg-light-indigo/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-indigo hover:bg-indigo-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <span className="text-[11px] font-extrabold text-indigo">4★</span>
                        <div className="my-0.5">
                           <span className="text-base font-black text-indigo">
                              {starDist.four_star || 0}
                           </span>
                        </div>
                        <span className="text-[9px] font-semibold text-secondary">
                           (70–79%)
                        </span>
                     </div>

                     {/* 3 Stars */}
                     <div
                        onClick={() => setSelectedStarFilter((prev) => (prev === '3' ? 'ALL' : '3'))}
                        className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '3'
                           ? 'border-orange ring-2 ring-light-orange bg-light-orange/80 shadow-xs'
                           : 'border-light-gray bg-white hover:border-orange hover:bg-orange-50/50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <span className="text-[11px] font-extrabold text-orange">3★</span>
                        <div className="my-0.5">
                           <span className="text-base font-black text-orange">
                              {starDist.three_star || 0}
                           </span>
                        </div>
                        <span className="text-[9px] font-semibold text-secondary">
                           (60–69%)
                        </span>
                     </div>

                     {/* 1-2 Stars */}
                     <div
                        onClick={() => setSelectedStarFilter((prev) => (prev === '2' ? 'ALL' : '2'))}
                        className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col items-center justify-between text-center ${selectedStarFilter === '2'
                           ? 'border-secondary ring-2 ring-slate-200 bg-slate-100 shadow-xs'
                           : 'border-light-gray bg-white hover:border-secondary hover:bg-slate-50 shadow-2xs hover:shadow-xs'
                           }`}
                     >
                        <span className="text-[11px] font-extrabold text-secondary">1–2★</span>
                        <div className="my-0.5">
                           <span className="text-base font-black text-secondary">
                              {starDist.one_two_star || 0}
                           </span>
                        </div>
                        <span className="text-[9px] font-semibold text-secondary">
                           (0–59%)
                        </span>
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
                     'star_search_placeholder',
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
                  aria-label="Filter by faculty"
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">{t('star_filter_all_faculties', 'All Faculties')}</option>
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
                  aria-label="Filter by stage"
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">{t('star_filter_all_stages', 'All Stages')}</option>
                  <option value="SAFETY_COMPLIANCE">Stage 1: Safety Compliance</option>
                  <option value="SELF_AUDIT">Stage 2: 10-Element Audit</option>
                  <option value="VERIFICATION_AUDIT">Stage 3: Audit Verification</option>
                  <option value="COMMITTEE_ENDORSEMENT">Stage 4: Committee Decision</option>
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
                  aria-label="Filter by star rating"
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
               >
                  <option value="ALL">All Star Ratings</option>
                  <option value="6">6 Stars (90–100%)</option>
                  <option value="5">5 Stars (80–89%)</option>
                  <option value="4">4 Stars (70–79%)</option>
                  <option value="3">3 Stars (60–69%)</option>
                  <option value="2">1–2 Stars (0–59%)</option>
                  <option value="IN_PROGRESS">In Progress / Unrated</option>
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
                  title="Reset all filters"
               >
                  <span>Reset</span>
               </button>
            )}
         </div>

         {/* Monitoring Data Table */}
         <div className="overflow-x-auto rounded-2xl shadow-sm border border-light-gray bg-white">
            <table className="min-w-full">
               <thead className="bg-field">
                  <tr className="text-left text-sm font-bold text-secondary border-b border-light-gray">
                     <th className="px-6 py-4 w-12 text-left">#</th>
                     <th className="px-6 py-4">{t('star_th_lab_info', 'Laboratory')}</th>
                     <th className="px-6 py-4 text-center">{t('star_th_stage', 'Stage')}</th>
                     <th className="px-6 py-4 text-center">{t('star_th_rating', 'Star Rating')}</th>
                     <th className="px-6 py-4 text-right">{t('actions', 'Actions')}</th>
                  </tr>
               </thead>

               <tbody className="divide-y divide-light-gray text-xs">
                  {loading && (
                     <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-secondary">
                           <div className="flex flex-col items-center justify-center gap-2">
                              <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                              <p className="font-medium">{t('loading_details') || 'Loading laboratories...'}</p>
                           </div>
                        </td>
                     </tr>
                  )}

                  {!loading && error && (
                     <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-red">
                           <ShieldAlert className="mx-auto mb-2 text-red" size={32} />
                           <p className="font-bold">{error}</p>
                        </td>
                     </tr>
                  )}

                  {!loading && !error && paginatedLabs.length === 0 && (
                     <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-secondary">
                           <Building2 className="mx-auto mb-2 text-secondary/40" size={36} />
                           <p className="font-bold text-primary text-sm">
                              {t('star_no_labs_match_filter', 'No laboratories match the filter criteria.')}
                           </p>
                           <p className="text-xs text-secondary mt-1">
                              {t('try_clearing_filters', 'Try clearing filters or changing your search term.')}
                           </p>
                        </td>
                     </tr>
                  )}

                  {!loading &&
                     !error &&
                     paginatedLabs.map((lab, index) => {
                        const rowNum = (page - 1) * pageSize + index + 1;

                        return (
                           <tr
                              key={lab.lab_id}
                              className="hover:bg-slate-50/50 transition"
                           >
                              {/* Row Index */}
                              <td className="px-6 py-4 text-left font-bold text-secondary">
                                 {rowNum}
                              </td>

                              {/* Lab & PTJ */}
                              <td className="px-6 py-4">
                                 <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                       <span
                                          className="font-bold text-primary text-sm hover:underline cursor-pointer"
                                          onClick={() => navigate(`/star/monitor/${lab.lab_id}`)}
                                       >
                                          {lab.lab_name}
                                       </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-secondary">
                                       <span className="font-semibold text-primary/80">{lab.faculty_name}</span>
                                       {lab.department_name && (
                                          <>
                                             <span>•</span>
                                             <span>{lab.department_name}</span>
                                          </>
                                       )}
                                       {lab.location && (
                                          <>
                                             <span>•</span>
                                             <span className="text-secondary/80">{lab.location}</span>
                                          </>
                                       )}
                                    </div>
                                 </div>
                              </td>

                              {/* Stage */}
                              <td className="px-6 py-4 text-center whitespace-nowrap">
                                 {getStageBadge(
                                    lab.current_stage,
                                    !lab.audit_cycle_id || (lab.sc_stats?.total_answered === 0 && !lab.is_sc_pass)
                                 )}
                              </td>

                              {/* Star Rating */}
                              <td className="px-6 py-4 text-center whitespace-nowrap">
                                 {lab.latest_past_achievement ? (
                                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-yellow bg-light-yellow px-2.5 py-1 rounded-lg border border-light-gray w-fit">
                                       <Star size={13} className="text-yellow fill-yellow" />
                                       <span>
                                          {lab.latest_past_achievement.star_rating} Stars ({lab.latest_past_achievement.star_tier})
                                       </span>
                                    </div>
                                 ) : (
                                    <span className="text-secondary/60 font-semibold text-sm">-</span>
                                 )}
                              </td>

                              {/* Actions */}
                              <td className="px-6 py-4 text-right whitespace-nowrap">
                                 <div className="flex items-center justify-end">
                                    {/* Primary View Details drill-down */}
                                    <button
                                       type="button"
                                       onClick={() => navigate(`/star/monitor/${lab.lab_id}`)}
                                       className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center"
                                       title={t('star_action_view_details', 'View Details')}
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

            {/* Pagination footer */}
            {!loading && !error && filteredLabs.length > pageSize && (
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
      </div>
   );
}
