import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   ArrowLeft,
   ArrowRight,
   ArrowUpRight,
   Award,
   Building2,
   CalendarDays,
   CheckCircle2,
   Clock,
   ChevronDown,
   ChevronRight,
   ChevronUp,
   ClipboardCheck,
   FileCheck,
   FileSpreadsheet,
   Loader2,
   Lock,
   Paperclip,
   Play,
   RotateCcw,
   ShieldAlert,
   UserCheck,
} from 'lucide-react';
import {
   getUserLabs,
   getCycleRtps,
   getMyAssignedAudits,
   getAuditHistory,
   initiateAuditCycle,
   parseEvidenceFile,
   resolveAssetUrl,
   type LabInfo,
   type AssignedAuditItem,
   type StarAuditHistoryItem,
} from '../../services/star';
import { getUser } from '../../services/auth.storage';
import StarMonitoringDashboard from './StarMonitoringDashboard';
import { formatDate as formatLocalizedDate } from '../../utils/dateUtils';
import { getApiErrorText, type ErrorText } from '../../utils/apiMessage';
import LoadError from '../../components/LoadError';
import StarHubBanner from './components/StarHubBanner';
import { useErrorPopup } from '../../hooks/useErrorPopup';

const CURRENT_TIMESTAMP = Date.now();

export default function StarHub() {
   const { t } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const navigate = useNavigate();
   const [searchParams, setSearchParams] = useSearchParams();

   const currentUser = getUser();
   const isMonitoringRole = currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'PTJ_ADMIN';
   const labIdParam = searchParams.get('lab_id');
   const yearParam = searchParams.get('year');
   const selectedCycleYear = yearParam ? parseInt(yearParam, 10) : undefined;

   const handleSelectCycleYear = (newYear?: number) => {
      setSearchParams((prev) => {
         const next = new URLSearchParams(prev);
         if (newYear) {
            next.set('year', String(newYear));
         } else {
            next.delete('year');
         }
         return next;
      });
   };

   const [labs, setLabs] = useState<LabInfo[]>([]);
   const [selectedLabId, setSelectedLabId] = useState<string>(labIdParam || '');
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);
   const [assignedAudits, setAssignedAudits] = useState<AssignedAuditItem[]>([]);

   const [rtpSummary, setRtpSummary] = useState<{
      total: number;
      open: number;
      completed: number;
      verified: number;
      sc_count: number;
      sc_open: number;
      sc_completed: number;
      sc_verified: number;
      sc_unverified: number;
      self_audit_count: number;
      self_audit_open: number;
   }>({
      total: 0,
      open: 0,
      completed: 0,
      verified: 0,
      sc_count: 0,
      sc_open: 0,
      sc_completed: 0,
      sc_verified: 0,
      sc_unverified: 0,
      self_audit_count: 0,
      self_audit_open: 0,
   });

   const [auditHistorySnapshots, setAuditHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [showReauditHistory, setShowReauditHistory] = useState(false);
   const [isCommitteeDecisionOpen, setIsCommitteeDecisionOpen] = useState(false);

   const currentYear = new Date().getFullYear();
   const [isInitiating, setIsInitiating] = useState(false);
   const [reloadKey, setReloadKey] = useState(0);

   // Clean up any stale localStorage simulation keys from earlier testing
   useEffect(() => {
      try {
         const keys = Object.keys(localStorage);
         for (const k of keys) {
            if (k.startsWith('star_initiated_')) {
               localStorage.removeItem(k);
            }
         }
      } catch {
         // ignore
      }
   }, []);

   useEffect(() => {
      let isMounted = true;
      Promise.all([
         getUserLabs(selectedCycleYear),
         getMyAssignedAudits().catch(() => ({ data: [] as AssignedAuditItem[] })),
      ])
         .then(([res, assignedRes]) => {
            if (!isMounted) return;
            setError(null);
            const labsList = Array.isArray(res?.data) ? res.data : [];
            setLabs(labsList);
            setAssignedAudits(Array.isArray(assignedRes?.data) ? assignedRes.data : []);
            if (labsList.length > 0) {
               if (labIdParam && labsList.some((l) => l.lab_id === labIdParam)) {
                  setSelectedLabId(labIdParam);
               } else if (!selectedLabId) {
                  setSelectedLabId(labsList[0].lab_id);
               }
            }
         })
         .catch((err: unknown) => {
            if (!isMounted) return;
            console.error('Failed to load STAR labs:', err);
            setError(getApiErrorText(err, 'star.hub.load_labs_failed'));
         })
         .finally(() => {
            if (isMounted) setLoading(false);
         });

      return () => {
         isMounted = false;
      };
   }, [labIdParam, selectedLabId, selectedCycleYear, reloadKey]);

   // Load RTP counts for the selected lab
   const refreshRtpSummary = useCallback(() => {
      if (selectedLabId) {
         const targetYear = selectedCycleYear || currentYear;
         getCycleRtps(selectedLabId, targetYear)
            .then((res) => {
               if (res.data) {
                  const rtps = res.data.rtps || [];
                  const scRtps = rtps.filter((r) => r.source === 'SAFETY_COMPLIANCE' || Boolean(r.sc_response_id));
                  const saRtps = rtps.filter((r) => r.source === 'SELF_AUDIT' || Boolean(r.audit_response_id));

                  const sc_open = scRtps.filter((r) => r.status === 'OPEN' && r.is_flagged_by_rfac).length;
                  const sc_completed = scRtps.filter((r) => r.status === 'COMPLETED').length;
                  const sc_verified = scRtps.filter((r) => r.status === 'VERIFIED').length;
                  const sc_unverified = scRtps.filter((r) => r.status !== 'VERIFIED').length;
                  const self_audit_open = saRtps.filter((r) => r.status === 'OPEN').length;

                  setRtpSummary({
                     total: res.data.summary?.total ?? rtps.length,
                     open: res.data.summary?.open ?? rtps.filter((r) => r.status === 'OPEN').length,
                     completed: res.data.summary?.completed ?? rtps.filter((r) => r.status === 'COMPLETED').length,
                     verified: res.data.summary?.verified ?? rtps.filter((r) => r.status === 'VERIFIED').length,
                     sc_count: scRtps.length,
                     sc_open,
                     sc_completed,
                     sc_verified,
                     sc_unverified,
                     self_audit_count: saRtps.length,
                     self_audit_open,
                  });
               }
            })
            .catch(() => { });
      }
   }, [selectedLabId, selectedCycleYear, currentYear]);

   useEffect(() => {
      refreshRtpSummary();
   }, [refreshRtpSummary]);

   // Load audit history snapshots for selected cycle (to display re-audit history)
   useEffect(() => {
      if (!selectedLabId) return;
      const targetYear = selectedCycleYear || currentYear;
      let isMounted = true;
      getAuditHistory(selectedLabId, targetYear)
         .then((res) => {
            if (isMounted) {
               setAuditHistorySnapshots(res.data?.snapshots || []);
            }
         })
         .catch(() => {
            if (isMounted) {
               setAuditHistorySnapshots([]);
            }
         });
      return () => {
         isMounted = false;
      };
   }, [selectedLabId, selectedCycleYear, currentYear]);

   const formatReauditDate = (dateStr?: string | null) => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      const datePart = formatLocalizedDate(d);
      const timePart = d.toLocaleTimeString('en-US', {
         hour: 'numeric',
         minute: '2-digit',
         hour12: true,
      });
      return `${datePart}, ${timePart}`;
   };

   const formatCommitteeDate = (dateStr?: string | null) => {
      if (!dateStr) return t('common.not_provided');
      return formatLocalizedDate(dateStr);
   };

   const formatCommitteeTimestamp = (dateStr?: string | null) => {
      if (!dateStr) return t('common.not_provided');
      const date = new Date(dateStr);
      return `${formatLocalizedDate(date)}, ${date.toLocaleTimeString('en-US', {
         hour: 'numeric',
         minute: '2-digit',
         hour12: true,
      })}`;
   };

   const selectedLab = labs.find((l) => l.lab_id === selectedLabId) || labs[0] || null;
   const availableCycles = useMemo(() => {
      if (selectedLab?.available_cycles && selectedLab.available_cycles.length > 0) {
         return selectedLab.available_cycles;
      }
      return [];
   }, [selectedLab?.available_cycles]);
   const currentAttemptNum = Number(selectedLab?.current_attempt || 1);
   const pastReaudits = useMemo(() => {
      return auditHistorySnapshots.filter(
         (s) => Boolean(s.reaudit_reason) && s.attempt < currentAttemptNum - 1
      );
   }, [auditHistorySnapshots, currentAttemptNum]);
   const currentStage = selectedLab?.current_stage || 'SAFETY_COMPLIANCE';
   const isReAuditRevision = Boolean(
      (currentStage === 'SAFETY_COMPLIANCE' || currentStage === 'SELF_AUDIT') &&
      ((selectedLab?.current_attempt && selectedLab.current_attempt > 1) || selectedLab?.reaudit_reason)
   );

   const isScSubmitted = Boolean(
      selectedLab?.is_sc_submitted !== undefined
         ? selectedLab.is_sc_submitted
         : (selectedLab?.sc_submitted_at || (selectedLab?.is_sc_pass && selectedLab?.sc_passed_at) || (currentStage !== 'SAFETY_COMPLIANCE' && (currentStage as string) !== 'NOT_STARTED'))
   );
   const isScPassed = rtpSummary.sc_unverified === 0 && Boolean(
      selectedLab?.is_sc_pass
   );
   const isScRtpPending = isScSubmitted && rtpSummary.sc_unverified > 0;
   const hasRfacScViolation = isScSubmitted && rtpSummary.sc_open > 0;

   const isSelfAuditSubmitted = Boolean(
      selectedLab?.is_self_audit_submitted ||
      currentStage === 'VERIFICATION_AUDIT' ||
      currentStage === 'COMMITTEE_DECISION'
   );

   const isStage3Verified = Boolean(
      currentStage === 'COMMITTEE_DECISION' ||
      (selectedLab?.is_verification_submitted && currentStage !== 'VERIFICATION_AUDIT' && currentStage !== 'SELF_AUDIT' && currentStage !== 'SAFETY_COMPLIANCE')
   );

   const hasOpenOrUnverifiedRtps = rtpSummary.total > 0 && rtpSummary.verified < rtpSummary.total;

   const isStage4Completed = Boolean(
      selectedLab?.committee_decision &&
      selectedLab?.completed_at
   );

   // 1st audit: lab has no past completed cycle with award decision
   const isFirstAudit = useMemo(() => {
      if (!selectedLab) return false;
      const hasAnyPastAward = availableCycles.some(
         (c) => c.completed_at && Boolean(c.committee_decision?.awarded_star)
      );
      return (
         !hasAnyPastAward &&
         !(selectedLab as any)?.expired_past_achievement &&
         !(selectedLab as any)?.latest_past_achievement
      );
   }, [selectedLab, availableCycles]);

   // Check if previous audit expired
   const isPreviousAuditExpired = useMemo(() => {
      if (!selectedLab) return false;
      if ((selectedLab as any)?.expired_past_achievement) return true;
      const completedWithDecision = availableCycles
         .filter((c) => c.completed_at && Boolean(c.committee_decision?.awarded_star))
         .sort((a, b) => b.cycle_year - a.cycle_year);
      if (completedWithDecision.length === 0) return false;
      const latestDecision = completedWithDecision[0].committee_decision;
      if (!latestDecision) return false;
      const validUntilStr = latestDecision.valid_until;
      if (!validUntilStr) return true;
      const d = new Date(validUntilStr);
      if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
         d.setHours(23, 59, 59, 999);
      }
      return d.getTime() < CURRENT_TIMESTAMP;
   }, [selectedLab, availableCycles]);

   // Check if current cycle is already started / initiated
   const isCurrentCycleStarted = Boolean(
      selectedLab?.audit_cycle_id &&
      (selectedLab.current_stage as string) !== 'NOT_STARTED'
   );

   const isInitiateEligible = isFirstAudit || isPreviousAuditExpired;
   const isInitiateAvailable = Boolean(isInitiateEligible && !isCurrentCycleStarted);

   const handleInitiateAudit = async () => {
      if (!selectedLab || !isInitiateAvailable || isInitiating) return;
      setIsInitiating(true);
      try {
         const targetYear = currentYear;
         await initiateAuditCycle(selectedLab.lab_id, targetYear);
         const labsRes = await getUserLabs(selectedCycleYear);
         setLabs(labsRes.data);
         if (selectedCycleYear && selectedCycleYear !== targetYear) {
            handleSelectCycleYear(targetYear);
         }
      } catch (err: any) {
         console.error('Failed to initiate audit cycle:', err);
         showActionError(err, 'common.request_failed', 'star.hub.initiate_failed');
      } finally {
         setIsInitiating(false);
      }
   };

   // Awarded Rating Card in blue banner
   const currentAward = isStage4Completed && selectedLab?.committee_decision ? selectedLab.committee_decision : null;
   const pastAwardDecision = useMemo(() => {
      if (currentAward) return null;
      const pastCycle = availableCycles.find(
         (c) => Boolean(c.committee_decision?.awarded_star)
      );
      return pastCycle?.committee_decision || null;
   }, [currentAward, availableCycles]);

   const displayAwardDecision = currentAward || pastAwardDecision;
   const displayStarRating =
      displayAwardDecision?.awarded_star ||
      (selectedLab as any)?.expired_past_achievement?.star_rating ||
      (selectedLab as any)?.latest_past_achievement?.star_rating;

   const isPastRating = useMemo(() => {
      if (!displayStarRating) return false;
      if (!isStage4Completed || !currentAward) return true;
      const validUntilStr = currentAward.valid_until;
      if (!validUntilStr) return false;
      const d = new Date(validUntilStr);
      if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
         d.setHours(23, 59, 59, 999);
      }
      return d.getTime() < CURRENT_TIMESTAMP;
   }, [displayStarRating, isStage4Completed, currentAward]);

   const getAssignedAuditStatus = (a: AssignedAuditItem): 'VERIFIED' | 'RE_AUDIT' | 'PENDING' => {
      if (a.verification_status) return a.verification_status;
      const isReAuditLocked = Boolean(
         (a.current_attempt || 1) > 1 &&
         !a.is_verification_ready &&
         a.current_stage !== 'VERIFICATION_AUDIT' &&
         a.current_stage !== 'COMMITTEE_DECISION' &&
         a.status !== 'SUBMITTED'
      );
      if (a.status === 'SUBMITTED') return 'VERIFIED';
      if (isReAuditLocked) return 'RE_AUDIT';
      return 'PENDING';
   };

   const assignedPendingCount = assignedAudits.filter((a) => getAssignedAuditStatus(a) === 'PENDING').length;
   const assignedVerifiedCount = assignedAudits.filter((a) => getAssignedAuditStatus(a) === 'VERIFIED').length;
   const assignedReauditCount = assignedAudits.filter((a) => getAssignedAuditStatus(a) === 'RE_AUDIT').length;

   const stages = [
      {
         stage_num: 1,
         name: t('star.stages.stage_1_name', 'Safety Compliance'),
         desc: t(
            'star.stages.stage_1_desc',
            'Zero-tolerance gatekeeper rule with 15 critical safety checks'
         ),
         status: isInitiateAvailable
            ? 'LOCKED'
            : isReAuditRevision && !isScSubmitted
               ? 'ACTION_REQUIRED'
               : isScPassed || isScSubmitted
                  ? 'COMPLETED'
                  : 'ACTIVE',
         icon: ShieldAlert,
         badge: isInitiateAvailable
            ? t('star.stages.locked', 'Locked')
            : isReAuditRevision && !isScSubmitted
               ? t('star.common.re_audit_required', 'Re-Audit Required')
               : hasRfacScViolation
                  ? rtpSummary.sc_open === 1
                     ? t('star.stages.stage_1_badge_rfac_action', { count: rtpSummary.sc_open, defaultValue: '1 Violation Flagged by RFaC' })
                     : t('star.stages.stage_1_badge_rfac_action_plural', { count: rtpSummary.sc_open, defaultValue: `${rtpSummary.sc_open} Violations Flagged by RFaC` })
                  : isScPassed || isScSubmitted
                     ? t('common.submitted', 'Submitted')
                     : t('star.stages.stage_1_badge', 'Action Required'),
         footer: isInitiateAvailable
            ? t('star.common.initiate_first_hint', 'Click Initiate New Audit above to begin')
            : isReAuditRevision && !isScSubmitted
               ? t('star.stages.stage_1_footer_reaudit', 'Verify zero open violations')
               : hasRfacScViolation
                  ? t('star.stages.stage_1_footer_rfac_action', 'RTP Required to restore compliance')
                  : isScPassed || isScSubmitted
                     ? t('star.stages.stage_1_footer_submitted', 'Safety Compliance check submitted')
                     : t('star.stages.stage_1_footer', 'Required to proceed'),
      },
      {
         stage_num: 2,
         name: t('star.stages.stage_2_name', '10-Element Self-Audit'),
         desc: t('star.stages.stage_2_desc', 'Comprehensive lab safety, operational governance & quality self-assessment'),
         status: isScRtpPending
            ? 'ACTION_REQUIRED'
            : !isScPassed
               ? 'LOCKED'
               : isSelfAuditSubmitted
                  ? 'COMPLETED'
                  : 'ACTIVE',
         icon: FileCheck,
         badge: isScRtpPending
            ? t('star.stages.stage_3_badge_rtp_pending', 'Corrective Actions Pending')
            : !isScPassed
               ? t('star.stages.locked', 'Locked')
               : isSelfAuditSubmitted
                  ? t('common.submitted', 'Submitted')
                  : t('star.stages.stage_1_badge', 'Action Required'),
         footer: isScRtpPending
            ? t(
               'star.stages.stage_2_footer_rtp_pending',
               'To proceed to Self-Audit, all required Corrective Action Plans (RTPs) must be submitted and verified.'
            )
            : !isScPassed
               ? t('star.stages.stage_2_footer', 'Complete Step 1 to unlock')
               : isSelfAuditSubmitted
                  ? t('star.stages.stage_2_footer_submitted', 'Self-Audit evaluation submitted')
                  : t('star.stages.stage_2_footer_unlocked', 'Unlocked - Ready for Audit'),
      },
      {
         stage_num: 3,
         name: t('star.stages.stage_3_name', 'Audit Verification'),
         desc: t('star.stages.stage_3_desc', 'Verify self-audit findings by auditor'),
         status: isStage3Verified
            ? 'COMPLETED'
            : !isSelfAuditSubmitted
               ? 'LOCKED'
               : hasOpenOrUnverifiedRtps
                  ? 'ACTION_REQUIRED'
                  : 'ACTIVE',
         icon: UserCheck,
         badge: isStage3Verified
            ? t('star.common.status_verified', 'Verified')
            : !isSelfAuditSubmitted
               ? t('star.stages.locked', 'Locked')
               : hasOpenOrUnverifiedRtps
                  ? t('star.stages.stage_3_badge_rtp_pending', 'Corrective Action Pending')
                  : t('star.stages.stage_3_badge_awaiting', 'Awaiting Auditor'),
         footer: isStage3Verified
            ? t('star.stages.stage_3_footer_verified', 'Audit verification completed')
            : !isSelfAuditSubmitted
               ? t('star.stages.stage_3_footer', 'Complete Step 2 to unlock')
               : hasOpenOrUnverifiedRtps
                  ? t(
                     'star.stages.stage_3_footer_rtp_pending',
                     'To proceed to Audit Verification, all required Corrective Action Plans (RTPs) must be submitted and verified.'
                  )
                  : t('star.stages.stage_3_footer_awaiting', 'Awaiting verification by auditor'),
      },
      {
         stage_num: 4,
         name: t('star.stages.stage_4_name', 'Committee Decision'),
         desc: t('star.stages.stage_4_desc', 'Final star rating decision'),
         status: !isStage3Verified ? 'LOCKED' : isStage4Completed ? 'COMPLETED' : 'ACTIVE',
         icon: Award,
         badge: !isStage3Verified
            ? t('star.stages.locked', 'Locked')
            : isStage4Completed
               ? t('star.stages.stage_4_badge_recorded', 'Decision Recorded')
               : t('star.stages.stage_4_badge_pending', 'Awaiting Committee Decision'),
         footer: !isStage3Verified
            ? t('star.stages.stage_4_footer', 'Complete Step 3 to unlock')
            : isStage4Completed
               ? t('star.hub.view_committee_decision', 'View Committee Decision')
               : t('star.stages.stage_4_footer_pending', 'Awaiting committee decision to be recorded'),
      },
   ];

   if (isMonitoringRole && !labIdParam) {
      return <StarMonitoringDashboard />;
   }

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-sm font-medium text-secondary">{t('common.loading_details') || 'Loading UM Lab STAR...'}</p>
         </div>
      );
   }

   if (error) {
      // the banner and back button need no data, so they stay above the error card
      return (
         <div className="flex flex-col gap-4 w-full">
            {isMonitoringRole && (
               <div className="flex items-center gap-3 bg-white border border-light-gray p-3.5 rounded-2xl shadow-xs">
                  <button
                     type="button"
                     onClick={() => {
                        setSearchParams((prev) => {
                           const next = new URLSearchParams(prev);
                           next.delete('lab_id');
                           next.delete('year');
                           return next;
                        });
                     }}
                     className="inline-flex items-center gap-2 rounded-xl bg-field hover:bg-light-gray text-primary px-3.5 py-2 text-xs font-bold transition active:scale-95 cursor-pointer border border-light-gray"
                  >
                     <ArrowLeft size={14} />
                     <span>{t('star.hub.back_to_monitoring', 'Back to STAR Dashboard')}</span>
                  </button>
               </div>
            )}
            <StarHubBanner />
            <LoadError
               message={error}
               onRetry={() => {
                  setLoading(true);
                  setReloadKey((k) => k + 1);
               }}
            />
         </div>
      );
   }

   if (labs.length === 0) {
      return (
         <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
            <Building2 size={48} className="mb-2 opacity-40 text-primary" />
            <p className="text-lg font-bold text-secondary">{t('star.hub.no_labs_title')}</p>
            <p className="text-sm font-medium text-secondary mt-1">{t('star.hub.no_labs_desc')}</p>
         </div>
      );
   }

   return (
      <div className="flex flex-col gap-4 w-full">
         {errorPopup}
         {/* Back to Monitoring Dashboard Button (Auditor / Super Admin view) */}
         {isMonitoringRole && (
            <div className="flex items-center justify-between gap-3 bg-white border border-light-gray p-3.5 rounded-2xl shadow-xs">
               <button
                  type="button"
                  onClick={() => {
                     setSearchParams((prev) => {
                        const next = new URLSearchParams(prev);
                        next.delete('lab_id');
                        next.delete('year');
                        return next;
                     });
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-field hover:bg-light-gray text-primary px-3.5 py-2 text-xs font-bold transition active:scale-95 cursor-pointer border border-light-gray"
               >
                  <ArrowLeft size={14} />
                  <span>{t('star.hub.back_to_monitoring', 'Back to STAR Dashboard')}</span>
               </button>

               <div className="flex items-center gap-2 text-xs text-secondary font-medium">
                  <span className="hidden sm:inline">{t('star.hub.auditor_mode')}:</span>
                  <span className="font-bold text-primary">{selectedLab?.lab_name}</span>
               </div>
            </div>
         )}

         {/* Top Corporate Banner Header */}
         <StarHubBanner
            actions={
               <>
                  {/* Multi-lab Selector (only shown when user has 2 or more labs) */}
                  {labs.length > 1 && (
                     <div className="flex min-w-[200px] flex-col gap-1 rounded-xl border border-white/15 bg-white/10 p-2 relative z-10">
                        <label className="text-[10.5px] font-semibold uppercase tracking-wider text-white/75">
                           {t('star.hub.select_lab', 'Select Laboratory')}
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
                           className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-primary shadow-xs outline-none cursor-pointer"
                        >
                           {labs.map((lab) => (
                              <option key={lab.lab_id} value={lab.lab_id}>
                                 {lab.lab_name}
                              </option>
                           ))}
                        </select>
                     </div>
                  )}

                  {/* Awarded / Past Rating Card */}
                  {displayStarRating && (
                     <button
                        type="button"
                        onClick={() => {
                           if (displayAwardDecision) {
                              setIsCommitteeDecisionOpen(true);
                           }
                        }}
                        className="bg-white/10 hover:bg-white/15 border border-white/20 rounded-xl px-4 py-2 flex flex-col items-center justify-center text-center transition-all active:scale-95 shrink-0 group cursor-pointer shadow-xs"
                        title={
                           isPastRating
                              ? t('star.hub.view_past_committee_decision', 'View Past Committee Decision')
                              : t('star.hub.view_committee_decision', 'View Committee Decision')
                        }
                     >
                        <span className="text-xs text-white font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 w-full">
                           <Award size={13} className="text-white shrink-0" />{' '}
                           {isPastRating
                              ? t('star.hub.past_rating_title', 'PAST RATING')
                              : t('star.hub.awarded_rating_title', 'AWARDED RATING')}
                        </span>
                        <div className="flex items-center justify-center gap-1 mt-0.5 w-full">
                           <span className="text-3xl font-black text-yellow leading-tight">
                              {Number(displayStarRating).toFixed(2)} ★
                           </span>
                           <ArrowUpRight
                              size={15}
                              className="text-white/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
                           />
                        </div>
                     </button>
                  )}
               </>
            }
         >
            {/* Bottom row: Integrated Lab Details */}
            {selectedLab && (
               <div className="border-t border-white/15 pt-3 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs md:text-[13px] text-white/90 relative z-10">
                  <div className="flex items-center gap-1.5 font-bold text-white bg-white/10 px-3 py-1 rounded-lg border border-white/10 shrink-0">
                     <Building2 size={14} className="text-yellow shrink-0" />
                     <span>{selectedLab.lab_name}</span>
                  </div>

                  {(selectedLab.faculty_name || selectedLab.faculty) && (
                     <div className="flex items-center gap-1">
                        <span className="font-medium text-white/70">{t('common.faculty', 'Faculty')}:</span>{' '}
                        <span className="font-semibold text-white">{selectedLab.faculty_name || selectedLab.faculty}</span>
                     </div>
                  )}

                  {(selectedLab.department_name || selectedLab.department) && (
                     <div className="flex items-center gap-1">
                        <span className="text-white/40 hidden sm:inline">•</span>
                        <span className="font-medium text-white/70">{t('common.department', 'Department')}:</span>{' '}
                        <span className="font-semibold text-white">{selectedLab.department_name || selectedLab.department}</span>
                     </div>
                  )}

                  {selectedLab.location && (
                     <div className="flex items-center gap-1">
                        <span className="text-white/40 hidden sm:inline">•</span>
                        <span className="font-medium text-white/70">{t('common.location', 'Location')}:</span>{' '}
                        <span className="font-semibold text-white">{selectedLab.location}</span>
                     </div>
                  )}
               </div>
            )}
         </StarHubBanner>

         {/* Assigned Audit Verifications Banner (for appointed cross-faculty auditors) */}
         {assignedAudits.length > 0 && (
            <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 sm:py-3.5 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/30">
               <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl bg-field border border-light-gray text-primary shadow-2xs">
                     <UserCheck size={18} />
                  </div>
                  <div className="space-y-1 min-w-0">
                     <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-primary leading-tight">
                           {t('star.auditor.assigned_audits_page_title', 'Assigned Audit Verifications')}
                        </h3>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-field border border-light-gray text-[10.5px] font-black text-primary tabular-nums shadow-2xs">
                           {assignedAudits.length} {assignedAudits.length === 1 ? t('common.laboratory', 'Laboratory') : t('star.hub.lab_plural', 'Laboratories')}
                        </span>
                     </div>
                     <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {/* Status Pills */}
                        {assignedPendingCount > 0 && (
                           <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 bg-light-yellow border border-yellow/40 px-2 py-0.5 rounded-md text-[10.5px]">
                              <span className="h-1.5 w-1.5 rounded-full bg-yellow" />
                              <span>{assignedPendingCount} {t('common.status_pending', 'Pending')}</span>
                           </span>
                        )}
                        {assignedVerifiedCount > 0 && (
                           <span className="inline-flex items-center gap-1.5 font-semibold text-teal bg-light-teal border border-teal/20 px-2 py-0.5 rounded-md text-[10.5px]">
                              <span className="h-1.5 w-1.5 rounded-full bg-teal" />
                              <span>{assignedVerifiedCount} {t('star.common.status_verified', 'Verified')}</span>
                           </span>
                        )}
                        {assignedReauditCount > 0 && (
                           <span className="inline-flex items-center gap-1.5 font-semibold text-orange bg-light-orange border border-orange/20 px-2 py-0.5 rounded-md text-[10.5px]">
                              <span className="h-1.5 w-1.5 rounded-full bg-orange" />
                              <span>{assignedReauditCount} {t('star.reaudit.in_progress_title', 'Re-Audit in progress')}</span>
                           </span>
                        )}
                     </div>
                  </div>
               </div>

               <div className="flex items-center shrink-0 self-end sm:self-center">
                  <button
                     type="button"
                     onClick={() => navigate('/star/assigned-audits')}
                     className="inline-flex items-center justify-center gap-1.5 h-8.5 px-3 rounded-xl bg-primary hover:bg-selected text-xs font-bold leading-none text-white transition active:scale-95 cursor-pointer shadow-xs whitespace-nowrap"
                  >
                     <UserCheck size={13} />
                     <span>{t('star.hub.view_assigned_audits_btn', 'View Assigned Audits')}</span>
                     <ChevronRight size={13} />
                  </button>
               </div>
            </div>
         )}

         {/* 4-Stage Executive Roadmap Grid */}
         <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
               <h3 className="text-base md:text-lg font-bold text-primary flex items-center gap-2">
                  <Award size={20} className="text-primary" />
                  <span>{t('star.hub.roadmap', 'Audit & Star Rating Roadmap')}</span>
               </h3>

               <div className="flex items-center gap-2.5 flex-wrap">
                  {/* Cycle Selector Dropdown */}
                  {(() => {
                     const availableYears = Array.from(
                        new Set([
                           ...availableCycles.map((c) => c.cycle_year),
                           ...(availableCycles.length > 0 ? [currentYear] : []),
                        ])
                     ).sort((a, b) => b - a);

                     if (availableYears.length <= 1) return null;

                     const cycleMap = new Map(
                        availableCycles.map((c) => [c.cycle_year, c])
                     );

                     const activeYear = selectedCycleYear || selectedLab?.cycle_year || currentYear;
                     const selectedC = cycleMap.get(activeYear);
                     const hasAward = Boolean(selectedC?.committee_decision?.awarded_star);
                     let isPastCycleSelected = false;
                     if (hasAward) {
                        const validUntilStr = selectedC?.committee_decision?.valid_until;
                        let isExpired = false;
                        if (validUntilStr) {
                           const d = new Date(validUntilStr);
                           if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
                              d.setHours(23, 59, 59, 999);
                           }
                           isExpired = d.getTime() < CURRENT_TIMESTAMP;
                        }
                        isPastCycleSelected = isExpired;
                     } else {
                        isPastCycleSelected = !(activeYear >= currentYear || !selectedC?.completed_at);
                     }

                     return (
                        <div
                           className={`relative inline-flex items-center h-9 rounded-xl shadow-2xs transition ${isPastCycleSelected
                              ? 'bg-amber-50/80 border border-amber-300 ring-2 ring-amber-400/20'
                              : 'bg-emerald-50/70 border border-emerald-300/90 hover:border-emerald-400 ring-2 ring-emerald-500/10'
                              }`}
                        >
                           <select
                              value={activeYear}
                              onChange={(e) => {
                                 const newYear = parseInt(e.target.value, 10);
                                 handleSelectCycleYear(newYear);
                              }}
                              className={`bg-transparent text-xs font-bold outline-none cursor-pointer appearance-none pl-3.5 pr-8 py-1.5 ${isPastCycleSelected ? 'text-amber-950' : 'text-emerald-950'
                                 }`}
                              title={t('star.common.select_audit_cycle')}
                           >
                              {availableYears.map((yr) => {
                                 const c = cycleMap.get(yr);
                                 const hasAward = Boolean(c?.committee_decision?.awarded_star);
                                 let label: string;
                                 if (hasAward) {
                                    const validUntilStr = c?.committee_decision?.valid_until;
                                    let isExpired = false;
                                    if (validUntilStr) {
                                       const d = new Date(validUntilStr);
                                       if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
                                          d.setHours(23, 59, 59, 999);
                                       }
                                       isExpired = d.getTime() < CURRENT_TIMESTAMP;
                                    }
                                    const starVal = Number(c!.committee_decision!.awarded_star).toFixed(2);
                                    label = !isExpired
                                       ? t('star.common.cycle_current_rating', { rating: starVal, year: yr })
                                       : t('star.common.cycle_past_rating', { rating: starVal, year: yr });
                                 } else {
                                    const isCycleActive = yr >= currentYear;
                                    const isStarted = yr === currentYear ? isCurrentCycleStarted : Boolean(c);
                                    label = isCycleActive
                                       ? (isStarted
                                          ? t('star.common.cycle_audit_in_progress', { year: yr })
                                          : t('star.common.cycle_audit_not_started', { year: yr }))
                                       : t('star.common.cycle_past_audit_incomplete', { year: yr });
                                 }
                                 return (
                                    <option key={yr} value={yr} className="bg-white text-primary">
                                       {label}
                                    </option>
                                 );
                              })}
                           </select>
                           <span
                              className={`absolute inset-y-0 right-2.5 flex items-center pointer-events-none transition-colors ${isPastCycleSelected ? 'text-amber-800' : 'text-emerald-800'
                                 }`}
                           >
                              <ChevronDown size={14} />
                           </span>
                        </div>
                     );
                  })()}

                  {/* Initiate New Audit Button */}
                  <button
                     type="button"
                     onClick={handleInitiateAudit}
                     disabled={!isInitiateAvailable || isInitiating}
                     title={
                        isInitiateAvailable
                           ? t('star.hub.initiate_audit_desc', 'Initiate new audit cycle for this laboratory')
                           : t('star.hub.initiate_audit_disabled', 'Audit cycle already initiated or in progress')
                     }
                     className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold transition active:scale-95 ${isInitiateAvailable
                        ? 'bg-primary hover:bg-selected text-white shadow-xs cursor-pointer'
                        : 'bg-slate-100 text-secondary/50 border border-slate-200 cursor-not-allowed shadow-none'
                        }`}
                  >
                     {isInitiating ? (
                        <Loader2 size={13} className="animate-spin text-white" />
                     ) : (
                        <Play
                           size={12}
                           className={isInitiateAvailable ? 'fill-white text-white' : 'fill-secondary/40 text-secondary/40'}
                        />
                     )}
                     <span>{t('star.hub.initiate_new_audit', 'Initiate New Audit')}</span>
                  </button>
               </div>
            </div>

            {/* Clean Ultra-Compact Re-Audit Banner */}
            {Boolean(selectedLab?.reaudit_reason && (selectedLab?.current_attempt || 1) > 1) && (
               <div className="rounded-xl border border-light-gray bg-white px-4 py-3 shadow-2xs transition-all text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                     <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap leading-relaxed">
                        <span className="flex h-5.5 w-5.5 items-center justify-center rounded-md bg-field text-secondary border border-light-gray shrink-0 shadow-2xs">
                           <RotateCcw size={11} className="stroke-[2.5]" />
                        </span>
                        <span className="font-bold text-primary whitespace-nowrap">
                           {t('star.reaudit.re_audit', 'Re-Audit')} #{(selectedLab?.current_attempt || 2) - 1}:
                        </span>
                        <span className="font-semibold text-primary break-words">
                           &ldquo;{selectedLab.reaudit_reason}&rdquo;
                        </span>
                        <span className="text-secondary font-normal whitespace-normal sm:whitespace-nowrap">
                           &mdash; {t('star.common.requested_by_prefix', 'requested by')}{' '}
                           <strong className="text-primary font-semibold">
                              {selectedLab.reaudit_requester_name || t('roles.super_admin', 'Super Admin')}
                           </strong>
                           {selectedLab.reaudit_requested_at && (
                              <>
                                 {' '}&middot;{' '}
                                 <span>{formatReauditDate(selectedLab.reaudit_requested_at)}</span>
                              </>
                           )}
                        </span>
                     </div>

                     {pastReaudits.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setShowReauditHistory(!showReauditHistory)}
                           className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-field hover:bg-slate-100 text-[11px] font-bold text-secondary hover:text-primary border border-light-gray transition shadow-2xs active:scale-95 cursor-pointer shrink-0 ml-auto whitespace-nowrap"
                        >
                           <span>
                              {showReauditHistory
                                 ? t('star.common.hide_history', 'Hide History')
                                 : t('star.common.view_history', 'View History')} ({pastReaudits.length})
                           </span>
                           {showReauditHistory ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                     )}
                  </div>

                  {/* Clean Collapsible Past History Line Items */}
                  {showReauditHistory && pastReaudits.length > 0 && (
                     <div className="mt-2.5 pt-2 border-t border-light-gray/60 space-y-1.5 text-[11.5px] animate-in fade-in duration-150">
                        {pastReaudits.map((snap) => (
                           <div
                              key={snap.history_id || snap.attempt}
                              className="flex flex-wrap items-center gap-1.5 text-secondary pl-1 leading-relaxed"
                           >
                              <span className="text-secondary font-bold">&bull;</span>
                              <span className="font-bold text-primary">
                                 {t('star.reaudit.re_audit', 'Re-Audit')} #{snap.attempt}:
                              </span>
                              <span className="font-medium text-primary">
                                 &ldquo;{snap.reaudit_reason}&rdquo;
                              </span>
                              <span className="font-normal text-secondary">
                                 &mdash; {t('star.common.requested_by_prefix', 'requested by')}{' '}
                                 <strong className="text-primary font-medium">
                                    {snap.submitter?.full_name || t('roles.super_admin', 'Super Admin')}
                                 </strong>
                                 {(snap.reaudit_requested_at || snap.submitted_at) && (
                                    <>
                                       {' '}&middot;{' '}
                                       <span>
                                          {formatReauditDate(snap.reaudit_requested_at || snap.submitted_at)}
                                       </span>
                                    </>
                                 )}
                              </span>
                           </div>
                        ))}
                     </div>
                  )}
               </div>
            )}

            {/* Cycle Corrective Action Plans (RTP) Banner */}
            {selectedLab && rtpSummary.total > 0 && (
               <div className="rounded-xl border border-light-gray bg-white px-4 py-3 sm:py-3.5 shadow-2xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-primary/30">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                     <div className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl bg-field border border-light-gray text-primary shadow-2xs">
                        <FileSpreadsheet size={18} />
                     </div>
                     <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                           <h4 className="text-sm font-bold text-primary leading-tight">
                              {t('star.rtp.banner_title', 'Corrective Action Plans (RTP)')}
                           </h4>
                           <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-field border border-light-gray text-[10.5px] font-black text-primary tabular-nums shadow-2xs">
                              {rtpSummary.total} {rtpSummary.total === 1 ? t('star.hub.plan_singular', 'Plan') : t('star.hub.plan_plural', 'Plans')}
                           </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                           {/* Status Pills */}
                           {rtpSummary.open > 0 && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-orange bg-light-orange border border-orange/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                 <span className="h-1.5 w-1.5 rounded-full bg-orange" />
                                 <span>{rtpSummary.open} {t('star.rtp.status_open', 'Open')}</span>
                              </span>
                           )}
                           {rtpSummary.completed > 0 && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-purple bg-light-purple border border-purple/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                 <span className="h-1.5 w-1.5 rounded-full bg-purple" />
                                 <span>{rtpSummary.completed} {t('common.submitted', 'Submitted')}</span>
                              </span>
                           )}
                           {rtpSummary.verified > 0 && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-green bg-light-green border border-green/25 px-2 py-0.5 rounded-md text-[10.5px]">
                                 <span className="h-1.5 w-1.5 rounded-full bg-green" />
                                 <span>{rtpSummary.verified} {t('star.common.status_verified', 'Verified')}</span>
                              </span>
                           )}
                        </div>
                     </div>
                  </div>

                  <div className="flex items-center shrink-0 self-end sm:self-center">
                     <button
                        type="button"
                        onClick={() =>
                           navigate(
                              `/star/rtp/${selectedLab.lab_id}${selectedCycleYear ? `?year=${selectedCycleYear}` : ''
                              }`
                           )
                        }
                        className="inline-flex items-center justify-center gap-1.5 h-8.5 px-3 rounded-xl bg-primary hover:bg-selected text-xs font-bold leading-none text-white transition active:scale-95 cursor-pointer shadow-xs whitespace-nowrap"
                     >
                        <FileSpreadsheet size={13} />
                        <span>{t('star.rtp.manage_all_btn', 'Manage RTPs')}</span>
                        <ChevronRight size={13} />
                     </button>
                  </div>
               </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-7 relative">
               {stages.map((stage) => {
                  const Icon = stage.icon;
                  const isPassed = stage.status === 'COMPLETED';
                  const isActionRequired = stage.status === 'ACTION_REQUIRED';
                  const isStage1 = stage.stage_num === 1;
                  const isStage2 = stage.stage_num === 2;
                  const isStage3 = stage.stage_num === 3;
                  const isStage4 = stage.stage_num === 4;
                  const isRfacScCard1 = isStage1 && hasRfacScViolation;
                  const isReauditCard1 = isStage1 && isReAuditRevision && !isScSubmitted;
                  const latestActiveStageNum = isScRtpPending
                     ? 2
                     : isReAuditRevision && !isScSubmitted
                        ? 1
                        : isReAuditRevision && !isSelfAuditSubmitted
                           ? 2
                           : !isScSubmitted
                              ? 1
                              : !isScPassed
                                 ? 2
                                 : !isSelfAuditSubmitted
                                    ? 2
                                    : !isStage3Verified
                                       ? 3
                                       : 4;
                  const isLatestActive = !isInitiateAvailable && stage.stage_num === latestActiveStageNum && !isPassed;

                  return (
                     <div
                        key={stage.stage_num}
                        className={`relative rounded-2xl border p-6 flex flex-col justify-between transition-all duration-300 bg-white ${isPassed
                           ? 'border-green/40 shadow-xs'
                           : isActionRequired
                              ? isStage2 || isStage3
                                 ? 'border-orange/40 shadow-xs'
                                 : isReauditCard1 || isRfacScCard1
                                    ? 'border-primary shadow-md'
                                    : 'border-red/40 shadow-xs'
                              : isLatestActive
                                 ? 'border-primary shadow-md'
                                 : 'border-light-gray opacity-80'
                           }`}
                     >
                        {/* Animated Active Border Overlay - Only the Border Pulses */}
                        {isLatestActive && (
                           <div
                              className={`absolute -inset-[1px] rounded-2xl border-2 pointer-events-none animate-pulse z-10 ${isActionRequired
                                 ? isStage2 || isStage3
                                    ? 'border-orange ring-4 ring-orange/20'
                                    : isReauditCard1 || isRfacScCard1
                                       ? 'border-primary ring-4 ring-primary/20'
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
                                       ? isStage2 || isStage3
                                          ? 'bg-orange text-white'
                                          : isReauditCard1 || isRfacScCard1
                                             ? 'bg-primary text-white'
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
                                 className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold transition-all ${isRfacScCard1
                                    ? 'bg-light-red text-red-max border border-red/20'
                                    : isReauditCard1
                                       ? 'bg-primary/10 text-primary border border-primary/20'
                                       : isPassed
                                          ? 'bg-light-green text-green'
                                          : isActionRequired
                                             ? isStage2 || isStage3
                                                ? 'bg-light-orange text-orange border border-orange/30'
                                                : 'bg-light-red text-red-max border border-red/20'
                                             : isLatestActive
                                                ? 'bg-primary/10 text-primary ring-1 ring-primary/20'
                                                : 'bg-light-gray text-secondary'
                                    }`}
                              >
                                 {isRfacScCard1 ? (
                                    <span className="h-1.5 w-1.5 rounded-full bg-red" />
                                 ) : isLatestActive && !(isStage2 && isScRtpPending) ? (
                                    <span
                                       className={`h-1.5 w-1.5 rounded-full animate-ping ${isReauditCard1
                                          ? 'bg-primary'
                                          : isActionRequired
                                             ? isStage2 || isStage3
                                                ? 'bg-orange'
                                                : 'bg-red'
                                             : 'bg-primary'
                                          }`}
                                    />
                                 ) : null}
                                 <span>{stage.badge}</span>
                              </span>
                           </div>

                           {/* Stage Icon & Title */}
                           <div className="space-y-2">
                              <div
                                 className={`inline-flex rounded-xl p-3 ${isPassed
                                    ? 'bg-green/10 text-green'
                                    : isActionRequired
                                       ? isStage2 || isStage3
                                          ? 'bg-light-orange text-orange'
                                          : isReauditCard1 || isRfacScCard1
                                             ? 'bg-primary/10 text-primary'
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
                                 {isInitiateAvailable ? (
                                    <button
                                       type="button"
                                       disabled
                                       className="w-full flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold leading-none bg-light-gray text-secondary/60 cursor-not-allowed border border-light-gray shadow-none"
                                       title={t('star.common.initiate_first_hint', 'Click Initiate New Audit above to begin')}
                                    >
                                       <Lock size={14} className="text-secondary/60" />
                                       <span>{t('star.common.start_sc', 'Safety Compliance Check')}</span>
                                    </button>
                                 ) : (
                                    <button
                                       onClick={() =>
                                          navigate(
                                             `/star/safety-compliance/${selectedLab.lab_id}${selectedCycleYear ? `?year=${selectedCycleYear}` : ''
                                             }`
                                          )
                                       }
                                       className={`w-full flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold leading-none text-white transition active:scale-95 cursor-pointer ${isReAuditRevision && !isScSubmitted
                                          ? 'bg-primary hover:bg-selected shadow-xs'
                                          : isPassed || isScSubmitted
                                             ? 'bg-green hover:bg-[#256629]'
                                             : 'bg-primary hover:bg-selected shadow-xs'
                                          }`}
                                    >
                                       <span>
                                          {isReAuditRevision && !isScSubmitted
                                             ? t('star.hub.btn_revise_sc', 'Revise Safety Compliance')
                                             : isScPassed || isScSubmitted
                                                ? t('star.hub.view_sc', 'View Safety Compliance')
                                                : t('star.common.start_sc', 'Safety Compliance Check')}
                                       </span>
                                       <ChevronRight size={15} />
                                    </button>
                                 )}
                              </div>
                           ) : isStage2 && isScRtpPending ? (
                              <div className="space-y-2">
                                 <div className="flex items-start gap-2 text-[11px] font-medium text-amber-900 bg-light-yellow border border-yellow/40 p-2.5 rounded-xl leading-relaxed">
                                    <ShieldAlert size={14} className="shrink-0 text-yellow mt-0.5" />
                                    <span>
                                       {t(
                                          'star.stages.stage_2_footer_rtp_pending',
                                          'To proceed to Self-Audit, all required Corrective Action Plans (RTPs) must be submitted and verified.'
                                       )}
                                    </span>
                                 </div>
                                 <button
                                    type="button"
                                    onClick={() =>
                                       navigate(
                                          `/star/rtp/${selectedLab.lab_id}${selectedCycleYear ? `?year=${selectedCycleYear}` : ''
                                          }`
                                       )
                                    }
                                    className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-orange hover:bg-amber-600 px-3 py-2 text-xs font-bold leading-none text-white shadow-md shadow-orange/25 transition active:scale-95 cursor-pointer"
                                 >
                                    <span>{t('star.common.go_to_rtp', 'Go to Corrective Action Plan (RTP)')}</span>
                                    <ArrowRight size={13} />
                                 </button>
                              </div>
                           ) : isStage2 && isScPassed ? (
                              <div className="space-y-2">
                                 <button
                                    onClick={() => {
                                       navigate(
                                          `/star/self-audit/${selectedLab.lab_id}${selectedCycleYear ? `?year=${selectedCycleYear}` : ''
                                          }`
                                       );
                                    }}
                                    className={`w-full flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold leading-none text-white transition active:scale-95 cursor-pointer ${isSelfAuditSubmitted
                                       ? 'bg-green hover:bg-[#256629]'
                                       : 'bg-primary hover:bg-selected shadow-xs'
                                       }`}
                                 >
                                    <span>
                                       {isReAuditRevision && !isSelfAuditSubmitted
                                          ? t('star.hub.btn_revise_sa', 'Revise Self-Audit')
                                          : isSelfAuditSubmitted
                                             ? t('star.hub.view_self_audit', 'View Self-Audit')
                                             : t('star.hub.start_self_audit', 'Start Self-Audit')}
                                    </span>
                                    <ChevronRight size={15} />
                                 </button>
                              </div>
                           ) : isStage4 ? (
                              isStage4Completed ? (
                                 <button
                                    type="button"
                                    onClick={() => setIsCommitteeDecisionOpen(true)}
                                    className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-green hover:bg-[#256629] px-4 py-2.5 text-xs font-bold leading-none text-white transition active:scale-95 cursor-pointer shadow-xs"
                                 >
                                    <span>{t('star.hub.view_committee_decision', 'View Committee Decision')}</span>
                                    <ChevronRight size={15} />
                                 </button>
                              ) : (
                                 <div className="flex items-center gap-1.5 text-xs font-medium text-secondary py-2">
                                    <Lock size={14} className="shrink-0" />
                                    <span>{stage.footer}</span>
                                 </div>
                              )
                           ) : isStage3 ? (
                              isSelfAuditSubmitted ? (
                                 isStage3Verified ? (
                                    <div className="space-y-2">
                                       <button
                                          onClick={() =>
                                             navigate(
                                                `/star/audit-verification/${selectedLab.lab_id}${selectedCycleYear ? `?year=${selectedCycleYear}` : ''
                                                }`
                                             )
                                          }
                                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-green hover:bg-[#256629] px-4 py-2.5 text-xs font-bold leading-none text-white transition active:scale-95 cursor-pointer shadow-xs"
                                       >
                                          <span>{t('star.common.view_verification_findings', 'View Verification Findings')}</span>
                                          <ChevronRight size={15} />
                                       </button>
                                    </div>
                                 ) : hasOpenOrUnverifiedRtps ? (
                                    <div className="space-y-2">
                                       <div className="flex items-start gap-2 text-[11px] font-medium text-amber-900 bg-light-yellow border border-yellow/40 p-2.5 rounded-xl leading-relaxed">
                                          <ShieldAlert size={14} className="shrink-0 text-yellow mt-0.5" />
                                          <span>
                                             {t(
                                                'star.stages.stage_3_footer_rtp_pending',
                                                'To proceed to Audit Verification, all required Corrective Action Plans (RTPs) must be submitted and verified.'
                                             )}
                                          </span>
                                       </div>
                                       <button
                                          type="button"
                                          onClick={() =>
                                             navigate(
                                                `/star/rtp/${selectedLab.lab_id}${selectedCycleYear ? `?year=${selectedCycleYear}` : ''
                                                }`
                                             )
                                          }
                                          className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-orange hover:bg-amber-600 px-3 py-2 text-xs font-bold leading-none text-white shadow-md shadow-orange/25 transition active:scale-95 cursor-pointer"
                                       >
                                          <span>{t('star.common.go_to_rtp', 'Go to Corrective Action Plan (RTP)')}</span>
                                          <ArrowRight size={14} />
                                       </button>
                                    </div>
                                 ) : (
                                    <div className="flex items-center gap-1.5 text-xs font-medium text-secondary py-2">
                                       <Lock size={14} className="shrink-0" />
                                       <span>
                                          {t('star.stages.stage_3_footer_awaiting', 'Awaiting verification by auditor')}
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

         {isCommitteeDecisionOpen && (selectedLab?.committee_decision || displayAwardDecision) && (() => {
            const decisionToShow = (selectedLab?.committee_decision || displayAwardDecision) as any;
            const validUntilStr = decisionToShow?.valid_until;
            let isDecisionExpired = false;
            if (validUntilStr) {
               const d = new Date(validUntilStr);
               if (typeof validUntilStr === 'string' && validUntilStr.length === 10) {
                  d.setHours(23, 59, 59, 999);
               }
               isDecisionExpired = d.getTime() < Date.now();
            }

            return (
               <div
                  className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
                  onClick={() => setIsCommitteeDecisionOpen(false)}
               >
                  <div
                     className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-light-gray bg-white shadow-2xl"
                     role="dialog"
                     aria-modal="true"
                     onClick={(event) => event.stopPropagation()}
                  >
                     <div className="flex shrink-0 items-center gap-3 border-b border-light-gray bg-field p-4 sm:p-5">
                        <div className="flex items-center gap-3">
                           <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
                              <CheckCircle2 size={15} />
                           </div>
                           <div className="flex items-center gap-2.5">
                              <h2 className="text-xl font-bold text-primary">{t('star.stages.stage_4_name')}</h2>
                              {isDecisionExpired ? (
                                 <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-red/20 bg-light-red text-red whitespace-nowrap">
                                    {t('common.status_expired')}
                                 </span>
                              ) : (
                                 <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-green/20 bg-light-green text-green whitespace-nowrap">
                                    {t('common.active')}
                                 </span>
                              )}
                           </div>
                        </div>
                     </div>

                     <div className="thin-scrollbar flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                        <div className="flex flex-col gap-4 rounded-xl border border-primary/15 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                           <div>
                              <p className="text-xs font-semibold text-secondary">{t('star.common.final_awarded_rating')}</p>
                              <p className="mt-0.5 text-3xl font-extrabold leading-tight text-primary">
                                 {Number(decisionToShow.awarded_star).toFixed(2)}{' '}
                                 <span className="text-3xl text-yellow">★</span>
                              </p>
                           </div>
                           <div className="rounded-lg border border-light-gray bg-white px-4 py-3 sm:min-w-[290px]">
                              <p className="text-xs font-semibold text-secondary">{t('star.common.award_validity')}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                                 <span className="font-bold text-primary">
                                    {formatCommitteeDate(decisionToShow.valid_from)}
                                 </span>
                                 <span className="text-secondary">{t('star.common.to_connector')}</span>
                                 <span className="font-bold text-primary">
                                    {formatCommitteeDate(decisionToShow.valid_until)}
                                 </span>
                              </div>
                           </div>
                        </div>

                        <div className="grid items-stretch gap-4 md:grid-cols-2">
                           <div className="rounded-xl border border-light-gray bg-slate-50 p-4">
                              <h3 className="flex items-center gap-2 border-b border-light-gray pb-2.5 text-base font-bold text-primary">
                                 <ClipboardCheck size={17} className="text-primary" />
                                 {t('star.committee.decision_summary')}
                              </h3>
                              <div className="mt-3 space-y-3">
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('star.common.decision')}</span>
                                    <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-green/20 bg-light-green text-green whitespace-nowrap w-fit">
                                       {decisionToShow.decision === 'AWARD_AS_PROPOSED'
                                          ? 'Award As Proposed'
                                          : 'Change Star Rating'}
                                    </span>
                                 </div>
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('star.common.proposed_star_rating')}</span>
                                    <span className="block text-sm font-bold text-primary">
                                       {decisionToShow.proposed_star ? `${Number(decisionToShow.proposed_star).toFixed(2)} ★` : '—'}
                                    </span>
                                 </div>
                                 {decisionToShow.decision === 'CHANGE_STAR_RATING' && (
                                    <div className="space-y-1 border-t border-light-gray pt-3">
                                       <span className="block text-xs font-semibold text-secondary">{t('star.common.final_awarded_rating')}</span>
                                       <span className="block text-sm font-bold text-primary">
                                          {Number(decisionToShow.awarded_star).toFixed(2)} ★
                                       </span>
                                    </div>
                                 )}
                              </div>
                           </div>

                           <div className="rounded-xl border border-light-gray bg-slate-50 p-4">
                              <h3 className="flex items-center gap-2 border-b border-light-gray pb-2.5 text-base font-bold text-primary">
                                 <CalendarDays size={17} className="text-primary" />
                                 {t('star.committee.meeting_details')}
                              </h3>
                              <div className="mt-3 space-y-3">
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('star.common.meeting_date')}</span>
                                    <span className="block text-sm font-bold text-primary">
                                       {formatCommitteeDate(decisionToShow.meeting_date)}
                                    </span>
                                 </div>
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('star.common.meeting_minutes')}</span>
                                    {(() => {
                                       const minutes = parseEvidenceFile(decisionToShow.meeting_minutes);
                                       if (!minutes?.url) {
                                          return <span className="block text-xs font-medium text-secondary/40">—</span>;
                                       }
                                       return (
                                          <a
                                             href={resolveAssetUrl(minutes.url)}
                                             target="_blank"
                                             rel="noreferrer"
                                             className="inline-flex max-w-full items-center gap-1 text-sm font-bold text-primary underline hover:text-selected"
                                             title={minutes.name}
                                          >
                                             <Paperclip size={13} className="shrink-0" />
                                             <span className="truncate">{minutes.name}</span>
                                          </a>
                                       );
                                    })()}
                                 </div>
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('common.remark')}</span>
                                    {decisionToShow.remarks?.trim() ? (
                                       <span className="block whitespace-pre-wrap text-sm font-medium leading-relaxed text-primary">
                                          {decisionToShow.remarks.trim()}
                                       </span>
                                    ) : (
                                       <span className="block text-xs font-medium text-secondary/40">
                                          —
                                       </span>
                                    )}
                                 </div>
                              </div>
                           </div>

                           <div className="rounded-xl border border-light-gray bg-slate-50 p-4 md:col-span-2">
                              <h3 className="flex items-center gap-2 border-b border-light-gray pb-2.5 text-base font-bold text-primary">
                                 <Clock size={17} className="text-primary" />
                                 {t('star.committee.audit_trail')}
                              </h3>
                              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('star.common.recorded_by')}</span>
                                    <span className="block text-sm font-bold text-primary">
                                       {decisionToShow.recorder?.full_name || t('common.not_provided')}{' '}
                                       {decisionToShow.recorder?.email && (
                                          <span className="text-xs font-normal text-secondary">
                                             ({decisionToShow.recorder.email})
                                          </span>
                                       )}
                                    </span>
                                 </div>
                                 <div className="space-y-1">
                                    <span className="block text-xs font-semibold text-secondary">{t('star.common.recorded_at')}</span>
                                    <span className="block text-sm font-bold text-primary">
                                       {formatCommitteeTimestamp(decisionToShow.recorded_at)}
                                    </span>
                                 </div>
                              </div>
                           </div>
                        </div>
                     </div>

                     <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-light-gray bg-field p-4 sm:p-5">
                        <button
                           type="button"
                           onClick={() => setIsCommitteeDecisionOpen(false)}
                           className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-selected active:scale-95"
                        >
                           {t('common.close')}
                        </button>
                     </div>
                  </div>
               </div>
            );
         })()}
      </div>
   );
}
