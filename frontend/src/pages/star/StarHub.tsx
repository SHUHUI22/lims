import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   ArrowLeft,
   ArrowRight,
   Award,
   Building2,
   ChevronRight,
   FileCheck,
   FileSpreadsheet,
   Lock,
   ShieldAlert,
   Trophy,
   UserCheck,
} from 'lucide-react';
import {
   getUserLabs,
   getCycleRtps,
   getLabCycleHistory,
   getMyAssignedAudits,
   type LabInfo,
   type LabCycleHistoryResponse,
   type AssignedAuditItem,
} from '../../services/star';
import { getUser } from '../../services/auth.storage';
import StarPastCycleArchiveModal from './components/StarPastCycleArchiveModal';
import StarMonitoringDashboard from './StarMonitoringDashboard';

export default function StarHub() {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const [searchParams, setSearchParams] = useSearchParams();

   const currentUser = getUser();
   const isMonitoringRole = currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'PTJ_ADMIN';
   const labIdParam = searchParams.get('lab_id');

   const [labs, setLabs] = useState<LabInfo[]>([]);
   const [selectedLabId, setSelectedLabId] = useState<string>(labIdParam || '');
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState('');
   const [assignedAudits, setAssignedAudits] = useState<AssignedAuditItem[]>([]);

   const [rtpSummary, setRtpSummary] = useState<{
      total: number;
      open: number;
      completed: number;
      verified: number;
      sc_count: number;
      sc_open: number;
      self_audit_count: number;
      self_audit_open: number;
   }>({
      total: 0,
      open: 0,
      completed: 0,
      verified: 0,
      sc_count: 0,
      sc_open: 0,
      self_audit_count: 0,
      self_audit_open: 0,
   });

   const [historyData, setHistoryData] = useState<LabCycleHistoryResponse | null>(null);
   const [historyLoading, setHistoryLoading] = useState(false);
   const [isArchiveOpen, setIsArchiveOpen] = useState(false);

   const currentYear = new Date().getFullYear();

   useEffect(() => {
      const loadLabs = async () => {
         try {
            setLoading(true);
            setError('');
            const [res, assignedRes] = await Promise.all([
               getUserLabs(),
               getMyAssignedAudits().catch(() => ({ data: [] as AssignedAuditItem[] })),
            ]);
            setLabs(res.data);
            setAssignedAudits(assignedRes.data || []);
            if (res.data.length > 0) {
               if (labIdParam && res.data.some((l) => l.lab_id === labIdParam)) {
                  setSelectedLabId(labIdParam);
               } else if (!selectedLabId) {
                  setSelectedLabId(res.data[0].lab_id);
               }
            }
         } catch (err: any) {
            console.error('Failed to load STAR labs:', err);
            setError(err.response?.data?.message || 'Failed to load laboratories for UM Lab STAR.');
         } finally {
            setLoading(false);
         }
      };

      void loadLabs();
   }, [labIdParam]);

   // Load RTP counts for the selected lab
   const refreshRtpSummary = () => {
      if (selectedLabId) {
         getCycleRtps(selectedLabId, currentYear)
            .then((res) => {
               if (res.data) {
                  const rtps = res.data.rtps || [];
                  const scRtps = rtps.filter((r) => r.source === 'SAFETY_COMPLIANCE' || Boolean(r.sc_response_id));
                  const saRtps = rtps.filter((r) => r.source === 'SELF_AUDIT' || Boolean(r.audit_response_id));

                  const sc_open = scRtps.filter((r) => r.status === 'OPEN').length;
                  const self_audit_open = saRtps.filter((r) => r.status === 'OPEN').length;

                  setRtpSummary({
                     total: res.data.summary?.total ?? rtps.length,
                     open: res.data.summary?.open ?? rtps.filter((r) => r.status === 'OPEN').length,
                     completed: res.data.summary?.completed ?? rtps.filter((r) => r.status === 'COMPLETED').length,
                     verified: res.data.summary?.verified ?? rtps.filter((r) => r.status === 'VERIFIED').length,
                     sc_count: scRtps.length,
                     sc_open,
                     self_audit_count: saRtps.length,
                     self_audit_open,
                  });
               }
            })
            .catch(() => { });
      }
   };

   useEffect(() => {
      refreshRtpSummary();
   }, [selectedLabId, currentYear]);

   // Load past cycle history and accolades
   useEffect(() => {
      if (selectedLabId) {
         setHistoryLoading(true);
         getLabCycleHistory(selectedLabId)
            .then((res) => {
               setHistoryData(res.data);
            })
            .catch((err) => {
               console.error('Failed to load lab cycle history:', err);
               setHistoryData({
                  lab_id: selectedLabId,
                  current_year: currentYear,
                  past_cycles: [],
                  latest_past_achievement: null,
               });
            })
            .finally(() => {
               setHistoryLoading(false);
            });
      }
   }, [selectedLabId, currentYear]);

   const selectedLab = labs.find((l) => l.lab_id === selectedLabId) || labs[0] || null;
   const currentStage = selectedLab?.current_stage || 'SAFETY_COMPLIANCE';
   const isReAuditRevision = Boolean(
      (currentStage === 'SAFETY_COMPLIANCE' || currentStage === 'SELF_AUDIT') &&
      ((selectedLab?.current_attempt && selectedLab.current_attempt > 1) || selectedLab?.return_reason)
   );

   const isScPassed = Boolean(
      selectedLab?.is_sc_pass ||
      selectedLab?.sc_passed_at ||
      currentStage !== 'SAFETY_COMPLIANCE'
   );
   const hasRfacScViolation = isScPassed && rtpSummary.sc_open > 0;

   const isSelfAuditSubmitted = Boolean(
      (selectedLab?.is_self_audit_submitted && !isReAuditRevision) ||
      currentStage === 'VERIFICATION_AUDIT' ||
      currentStage === 'COMMITTEE_ENDORSEMENT'
   );

   const isStage3Verified = Boolean(
      currentStage === 'COMMITTEE_ENDORSEMENT' ||
      (selectedLab?.is_verification_submitted && currentStage !== 'VERIFICATION_AUDIT' && currentStage !== 'SELF_AUDIT' && currentStage !== 'SAFETY_COMPLIANCE')
   );

   const hasOpenOrUnverifiedRtps = rtpSummary.total > 0 && rtpSummary.verified < rtpSummary.total;

   const isStage4Completed = Boolean(
      selectedLab?.current_stage === 'COMMITTEE_ENDORSEMENT' &&
      historyData?.latest_past_achievement?.cycle_year === currentYear
   );

   const assignedPendingCount = assignedAudits.filter((a) => {
      const isReAuditLocked = Boolean(
         (a.current_attempt || 1) > 1 &&
         !a.is_verification_ready &&
         a.current_stage !== 'VERIFICATION_AUDIT' &&
         a.current_stage !== 'COMMITTEE_ENDORSEMENT' &&
         a.status !== 'SUBMITTED'
      );
      const isFailed = a.outcome === 'FAILED' || a.status === 'FAILED' || isReAuditLocked;
      const isCompleted =
         a.status === 'SUBMITTED' ||
         a.outcome === 'VERIFIED' ||
         a.current_stage === 'COMMITTEE_ENDORSEMENT' ||
         isFailed;
      return !isCompleted;
   }).length;

   const assignedCompletedCount = assignedAudits.length - assignedPendingCount;

   const stages = [
      {
         stage_num: 1,
         name: t('star_stage_1_name', 'Safety Compliance'),
         desc: t(
            'star_stage_1_desc',
            'Zero-tolerance gatekeeper rule with 15 critical safety checks'
         ),
         status: hasRfacScViolation
            ? 'ACTION_REQUIRED'
            : isScPassed
               ? 'COMPLETED'
               : 'ACTIVE',
         icon: ShieldAlert,
         badge: hasRfacScViolation
            ? rtpSummary.sc_open === 1
               ? t('star_stage_1_badge_rfac_action', { count: rtpSummary.sc_open, defaultValue: '1 Violation Flagged by RFaC' })
               : t('star_stage_1_badge_rfac_action_plural', { count: rtpSummary.sc_open, defaultValue: `${rtpSummary.sc_open} Violations Flagged by RFaC` })
            : isReAuditRevision && !isScPassed
               ? t('star_badge_reaudit_required', 'Re-Audit Required')
               : isScPassed
                  ? t('star_passed', 'Passed')
                  : t('star_stage_1_badge', 'Action Required'),
         footer: hasRfacScViolation
            ? t('star_stage_1_footer_rfac_action', 'RTP Required to restore compliance')
            : isReAuditRevision && !isScPassed
               ? t('star_stage_1_footer_reaudit', 'Verify zero open violations')
               : isScPassed
                  ? t('star_stage_1_footer_passed', 'Cleared (Zero Violations)')
                  : t('star_stage_1_footer', 'Required to proceed'),
      },
      {
         stage_num: 2,
         name: t('star_stage_2_name', '10-Element Self-Audit'),
         desc: t('star_stage_2_desc', 'Comprehensive lab safety, operational governance & quality self-assessment'),
         status: isReAuditRevision
            ? 'ACTIVE'
            : !isScPassed
               ? 'LOCKED'
               : isSelfAuditSubmitted
                  ? 'COMPLETED'
                  : 'ACTIVE',
         icon: FileCheck,
         badge: isReAuditRevision
            ? t('star_badge_reaudit_required', 'Re-Audit Required')
            : !isScPassed
               ? t('star_stage_2_badge', 'Locked')
               : isSelfAuditSubmitted
                  ? t('star_submitted', 'Submitted')
                  : t('star_stage_1_badge', 'Action Required'),
         footer: isReAuditRevision
            ? t('star_stage_2_footer_unlocked_revision', 'Unlocked - Revision Required')
            : !isScPassed
               ? t('star_stage_2_footer', 'Complete Step 1 to unlock')
               : isSelfAuditSubmitted
                  ? t('star_stage_2_footer_submitted', 'Self-Audit evaluation submitted')
                  : t('star_stage_2_footer_unlocked', 'Unlocked - Ready for Audit'),
      },
      {
         stage_num: 3,
         name: t('star_stage_3_name', 'Audit Verification'),
         desc: t('star_stage_3_desc', 'Verify self-audit findings by auditor'),
         status: isStage3Verified
            ? 'COMPLETED'
            : currentStage === 'VERIFICATION_AUDIT'
               ? hasOpenOrUnverifiedRtps
                  ? 'ACTION_REQUIRED'
                  : 'ACTIVE'
               : isReAuditRevision
                  ? 'ACTIVE'
                  : !isSelfAuditSubmitted
                     ? 'LOCKED'
                     : 'ACTIVE',
         icon: UserCheck,
         badge: isStage3Verified
            ? t('star_stage_3_badge_verified', 'Verified')
            : currentStage === 'VERIFICATION_AUDIT'
               ? hasOpenOrUnverifiedRtps
                  ? t('star_stage_3_badge_rtp_pending', 'Corrective Actions Pending')
                  : t('star_stage_3_badge_awaiting', 'Awaiting Auditor')
               : isReAuditRevision
                  ? t('star_stage_3_badge_failed', 'Verification Failed')
                  : !isSelfAuditSubmitted
                     ? t('star_stage_3_badge', 'Locked')
                     : t('star_stage_3_badge_awaiting', 'Awaiting Auditor'),
         footer: isStage3Verified
            ? t('star_stage_3_footer_verified', 'Audit verification completed')
            : currentStage === 'VERIFICATION_AUDIT'
               ? hasOpenOrUnverifiedRtps
                  ? t(
                     'star_stage_3_footer_rtp_pending',
                     'To proceed to Audit Verification, all required Corrective Action Plans (RTPs) must be submitted and verified.'
                  )
                  : t('star_stage_3_footer_awaiting', 'Awaiting verification by auditor')
               : isReAuditRevision
                  ? t('star_stage_3_footer_reaudit', 'Auditor returned with findings. Review findings below.')
                  : !isSelfAuditSubmitted
                     ? t('star_stage_3_footer', 'Complete Step 2 to unlock')
                     : t('star_stage_3_footer_awaiting', 'Awaiting verification by auditor'),
      },
      {
         stage_num: 4,
         name: t('star_stage_4_name', 'Committee Decision'),
         desc: t('star_stage_4_desc', 'Final accreditation committee review and official star rating decision award'),
         status: !isStage3Verified ? 'LOCKED' : isStage4Completed ? 'COMPLETED' : 'ACTIVE',
         icon: Award,
         badge: !isStage3Verified
            ? t('star_stage_4_badge', 'Locked')
            : isStage4Completed
               ? t('star_stage_4_badge_endorsed', 'Endorsed')
               : t('star_stage_4_badge_pending', 'Pending Decision'),
         footer: !isStage3Verified
            ? t('star_stage_4_footer', 'Complete Step 3 to unlock')
            : isStage4Completed
               ? t('star_stage_4_footer_endorsed', 'Official star rating awarded')
               : t('star_stage_4_footer_pending', 'Review by Star Rating Committee'),
      },
   ];

   if (isMonitoringRole && !labIdParam) {
      return <StarMonitoringDashboard />;
   }

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-sm font-medium text-secondary">{t('loading_details') || 'Loading UM Lab STAR...'}</p>
         </div>
      );
   }

   if (error || labs.length === 0) {
      return (
         <div className="w-full space-y-6">
            <div className="rounded-2xl border border-red/20 bg-light-red/30 p-8 text-center">
               <ShieldAlert className="mx-auto mb-3 text-red" size={48} />
               <h2 className="text-xl font-bold text-red-max">{error || 'No Assigned Laboratories Found'}</h2>
               <p className="mt-2 text-sm text-secondary">
                  {error
                     ? 'Please try refreshing or contact your system administrator.'
                     : 'You currently do not have any laboratory assigned under your administrator account.'}
               </p>
            </div>
         </div>
      );
   }

   return (
      <div className="flex flex-col gap-6 pb-12 w-full">
         {/* Back to Monitoring Dashboard Button (Auditor / Super Admin view) */}
         {isMonitoringRole && (
            <div className="flex items-center justify-between gap-3 bg-white border border-light-gray p-3.5 rounded-2xl shadow-xs">
               <button
                  type="button"
                  onClick={() => {
                     setSearchParams((prev) => {
                        const next = new URLSearchParams(prev);
                        next.delete('lab_id');
                        return next;
                     });
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-field hover:bg-light-gray text-primary px-3.5 py-2 text-xs font-bold transition active:scale-95 cursor-pointer border border-light-gray"
               >
                  <ArrowLeft size={14} />
                  <span>{t('star_back_to_monitoring', 'Back to Monitoring Dashboard')}</span>
               </button>

               <div className="flex items-center gap-2 text-xs text-secondary font-medium">
                  <span className="hidden sm:inline">Auditor Mode:</span>
                  <span className="font-bold text-primary">{selectedLab?.lab_name}</span>
               </div>
            </div>
         )}

         {/* Top Corporate Banner Header */}
         <div className="bg-gradient-to-r from-primary to-selected py-6 px-7 md:px-9 rounded-2xl shadow-sm border border-primary text-white flex flex-col gap-5 relative overflow-hidden">
            <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-64 h-64 bg-white/5 rounded-full blur-2xl pointer-events-none" />

            {/* Top row: Module Title & Lab Selector */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
               <div className="space-y-3 flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                     {/* Historical Star Rating Accolade Pill */}
                     {historyLoading ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-0.5 text-xs text-white/70">
                           <span className="h-1.5 w-1.5 rounded-full bg-yellow animate-pulse" />
                           <span>Loading past rating...</span>
                        </span>
                     ) : historyData?.latest_past_achievement ? (
                        <button
                           type="button"
                           onClick={() => setIsArchiveOpen(true)}
                           className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-yellow/40 px-3 py-0.5 text-xs font-bold text-yellow transition cursor-pointer shadow-xs active:scale-95 group"
                           title="Click to view archived audit records and star certificates"
                        >
                           <Trophy size={13} className="text-yellow group-hover:rotate-6 transition-transform" />
                           <span>
                              {historyData.latest_past_achievement.cycle_year}: {historyData.latest_past_achievement.star_rating} Stars ({historyData.latest_past_achievement.star_rating === 5 ? 'Gold' : 'Silver'})
                           </span>
                           <ChevronRight size={10} className="opacity-70 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                     ) : (
                        <button
                           type="button"
                           onClick={() => setIsArchiveOpen(true)}
                           className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-0.5 text-xs font-medium text-white/85 transition cursor-pointer active:scale-95 group"
                           title="Click to view historical archive info"
                        >
                           <Trophy size={12} className="text-white/70 group-hover:text-yellow transition-colors" />
                           <span>{t('star_no_past_rating_badge', 'No Past Rating (First Cycle)')}</span>
                           <ChevronRight size={10} className="opacity-60 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                     )}
                  </div>
                  <h1 className="text-3xl md:text-4xl font-extrabold text-yellow tracking-tight leading-none">
                     {t('star_module_title', 'UM Lab STAR')}
                  </h1>
                  <p className="text-white/85 font-medium text-xs md:text-sm leading-relaxed max-w-2xl">
                     {t(
                        'star_module_subtitle',
                        'Driving safety compliance, operational governance, and performance starring across laboratories'
                     )}
                  </p>
               </div>

               {/* Multi-lab Selector (only shown when user has 2 or more labs) */}
               {labs.length > 1 && (
                  <div className="flex flex-col gap-1 rounded-xl bg-white/10 p-2.5 backdrop-blur-md border border-white/15 relative z-10 shrink-0 min-w-[220px]">
                     <label className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
                        {t('star_select_lab', 'Select Laboratory')}
                     </label>
                     <select
                        value={selectedLabId}
                        onChange={(e) => {
                           const newId = e.target.value;
                           setSelectedLabId(newId);
                           setSearchParams((prev) => {
                              const next = new URLSearchParams(prev);
                              next.set('lab_id', newId);
                              return next;
                           });
                        }}
                        className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-primary shadow-sm outline-none transition focus:ring-2 focus:ring-yellow cursor-pointer"
                     >
                        {labs.map((lab) => (
                           <option key={lab.lab_id} value={lab.lab_id}>
                              {lab.lab_name}
                           </option>
                        ))}
                     </select>
                  </div>
               )}
            </div>

            {/* Bottom row: Integrated Lab Details */}
            {selectedLab && (
               <div className="border-t border-white/15 pt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs md:text-sm text-white/90 relative z-10">
                  <div className="flex items-center gap-2 font-bold text-white bg-white/10 px-3 py-1.5 rounded-lg border border-white/10 shrink-0">
                     <Building2 size={16} className="text-yellow shrink-0" />
                     <span>{selectedLab.lab_name}</span>
                  </div>

                  {(selectedLab.faculty_name || selectedLab.faculty) && (
                     <div className="flex items-center gap-1.5">
                        <span>
                           <strong className="font-medium text-white/70">{t('faculty', 'Faculty')}:</strong>{' '}
                           <span className="font-semibold text-white">{selectedLab.faculty_name || selectedLab.faculty}</span>
                        </span>
                     </div>
                  )}

                  {(selectedLab.department_name || selectedLab.department) && (
                     <div className="flex items-center gap-1.5">
                        <span className="text-white/40 hidden sm:inline">•</span>
                        <span>
                           <strong className="font-medium text-white/70">{t('department', 'Department')}:</strong>{' '}
                           <span className="font-semibold text-white">{selectedLab.department_name || selectedLab.department}</span>
                        </span>
                     </div>
                  )}

                  {selectedLab.location && (
                     <div className="flex items-center gap-1.5">
                        <span className="text-white/40 hidden sm:inline">•</span>
                        <span>
                           <strong className="font-medium text-white/70">{t('location', 'Location')}:</strong>{' '}
                           <span className="font-semibold text-white">{selectedLab.location}</span>
                        </span>
                     </div>
                  )}
               </div>
            )}
         </div>

         {/* Action Banners Section (RTP & Assigned Audits in 2-Column Grid when both active) */}
         {(Boolean(selectedLab && rtpSummary.total > 0) || assignedAudits.length > 0) && (
            <div
               className={`grid grid-cols-1 ${
                  Boolean(selectedLab && rtpSummary.total > 0) && assignedAudits.length > 0
                     ? 'lg:grid-cols-2'
                     : ''
               } gap-3.5`}
            >
               {/* 1. Global Cycle RTP Status Banner */}
               {selectedLab && rtpSummary.total > 0 && (
                  <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 sm:py-3.5 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/30">
                     <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl bg-field border border-light-gray text-primary shadow-2xs">
                           <FileSpreadsheet size={18} />
                        </div>
                        <div className="space-y-1 min-w-0">
                           <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-primary leading-tight">
                                 {t('star_rtp_banner_title', 'Corrective Action Plans (RTP)')}
                              </h3>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-field border border-light-gray text-[10.5px] font-black text-primary tabular-nums shadow-2xs">
                                 {rtpSummary.total} {rtpSummary.total === 1 ? 'Plan' : 'Plans'}
                              </span>
                           </div>
                           <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              {/* Status Pills */}
                              {rtpSummary.open > 0 && (
                                 <span className="inline-flex items-center gap-1.5 font-semibold text-orange bg-light-orange border border-orange/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-orange" />
                                    <span>{rtpSummary.open} {t('star_rtp_status_open', 'Open')}</span>
                                 </span>
                              )}
                              {rtpSummary.completed > 0 && (
                                 <span className="inline-flex items-center gap-1.5 font-semibold text-purple bg-light-purple border border-purple/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-purple" />
                                    <span>{rtpSummary.completed} {t('star_rtp_status_submitted', 'Submitted')}</span>
                                 </span>
                              )}
                              {rtpSummary.verified > 0 && (
                                 <span className="inline-flex items-center gap-1.5 font-semibold text-green bg-light-green border border-green/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-green" />
                                    <span>{rtpSummary.verified} {t('star_rtp_status_verified', 'Verified')}</span>
                                 </span>
                              )}
                           </div>
                        </div>
                     </div>

                     <div className="flex items-center shrink-0 self-end sm:self-center">
                        <button
                           type="button"
                           onClick={() => navigate(`/star/rtp/${selectedLab.lab_id}`)}
                           className="inline-flex items-center justify-center gap-1.5 h-8.5 px-3 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white transition active:scale-95 cursor-pointer shadow-xs whitespace-nowrap"
                        >
                           <FileSpreadsheet size={13} />
                           <span>{t('star_rtp_manage_all_btn', 'Manage RTPs')}</span>
                           <ChevronRight size={13} />
                        </button>
                     </div>
                  </div>
               )}

               {/* 2. Assigned Audit Verifications Banner (for appointed cross-faculty auditors) */}
               {assignedAudits.length > 0 && (
                  <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 sm:py-3.5 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/30">
                     <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl bg-field border border-light-gray text-primary shadow-2xs">
                           <UserCheck size={18} />
                        </div>
                        <div className="space-y-1 min-w-0">
                           <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-primary leading-tight">
                                 {t('star_assigned_audits_banner_title', 'Assigned Audit Verifications')}
                              </h3>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-field border border-light-gray text-[10.5px] font-black text-primary tabular-nums shadow-2xs">
                                 {assignedAudits.length} {assignedAudits.length === 1 ? t('star_lab_singular', 'Laboratory') : t('star_lab_plural', 'Laboratories')}
                              </span>
                           </div>
                           <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              {/* Status Pills */}
                              {assignedPendingCount > 0 && (
                                 <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 bg-light-yellow border border-yellow/40 px-2 py-0.5 rounded-md text-[10.5px]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-yellow" />
                                    <span>{assignedPendingCount} {t('star_status_pending', 'Pending')}</span>
                                 </span>
                              )}
                              {assignedCompletedCount > 0 && (
                                 <span className="inline-flex items-center gap-1.5 font-semibold text-green bg-light-green border border-green/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-green" />
                                    <span>{assignedCompletedCount} {t('star_status_completed', 'Completed')}</span>
                                 </span>
                              )}
                           </div>
                        </div>
                     </div>

                     <div className="flex items-center shrink-0 self-end sm:self-center">
                        <button
                           type="button"
                           onClick={() => navigate('/star/assigned-audits')}
                           className="inline-flex items-center justify-center gap-1.5 h-8.5 px-3 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white transition active:scale-95 cursor-pointer shadow-xs whitespace-nowrap"
                        >
                           <UserCheck size={13} />
                           <span>{t('star_view_assigned_audits_btn', 'View Assigned Audits')}</span>
                           <ChevronRight size={13} />
                        </button>
                     </div>
                  </div>
               )}
            </div>
         )}

         {/* 4-Stage Executive Roadmap Grid */}
         <div className="space-y-4">
            <div className="flex items-center justify-between">
               <h3 className="text-base md:text-lg font-bold text-primary flex items-center gap-2">
                  <Award size={20} className="text-primary" />
                  <span>{t('star_roadmap', 'Audit & Star Rating Roadmap')}</span>
               </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-7 relative">
               {stages.map((stage) => {
                  const Icon = stage.icon;
                  const isPassed = stage.status === 'COMPLETED';
                  const isActionRequired = stage.status === 'ACTION_REQUIRED';
                  const isStage1 = stage.stage_num === 1;
                  const isStage2 = stage.stage_num === 2;
                  const isStage3 = stage.stage_num === 3;
                  const latestActiveStageNum = hasRfacScViolation
                     ? 1
                     : isReAuditRevision && !isScPassed
                        ? 1
                        : isReAuditRevision && !isSelfAuditSubmitted
                           ? 2
                           : !isScPassed
                              ? 1
                              : !isSelfAuditSubmitted
                                 ? 2
                                 : !isStage3Verified
                                    ? 3
                                    : 4;
                  const isLatestActive = stage.stage_num === latestActiveStageNum && !isPassed;

                  return (
                     <div
                        key={stage.stage_num}
                        className={`relative rounded-2xl border p-6 flex flex-col justify-between transition-all duration-300 bg-white ${isPassed
                           ? 'border-green/40 shadow-xs'
                           : isActionRequired
                              ? isStage3
                                 ? 'border-orange/40 shadow-xs'
                                 : 'border-red/40 shadow-xs'
                              : isLatestActive
                                 ? 'border-primary shadow-md'
                                 : 'border-light-gray opacity-80'
                           }`}
                     >
                        {/* Animated Active Border Overlay - Only the Border Pulses */}
                        {isLatestActive && (
                           <div
                              className={`absolute -inset-[1px] rounded-2xl border-2 pointer-events-none animate-pulse z-10 ${
                                 isActionRequired
                                    ? isStage3
                                       ? 'border-orange ring-4 ring-orange/20'
                                       : 'border-red ring-4 ring-red/20'
                                    : 'border-primary ring-4 ring-primary/20'
                              }`}
                           />
                        )}

                        {/* Continuous Connecting Line to Next Card on Desktop (Centered between cards) */}
                        {stage.stage_num < 4 && (
                           <div className="hidden lg:flex items-center absolute -right-7 top-1/2 -translate-y-1/2 w-7 z-20 pointer-events-none">
                              {/* Full-width connecting line spanning across the gap */}
                              <div
                                 className={`w-full h-1 rounded-full transition-all duration-300 ${isPassed
                                    ? 'bg-green'
                                    : isLatestActive
                                       ? 'bg-gradient-to-r from-primary to-light-gray animate-pulse'
                                       : 'bg-light-gray'
                                    }`}
                              />
                              {/* Centered Junction Arrow (Minimized) */}
                              <div
                                 className={`absolute left-1/2 -translate-x-1/2 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white border shadow-2xs transition-all duration-300 ${isPassed
                                    ? 'border-green text-green'
                                    : isLatestActive
                                       ? 'border-primary text-primary'
                                       : 'border-light-gray text-secondary/40'
                                    }`}
                              >
                                 <ChevronRight
                                    size={10}
                                    className={
                                       isPassed || isLatestActive
                                          ? 'stroke-[2.5]'
                                          : 'stroke-2'
                                    }
                                 />
                              </div>
                           </div>
                        )}

                        <div className="space-y-4">
                           {/* Stage Number & Badge */}
                           <div className="flex items-center justify-between">
                              {/* Stage Number (No animation) */}
                              <span
                                 className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black shadow-xs transition-all ${isPassed
                                    ? 'bg-green text-white'
                                    : isActionRequired
                                       ? isStage3
                                          ? 'bg-orange text-white'
                                          : 'bg-red text-white'
                                       : isLatestActive
                                          ? 'bg-primary text-white'
                                          : 'bg-light-gray text-secondary'
                                    }`}
                              >
                                 0{stage.stage_num}
                              </span>

                              {/* Status Badge with Pulsing Live Dot */}
                              <span
                                 className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold transition-all ${isPassed
                                    ? 'bg-light-green text-green'
                                    : isActionRequired
                                       ? isStage3
                                          ? 'bg-light-orange text-orange border border-orange/30'
                                          : 'bg-light-red text-red-max border border-red/20'
                                       : isLatestActive
                                          ? 'bg-primary/10 text-primary ring-1 ring-primary/20'
                                          : 'bg-light-gray text-secondary'
                                    }`}
                              >
                                 {isLatestActive && (
                                    <span
                                       className={`h-1.5 w-1.5 rounded-full animate-ping ${
                                          isActionRequired
                                             ? isStage3
                                                ? 'bg-orange'
                                                : 'bg-red'
                                             : 'bg-primary'
                                       }`}
                                    />
                                 )}
                                 <span>{stage.badge}</span>
                              </span>
                           </div>

                           {/* Stage Icon & Title */}
                           <div className="space-y-2">
                              <div
                                 className={`inline-flex rounded-xl p-3 ${isPassed
                                    ? 'bg-green/10 text-green'
                                    : isActionRequired
                                       ? isStage3
                                          ? 'bg-light-orange text-orange'
                                          : 'bg-light-red text-red'
                                       : isLatestActive
                                          ? 'bg-primary/10 text-primary'
                                          : 'bg-light-gray/60 text-secondary'
                                    }`}
                              >
                                 <Icon size={22} />
                              </div>
                              <h4 className="text-base font-bold text-primary leading-snug">
                                 {stage.name}
                              </h4>
                              <p className="text-xs text-secondary leading-relaxed">
                                 {stage.desc}
                              </p>
                           </div>
                        </div>

                        {/* Stage Bottom Action Area */}
                        <div className="mt-6 border-t border-light-gray/60 pt-4 space-y-3">
                           {isStage1 ? (
                              <div className="space-y-2">
                                 <button
                                    onClick={() => navigate(`/star/safety-compliance/${selectedLab.lab_id}`)}
                                    className={`w-full flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition active:scale-95 cursor-pointer ${isPassed
                                       ? 'bg-green hover:bg-[#256629]'
                                       : hasRfacScViolation
                                          ? 'bg-red hover:bg-red-max shadow-xs'
                                          : 'bg-primary hover:bg-selected shadow-xs'
                                       }`}
                                 >
                                    <span>
                                       {isReAuditRevision && !isScPassed
                                          ? t('star_btn_revise_sc', 'Revise Safety Compliance')
                                          : isScPassed
                                             ? t('star_view_sc', 'View Safety Compliance')
                                             : t('star_start_sc', 'Safety Compliance Check')}
                                    </span>
                                    <ChevronRight size={15} />
                                 </button>
                              </div>
                           ) : isStage2 && (isScPassed || isReAuditRevision) ? (
                              <div className="space-y-2">
                                 <button
                                    onClick={() => {
                                       navigate(`/star/self-audit/${selectedLab.lab_id}`);
                                    }}
                                    className={`w-full flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition active:scale-95 cursor-pointer ${isSelfAuditSubmitted
                                       ? 'bg-green hover:bg-[#256629]'
                                       : 'bg-primary hover:bg-selected shadow-xs'
                                       }`}
                                 >
                                    <span>
                                       {isReAuditRevision && !isSelfAuditSubmitted
                                          ? t('star_btn_revise_sa', 'Revise Self-Audit')
                                          : isSelfAuditSubmitted
                                             ? t('star_view_self_audit', 'View Self-Audit')
                                             : t('star_start_self_audit', 'Start Self-Audit')}
                                    </span>
                                    <ChevronRight size={15} />
                                 </button>
                              </div>
                           ) : isStage3 ? (
                              isReAuditRevision ? (
                                 <div className="space-y-2">
                                    <button
                                       onClick={() => navigate(`/star/audit-verification/${selectedLab.lab_id}`)}
                                       className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-primary hover:bg-selected px-4 py-2.5 text-xs font-bold text-white transition active:scale-95 cursor-pointer shadow-xs"
                                    >
                                       <span>{t('star_btn_view_verification_findings', 'View Verification Findings')}</span>
                                       <ChevronRight size={15} />
                                    </button>
                                 </div>
                              ) : isSelfAuditSubmitted ? (
                                 isStage3Verified ? (
                                    <div className="space-y-2">
                                       <button
                                          onClick={() => navigate(`/star/audit-verification/${selectedLab.lab_id}`)}
                                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-green hover:bg-[#256629] px-4 py-2.5 text-xs font-bold text-white transition active:scale-95 cursor-pointer shadow-xs"
                                       >
                                          <span>{t('star_btn_view_verification_findings', 'View Verification Findings')}</span>
                                          <ChevronRight size={15} />
                                       </button>
                                    </div>
                                 ) : hasOpenOrUnverifiedRtps ? (
                                    <div className="space-y-2">
                                       <div className="flex items-start gap-2 text-[11px] font-medium text-amber-900 bg-light-yellow border border-yellow/40 p-2.5 rounded-xl leading-relaxed">
                                          <ShieldAlert size={14} className="shrink-0 text-yellow mt-0.5" />
                                          <span>
                                             {t(
                                                'star_stage_3_footer_rtp_pending',
                                                'To proceed to Audit Verification, all required Corrective Action Plans (RTPs) must be submitted and verified.'
                                             )}
                                          </span>
                                       </div>
                                       <button
                                          type="button"
                                          onClick={() => navigate(`/star/rtp/${selectedLab.lab_id}`)}
                                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-orange hover:bg-amber-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-orange/25 transition active:scale-95 cursor-pointer"
                                       >
                                          <span>{t('star_go_to_rtp', 'Go to Corrective Action Plan (RTP)')}</span>
                                          <ArrowRight size={14} />
                                       </button>
                                    </div>
                                 ) : (
                                    <div className="flex items-center gap-2 text-xs font-medium text-teal bg-light-teal/70 border border-teal/20 px-3 py-2 rounded-xl">
                                       <UserCheck size={15} className="shrink-0 text-teal" />
                                       <span className="truncate">
                                          {t('star_stage_3_footer_awaiting', 'Awaiting verification by auditor')}
                                       </span>
                                    </div>
                                 )
                              ) : (
                                 <div className="flex items-center gap-1.5 text-xs font-medium text-secondary py-2">
                                    <Lock size={14} className="shrink-0" />
                                    <span>{stage.footer}</span>
                                 </div>
                              )
                           ) : (
                              <div className="flex items-center gap-1.5 text-xs font-medium text-secondary py-2">
                                 <Lock size={14} className="shrink-0" />
                                 <span>{stage.footer}</span>
                              </div>
                           )}
                        </div>
                     </div>
                  );
               })}
            </div>
         </div>

         {/* Historical Past Cycle Archive Modal */}
         <StarPastCycleArchiveModal
            isOpen={isArchiveOpen}
            onClose={() => setIsArchiveOpen(false)}
            lab={selectedLab}
            historyData={historyData}
            loading={historyLoading}
         />
      </div>
   );
}
