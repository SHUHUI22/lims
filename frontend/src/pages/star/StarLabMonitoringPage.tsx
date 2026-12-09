import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import {
   Award,
   Building2,
   Calculator,
   Check,
   CheckCircle2,
   CalendarDays,
   ClipboardCheck,
   ChevronDown,
   ChevronLeft,
   ChevronUp,
   Clock,
   ExternalLink,
   Eye,
   FileCheck,
   FileClock,
   FileSpreadsheet,
   FileUp,
   Inbox,
   Loader2,
   Lock,
   MessageSquare,
   Paperclip,
   RotateCcw,
   Search,
   ShieldAlert,
   ShieldCheck,
   Star,
   UserCheck,
   ArrowRight,
   X,
} from 'lucide-react';
import {
   getSafetyComplianceOverview,
   getSelfAuditOverview,
   getVerificationAuditOverview,
   getAuditHistory,
   requestReaudit,
   recordCommitteeDecision,
   uploadEvidenceFile,
   saveSafetyComplianceDraft,
   resolveAssetUrl,
   parseEvidenceFile,
   type SafetyComplianceOverviewResponse,
   type SelfAuditOverviewResponse,
   type VerificationAuditOverviewResponse,
   type StarScItem,
   type VerificationAuditInfo,
   type StarAuditHistoryItem,
} from '../../services/star';
import RtpManagement from './components/RtpManagement';
import RtpModal from './components/RtpModal';
import { SelfAuditScoreModal } from './components/SelfAuditScoreModal';
import { AssignAuditorModal } from './components/AssignAuditorModal';
import { VerificationAuditTable } from './components/VerificationAuditTable';
import { VerificationAuditHistoryModal } from './components/VerificationAuditHistoryModal';
import ConfirmModal from '../../components/ConfirmModal';
import { getUser } from '../../services/auth.storage';
import RequestReauditModal from './components/RequestReauditModal';
import { formatDate as formatLocalizedDate, formatDatetime } from '../../utils/dateUtils';
import { getApiErrorText, type ErrorText } from '../../utils/apiMessage';
import LoadError from '../../components/LoadError';
import { useErrorPopup } from '../../hooks/useErrorPopup';

type ActiveTab = 'SAFETY_COMPLIANCE' | 'SELF_AUDIT' | 'VERIFICATION_AUDIT' | 'COMMITTEE_DECISION' | 'RTP';

export default function StarLabMonitoringPage() {
   const { t, i18n } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const { labId } = useParams<{ labId: string }>();
   const navigate = useNavigate();
   const [searchParams, setSearchParams] = useSearchParams();

   const [data, setData] = useState<SafetyComplianceOverviewResponse | null>(null);
   const [historySnapshots, setHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [selectedAttempt, setSelectedAttempt] = useState<number | 'CURRENT'>('CURRENT');
   const [loading, setLoading] = useState(true);
   const [errorMsg, setErrorMsg] = useState<ErrorText | null>(null);
   const [reloadKey, setReloadKey] = useState(0);

   const currentUser = getUser();
   const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
   const [isReauditModalOpen, setIsReauditModalOpen] = useState(false);
   const [isReauditSubmitting, setIsReauditSubmitting] = useState(false);
   const [committeeDecision, setCommitteeDecision] = useState<'AWARD_AS_PROPOSED' | 'CHANGE_STAR_RATING'>('AWARD_AS_PROPOSED');
   const [committeeAwardedStar, setCommitteeAwardedStar] = useState('');
   const [committeeMeetingDate, setCommitteeMeetingDate] = useState('');
   const [committeeMinutes, setCommitteeMinutes] = useState('');
   const [committeeMinutesFile, setCommitteeMinutesFile] = useState<File | null>(null);
   const [committeeMinutesMode, setCommitteeMinutesMode] = useState<'FILE' | 'URL'>('FILE');
   const [committeeRemarks, setCommitteeRemarks] = useState('');
   const [committeeSubmitting, setCommitteeSubmitting] = useState(false);
   const [isCommitteeConfirmOpen, setIsCommitteeConfirmOpen] = useState(false);
   const [showRoadmapReauditHistory, setShowRoadmapReauditHistory] = useState(false);

   const tabQuery = searchParams.get('tab') as ActiveTab | null;
   const validTabs: ActiveTab[] = ['SAFETY_COMPLIANCE', 'SELF_AUDIT', 'VERIFICATION_AUDIT', 'COMMITTEE_DECISION', 'RTP'];
   const [activeTab, setActiveTab] = useState<ActiveTab>(
      tabQuery && validTabs.includes(tabQuery) ? tabQuery : 'SAFETY_COMPLIANCE'
   );

   const yearQuery = searchParams.get('year');
   const selectedYear = yearQuery ? parseInt(yearQuery, 10) : undefined;

   const handleYearChange = (newYear: number) => {
      setSelectedAttempt('CURRENT');
      setSearchParams((prev) => {
         const next = new URLSearchParams(prev);
         next.set('year', newYear.toString());
         return next;
      });
   };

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

   useEffect(() => {
      if (tabQuery && validTabs.includes(tabQuery)) {
         setActiveTab(tabQuery);
      }
   }, [tabQuery]);

   // Self-Audit inspection state
   const [selfAuditData, setSelfAuditData] = useState<SelfAuditOverviewResponse | null>(null);
   const [selfAuditLoading, setSelfAuditLoading] = useState(false);
   const [selfAuditSelectedElement, setSelfAuditSelectedElement] = useState<string>('ALL');
   const [selfAuditResponseFilter, setSelfAuditResponseFilter] = useState<'ALL' | 'DISCREPANCIES' | 'NO' | 'YES' | 'N/A'>('ALL');
   const [selfAuditSearchQuery, setSelfAuditSearchQuery] = useState('');
   const [isScoreModalOpen, setIsScoreModalOpen] = useState(false);

   // Verification-Audit inspection state
   const [verificationAuditData, setVerificationAuditData] = useState<VerificationAuditOverviewResponse | null>(null);
   const [verificationAuditLoading, setVerificationAuditLoading] = useState(false);
   const [selfAuditError, setSelfAuditError] = useState<ErrorText | null>(null);
   const [verificationAuditError, setVerificationAuditError] = useState<ErrorText | null>(null);
   const [tabReloadKey, setTabReloadKey] = useState(0);

   // RTP inspection modal state
   const [selectedRtp, setSelectedRtp] = useState<any | null>(null);
   const [rtpModalOpen, setRtpModalOpen] = useState(false);
   const [flaggingId, setFlaggingId] = useState<string | null>(null);

   // Flagging / Clearing confirmation modal state
   const [itemToFlag, setItemToFlag] = useState<StarScItem | null>(null);
   const [itemToClear, setItemToClear] = useState<StarScItem | null>(null);

   // Cross-PTj Auditor assignment modal state
   const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
   const [isVerificationHistoryModalOpen, setIsVerificationHistoryModalOpen] = useState(false);

   useEffect(() => {
      if (!labId) {
         navigate('/star');
         return;
      }

      const loadOverview = async () => {
         try {
            setLoading(true);
            setErrorMsg(null);
            const [res, historyRes] = await Promise.all([
               getSafetyComplianceOverview(labId, selectedYear),
               getAuditHistory(labId, selectedYear).catch(() => ({ data: { current_attempt: 1, snapshots: [] } })),
            ]);
            setData(res.data);
            setHistorySnapshots(historyRes.data?.snapshots || []);
         } catch (err: any) {
            console.error('Failed to load lab monitoring dossier:', err);
            // drop the previous cycle's data so it is not shown as if it were this one
            setData(null);
            setErrorMsg(getApiErrorText(err, 'star.monitoring.load_lab_failed'));
         } finally {
            setLoading(false);
         }
      };

      void loadOverview();
   }, [labId, selectedYear, navigate, reloadKey]);

   const reloadData = async () => {
      if (!labId) return;
      try {
         const [res, historyRes] = await Promise.all([
            getSafetyComplianceOverview(labId, selectedYear),
            getAuditHistory(labId, selectedYear).catch(() => ({ data: { current_attempt: 1, snapshots: [] } })),
         ]);
         setData(res.data);
         setHistorySnapshots(historyRes.data?.snapshots || []);
         if (activeTab === 'SELF_AUDIT' || activeTab === 'VERIFICATION_AUDIT') {
            const saRes = await getSelfAuditOverview(labId, selectedYear);
            setSelfAuditData(saRes.data);
         }
         if (activeTab === 'VERIFICATION_AUDIT') {
            const vaRes = await getVerificationAuditOverview(labId, selectedYear);
            setVerificationAuditData(vaRes.data);
         }
      } catch (err) {
         console.error('Failed to refresh data:', err);
      }
   };

   const handleAuditorAssigned = (va: VerificationAuditInfo | null) => {
      if (data) {
         setData({
            ...data,
            verification_audit: va,
         });
      }
      if (selfAuditData) {
         setSelfAuditData({
            ...selfAuditData,
            verification_audit: va,
         });
      }
      void reloadData();
   };

   // Load Self-Audit and Verification-Audit overviews
   useEffect(() => {
      if (!labId) return;

      const loadSelfAudit = async () => {
         try {
            setSelfAuditLoading(true);
            setSelfAuditError(null);
            const res = await getSelfAuditOverview(labId, selectedYear);
            setSelfAuditData(res.data);
         } catch (err) {
            setSelfAuditData(null);
            setSelfAuditError(getApiErrorText(err, 'star.self_audit.load_failed'));
         } finally {
            setSelfAuditLoading(false);
         }
      };

      const loadVerificationAudit = async () => {
         try {
            setVerificationAuditLoading(true);
            setVerificationAuditError(null);
            const res = await getVerificationAuditOverview(labId, selectedYear);
            setVerificationAuditData(res.data);
         } catch (err) {
            setVerificationAuditData(null);
            setVerificationAuditError(getApiErrorText(err, 'star.verification.load_failed'));
         } finally {
            setVerificationAuditLoading(false);
         }
      };

      if (activeTab === 'SELF_AUDIT') {
         void loadSelfAudit();
      } else if (activeTab === 'VERIFICATION_AUDIT' || activeTab === 'COMMITTEE_DECISION') {
         void loadSelfAudit();
         void loadVerificationAudit();
      }
   }, [labId, activeTab, selectedYear, tabReloadKey]);

   const proposedCommitteeStar = Number(verificationAuditData?.verification_audit?.star_rating || 0);
   const finalCommitteeStar = committeeDecision === 'AWARD_AS_PROPOSED'
      ? proposedCommitteeStar
      : Number(committeeAwardedStar);
   const committeeValidUntil = useMemo(() => {
      if (!committeeMeetingDate) return '';
      const [year, month, day] = committeeMeetingDate.split('-').map(Number);
      const date = new Date(Date.UTC(year + 2, month - 1, day));
      if (date.getUTCMonth() !== month - 1) {
         return new Date(Date.UTC(year + 2, month, 0)).toISOString().slice(0, 10);
      }
      return date.toISOString().slice(0, 10);
   }, [committeeMeetingDate]);

   const formatCommitteeDate = (date: string) => {
      if (!date) return '—';
      const parsed = new Date(`${date}T00:00:00`);
      return Number.isNaN(parsed.getTime()) ? '—' : formatLocalizedDate(parsed);
   };

   const currentYear = new Date().getFullYear();
   const availableCycles = useMemo(() => {
      const list = [...(data?.available_cycles || [])];
      if (list.length > 0 && !list.some((c) => c.cycle_year === currentYear)) {
         list.unshift({
            cycle_year: currentYear,
            completed_at: null,
            current_stage: 'NOT_STARTED' as any,
            committee_decision: null,
         });
      }
      return list;
   }, [data?.available_cycles, currentYear]);

   const isArchivedCycle = Boolean(
      data?.cycle?.completed_at ||
      (data?.cycle?.cycle_year && data.cycle.cycle_year < currentYear)
   );

   const openCommitteeMinutesFile = (file: File) => {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank');
   };

   const committeeMinutesUrlError = committeeMinutesMode === 'URL' && committeeMinutes.trim() !== '' && (() => {
      try {
         const url = new URL(committeeMinutes.trim());
         return !['http:', 'https:'].includes(url.protocol);
      } catch {
         return true;
      }
   })();

   const openCommitteeConfirmation = () => {
      if (!committeeMeetingDate || !Number.isFinite(finalCommitteeStar) || finalCommitteeStar < 1 || finalCommitteeStar > 6 || committeeMinutesUrlError) {
         return;
      }
      setIsCommitteeConfirmOpen(true);
   };

   const handleCommitteeDecision = async () => {
      if (!labId || !committeeMeetingDate) return;
      try {
         setCommitteeSubmitting(true);
         let meetingMinutes = committeeMinutesMode === 'URL' ? committeeMinutes.trim() || null : null;
         if (committeeMinutesMode === 'FILE' && committeeMinutesFile) {
            const uploaded = await uploadEvidenceFile(committeeMinutesFile, 'committee');
            meetingMinutes = JSON.stringify(uploaded);
         }
         await recordCommitteeDecision({
            lab_id: labId,
            cycle_year: data?.cycle.cycle_year,
            decision: committeeDecision,
            awarded_star: finalCommitteeStar,
            meeting_date: committeeMeetingDate,
            meeting_minutes: meetingMinutes,
            remarks: committeeRemarks.trim() || null,
         });
         setIsCommitteeConfirmOpen(false);
         await reloadData();
      } catch (err: any) {
         showActionError(err, 'common.submit_failed', 'star.committee.decision_failed');
      } finally {
         setCommitteeSubmitting(false);
      }
   };

   const activeSnapshot = useMemo(() => {
      if (selectedAttempt === 'CURRENT') return null;
      return historySnapshots.find((s) => s.attempt === selectedAttempt) || null;
   }, [selectedAttempt, historySnapshots]);

   const currentAttemptNum = Number(data?.cycle?.current_attempt || 1);
   const pastReaudits = useMemo(() => {
      return historySnapshots.filter(
         (snap) => Boolean(snap.reaudit_reason) && snap.attempt < currentAttemptNum - 1
      );
   }, [historySnapshots, currentAttemptNum]);

   const displayedSnapshotRtps = useMemo(() => {
      if (!activeSnapshot || !Array.isArray(activeSnapshot.rtps_snapshot)) return null;

      const scMap = new Map<string, any>();
      for (const s of activeSnapshot.sc_snapshot || []) {
         if (s.sc_response_id) scMap.set(s.sc_response_id, s);
         if (s.sc_id) scMap.set(s.sc_id, s);
      }

      const saMap = new Map<string, any>();
      for (const s of activeSnapshot.self_audit_snapshot || []) {
         const respId = s.response?.audit_response_id || s.audit_response_id;
         if (respId) saMap.set(respId, s);
         if (s.checklist_item_id) saMap.set(s.checklist_item_id, s);
         if (s.item_number) saMap.set(s.item_number, s);
      }

      return activeSnapshot.rtps_snapshot.map((r: any) => {
         let source = r.source;
         let statement_code = r.statement_code;
         let statement_text = r.statement_text;
         let statement_text_en = r.statement_text_en;
         let violation_remark = r.violation_remark;

         if (r.sc_response_id && scMap.has(r.sc_response_id)) {
            const scItem = scMap.get(r.sc_response_id);
            source = source || 'SAFETY_COMPLIANCE';
            statement_code = statement_code || scItem.sc_code || 'SC';
            statement_text = statement_text || scItem.sc_item || scItem.title || '';
            statement_text_en = statement_text_en || scItem.sc_item_en || scItem.sc_item || '';
            violation_remark = violation_remark || scItem.remark || '';
         } else if (r.audit_response_id && saMap.has(r.audit_response_id)) {
            const saItem = saMap.get(r.audit_response_id);
            source = source || 'SELF_AUDIT';
            statement_code = statement_code || saItem.item_number || saItem.response?.checklist_item?.item_number || 'SA';
            statement_text = statement_text || saItem.checklist_item || saItem.response?.checklist_item?.checklist_item || '';
            statement_text_en = statement_text_en || saItem.checklist_item || saItem.response?.checklist_item?.checklist_item || '';
            violation_remark = violation_remark || saItem.response?.remark || '';
         } else if (r.checklist_item_id && saMap.has(r.checklist_item_id)) {
            const saItem = saMap.get(r.checklist_item_id);
            source = source || 'SELF_AUDIT';
            statement_code = statement_code || saItem.item_number || saItem.response?.checklist_item?.item_number || 'SA';
            statement_text = statement_text || saItem.checklist_item || saItem.response?.checklist_item?.checklist_item || '';
            statement_text_en = statement_text_en || saItem.checklist_item || saItem.response?.checklist_item?.checklist_item || '';
            violation_remark = violation_remark || saItem.response?.remark || '';
         }

         return {
            ...r,
            source: source || (r.sc_response_id ? 'SAFETY_COMPLIANCE' : 'SELF_AUDIT'),
            statement_code: statement_code || (r.sc_response_id ? 'SC' : 'SA'),
            statement_text: statement_text || '',
            statement_text_en: statement_text_en || statement_text || '',
            violation_remark: violation_remark || '',
            responsible_user_name: r.responsible_user?.full_name || r.responsible_user_name || '',
         };
      });
   }, [activeSnapshot]);

   const displayedScItems = useMemo(() => {
      if (activeSnapshot && Array.isArray(activeSnapshot.sc_snapshot)) {
         const rtps = displayedSnapshotRtps || [];
         const snapMap = new Map<string, any>();
         for (const s of activeSnapshot.sc_snapshot) {
            if (s.sc_id) snapMap.set(String(s.sc_id), s);
            if (s.sc_code) snapMap.set(String(s.sc_code).trim().toLowerCase(), s);
            if (s.sc_item) snapMap.set(String(s.sc_item).trim().toLowerCase(), s);
            if (s.title) snapMap.set(String(s.title).trim().toLowerCase(), s);
         }

         // Base items: Use data?.items (which always contains all 15 master items in order)
         const baseItems = data?.items && data.items.length > 0 ? data.items : [];
         if (baseItems.length > 0) {
            return baseItems.map((masterItem: any) => {
               const snap =
                  snapMap.get(String(masterItem.sc_id)) ||
                  (masterItem.sc_code ? snapMap.get(String(masterItem.sc_code).trim().toLowerCase()) : null) ||
                  (masterItem.sc_item ? snapMap.get(String(masterItem.sc_item).trim().toLowerCase()) : null);

               if (snap && (snap.is_violate !== null && snap.is_violate !== undefined || snap.sc_response_id)) {
                  return {
                     sc_id: masterItem.sc_id || snap.sc_id,
                     sc_code: masterItem.sc_code || snap.sc_code,
                     sc_item: snap.sc_item || masterItem.sc_item || '',
                     sc_item_en: snap.sc_item_en || masterItem.sc_item_en || '',
                     response: {
                        sc_response_id: snap.sc_response_id,
                        is_violate: snap.is_violate,
                        evidence_url: snap.evidence_url,
                        evidence_name: snap.evidence_name,
                        remark: snap.remark,
                        is_flagged_by_rfac: snap.is_flagged_by_rfac,
                        submitted_at: snap.submitted_at,
                        rtp: rtps.find((r: any) => r.sc_response_id === snap.sc_response_id) || null,
                     },
                  };
               }

               return {
                  sc_id: masterItem.sc_id,
                  sc_code: masterItem.sc_code,
                  sc_item: masterItem.sc_item,
                  sc_item_en: masterItem.sc_item_en,
                  response: null,
               };
            });
         }

         return activeSnapshot.sc_snapshot.map((snap: any) => ({
            sc_id: snap.sc_id,
            sc_code: snap.sc_code,
            sc_item: snap.sc_item || snap.title || '',
            sc_item_en: snap.sc_item_en || snap.sc_item || '',
            response:
               snap.is_violate !== null && snap.is_violate !== undefined
                  ? {
                     sc_response_id: snap.sc_response_id,
                     is_violate: snap.is_violate,
                     evidence_url: snap.evidence_url,
                     evidence_name: snap.evidence_name,
                     remark: snap.remark,
                     is_flagged_by_rfac: snap.is_flagged_by_rfac,
                     submitted_at: snap.submitted_at,
                     rtp: rtps.find((r: any) => r.sc_response_id === snap.sc_response_id) || null,
                  }
                  : null,
         }));
      }
      return data?.items || [];
   }, [activeSnapshot, data?.items, displayedSnapshotRtps]);

   const snapshotSelfAuditScores = useMemo(() => {
      if (!activeSnapshot || !Array.isArray(activeSnapshot.self_audit_snapshot) || !selfAuditData?.elements) {
         return {
            scores: selfAuditData?.element_scores || [],
            total_contribution: Number(selfAuditData?.summary?.total_contribution || 0),
            star_rating: Number(selfAuditData?.summary?.star_rating || 0),
            star_tier: selfAuditData?.summary?.star_tier || '0.00 ★',
         };
      }

      const calculateTier = (percentageYes: number): number => {
         if (percentageYes >= 90) return 6;
         if (percentageYes >= 80) return 5;
         if (percentageYes >= 70) return 4;
         if (percentageYes >= 60) return 3;
         if (percentageYes >= 30) return 2;
         return 1;
      };

      const responseMap = new Map<string, string>();
      activeSnapshot.self_audit_snapshot.forEach((snapItem: any) => {
         const ans = typeof snapItem.response === 'object' ? snapItem.response?.audit_response : snapItem.response;
         if (ans) {
            responseMap.set(snapItem.checklist_item_id, ans);
         }
      });

      const scores = selfAuditData.elements.map((el) => {
         const items = el.checklist_items || [];
         const totalOriginal = el.total_original_list || items.length;

         let numOfNa = 0;
         let numYesOnly = 0;

         items.forEach((it) => {
            const ans = responseMap.get(it.checklist_item_id);
            if (ans === 'N/A') numOfNa++;
            else if (ans === 'YES') numYesOnly++;
         });

         const totalAfterDeductNa = Math.max(0, totalOriginal - numOfNa);
         const percentageYes =
            totalAfterDeductNa > 0
               ? Number(((numYesOnly / totalAfterDeductNa) * 100).toFixed(2))
               : 0;
         const rating = calculateTier(percentageYes);
         const contributionRating = Number((rating * Number(el.weightage)).toFixed(4));

         return {
            element_id: el.element_id,
            element_code: el.element_code,
            element_name: el.element_name,
            weightage: Number(el.weightage),
            total_original_list: totalOriginal,
            num_of_na: numOfNa,
            total_list_after_deduct_na: totalAfterDeductNa,
            num_yes_only: numYesOnly,
            percentage_yes: percentageYes,
            rating: rating,
            contribution_rating: contributionRating,
         };
      });

      const totalContribution = scores.reduce((acc, s) => acc + s.contribution_rating, 0);
      const starRating = Number(totalContribution.toFixed(2));

      return {
         scores,
         total_contribution: starRating,
         star_rating: starRating,
         star_tier: `${starRating.toFixed(2)} ★`,
      };
   }, [activeSnapshot, selfAuditData]);

   const isSnapshotSaSubmitted = useMemo(() => {
      if (!activeSnapshot) return false;
      if (typeof activeSnapshot.self_audit_submitted === 'boolean') return activeSnapshot.self_audit_submitted;
      const list = Array.isArray(activeSnapshot.self_audit_snapshot) ? activeSnapshot.self_audit_snapshot : [];
      const totalMaster = (selfAuditData?.elements || []).reduce((acc: number, el: any) => acc + (el.checklist_items?.length || 0), 0) || 158;
      const answeredCount = list.filter((i: any) => {
         const ans = typeof i.response === 'object' ? i.response?.audit_response : i.response;
         return ans === 'YES' || ans === 'NO' || ans === 'N/A';
      }).length;
      const hasSubmittedAt = list.some((i: any) => i.submitted_at || i.response?.submitted_at);
      return Boolean(hasSubmittedAt || (answeredCount >= totalMaster && answeredCount > 0));
   }, [activeSnapshot, selfAuditData]);

   const isSnapshotScSubmitted = useMemo(() => {
      if (!activeSnapshot) return false;
      if (
         activeSnapshot.reaudit_stage === 'SELF_AUDIT' ||
         activeSnapshot.reaudit_stage === 'VERIFICATION_AUDIT' ||
         activeSnapshot.reaudit_stage === 'COMMITTEE_DECISION'
      ) {
         return true;
      }
      const scList = Array.isArray(activeSnapshot.sc_snapshot) ? activeSnapshot.sc_snapshot : [];
      const answeredCount = scList.filter((i: any) => i.is_violate !== null && i.is_violate !== undefined).length;
      const hasSubmittedAt = scList.some((i: any) => Boolean(i.submitted_at));
      return Boolean(hasSubmittedAt && answeredCount >= 15);
   }, [activeSnapshot]);

   const activeSaSummary = useMemo(() => {
      if (!activeSnapshot || !Array.isArray(activeSnapshot.self_audit_snapshot)) {
         return selfAuditData?.summary || null;
      }
      const masterTotal = (selfAuditData?.elements || []).reduce((acc: number, el: any) => acc + (el.checklist_items?.length || 0), 0) || 158;
      let yes = 0, no = 0, na = 0;
      activeSnapshot.self_audit_snapshot.forEach((r: any) => {
         const ans = typeof r.response === 'object' ? r.response?.audit_response : r.response;
         if (ans === 'YES') yes++;
         else if (ans === 'NO') no++;
         else if (ans === 'N/A') na++;
      });
      const answeredCount = yes + no + na;
      return {
         total_items: masterTotal,
         answered_count: answeredCount,
         yes_count: yes,
         no_count: no,
         na_count: na,
         is_submitted: isSnapshotSaSubmitted,
         star_rating: isSnapshotSaSubmitted ? snapshotSelfAuditScores.star_rating : null,
         total_contribution: isSnapshotSaSubmitted ? snapshotSelfAuditScores.total_contribution : null,
         star_tier: isSnapshotSaSubmitted ? snapshotSelfAuditScores.star_tier : null,
      };
   }, [activeSnapshot, selfAuditData, snapshotSelfAuditScores, isSnapshotSaSubmitted]);

   // Filter checklist items for Self-Audit inspection table
   const filteredSelfAuditItems = useMemo(() => {
      if (activeSnapshot && Array.isArray(activeSnapshot.self_audit_snapshot)) {
         const snapItemMap = new Map<string, any>();
         for (const s of activeSnapshot.self_audit_snapshot) {
            if (s.checklist_item_id) {
               snapItemMap.set(s.checklist_item_id, s);
            }
         }

         const allItems: Array<{ item: any; element: any; response: any }> = [];
         const rtps = displayedSnapshotRtps || [];

         if (selfAuditData?.elements && selfAuditData.elements.length > 0) {
            for (const el of selfAuditData.elements) {
               if (selfAuditSelectedElement !== 'ALL' && el.element_id !== selfAuditSelectedElement) {
                  continue;
               }

               for (const it of el.checklist_items || []) {
                  const snapItem = snapItemMap.get(it.checklist_item_id);
                  let mergedResp: any = null;
                  if (snapItem) {
                     const resp = typeof snapItem.response === 'object' ? snapItem.response : { audit_response: snapItem.response };
                     const itemRtp =
                        resp?.rtp ||
                        rtps.find(
                           (r: any) =>
                              (r.audit_response?.checklist_item_id && r.audit_response.checklist_item_id === it.checklist_item_id) ||
                              r.checklist_item_id === it.checklist_item_id ||
                              r.statement_code === it.item_number ||
                              (resp?.audit_response_id && r.audit_response_id === resp.audit_response_id)
                        ) ||
                        null;

                     mergedResp = {
                        ...resp,
                        evidence_url: snapItem.evidence_url || resp.evidence_url,
                        remark: snapItem.remark || resp.remark,
                        answered_by: snapItem.answered_by,
                        answered_at: snapItem.answered_at,
                        rtp: itemRtp,
                     };
                  }

                  const ans = mergedResp?.audit_response || 'UNANSWERED';

                  if (selfAuditResponseFilter !== 'ALL') {
                     if (selfAuditResponseFilter === 'NO' && ans !== 'NO') continue;
                     if (selfAuditResponseFilter === 'YES' && ans !== 'YES') continue;
                     if (selfAuditResponseFilter === 'N/A' && ans !== 'N/A') continue;
                  }

                  if (selfAuditSearchQuery.trim()) {
                     const q = selfAuditSearchQuery.toLowerCase();
                     const matchCode = it.item_number?.toLowerCase().includes(q);
                     const matchItem = it.checklist_item?.toLowerCase().includes(q);
                     const matchSub = it.sub_element_title?.toLowerCase().includes(q);
                     const matchRemark = mergedResp?.remark?.toLowerCase().includes(q);
                     if (!matchCode && !matchItem && !matchSub && !matchRemark) {
                        continue;
                     }
                  }

                  allItems.push({
                     item: it,
                     element: el,
                     response: mergedResp,
                  });
               }
            }
            return allItems;
         }

         for (const snapItem of activeSnapshot.self_audit_snapshot) {
            const itemObj = {
               checklist_item_id: snapItem.checklist_item_id,
               item_number: snapItem.item_number,
               checklist_item: snapItem.checklist_item,
               sub_element_title: '',
               expected_evidence: [],
               evidence_group_id: '',
            };
            const elementObj = {
               element_id: '',
               element_code: '',
               element_name: '',
            };

            const resp = typeof snapItem.response === 'object' ? snapItem.response : { audit_response: snapItem.response };
            const itemRtp =
               resp?.rtp ||
               rtps.find(
                  (r: any) =>
                     r.checklist_item_id === snapItem.checklist_item_id ||
                     r.statement_code === snapItem.item_number
               ) ||
               null;

            const mergedResp = {
               ...resp,
               evidence_url: snapItem.evidence_url || resp.evidence_url,
               remark: snapItem.remark || resp.remark,
               rtp: itemRtp,
            };

            const ans = mergedResp?.audit_response || 'UNANSWERED';

            if (selfAuditResponseFilter !== 'ALL') {
               if (selfAuditResponseFilter === 'NO' && ans !== 'NO') continue;
               if (selfAuditResponseFilter === 'YES' && ans !== 'YES') continue;
               if (selfAuditResponseFilter === 'N/A' && ans !== 'N/A') continue;
            }

            allItems.push({
               item: itemObj,
               element: elementObj,
               response: mergedResp,
            });
         }

         return allItems;
      }

      if (!selfAuditData) return [];

      const responsesMap = selfAuditData.responses || {};
      const allItems: Array<{ item: any; element: any; response: any }> = [];

      for (const el of selfAuditData.elements || []) {
         if (selfAuditSelectedElement !== 'ALL' && el.element_id !== selfAuditSelectedElement) {
            continue;
         }

         for (const it of el.checklist_items || []) {
            const resp = responsesMap[it.checklist_item_id] || null;
            const ans = resp?.audit_response || 'UNANSWERED';

            if (selfAuditResponseFilter !== 'ALL') {
               if (selfAuditResponseFilter === 'NO' && ans !== 'NO') continue;
               if (selfAuditResponseFilter === 'YES' && ans !== 'YES') continue;
               if (selfAuditResponseFilter === 'N/A' && ans !== 'N/A') continue;
            }

            if (selfAuditSearchQuery.trim()) {
               const q = selfAuditSearchQuery.toLowerCase();
               const matchCode = it.item_number?.toLowerCase().includes(q);
               const matchItem = it.checklist_item?.toLowerCase().includes(q);
               const matchSub = it.sub_element_title?.toLowerCase().includes(q);
               const matchRemark = resp?.remark?.toLowerCase().includes(q);
               if (!matchCode && !matchItem && !matchSub && !matchRemark) {
                  continue;
               }
            }

            allItems.push({
               item: it,
               element: el,
               response: resp,
            });
         }
      }

      return allItems;
   }, [selfAuditData, selfAuditSelectedElement, selfAuditResponseFilter, selfAuditSearchQuery, activeSnapshot, displayedSnapshotRtps]);

   // Precompute rowSpan for Sub-Element column in flat monitoring table
   const monitoringSubElementSpans = useMemo(() => {
      const spans: Record<number, number> = {};
      let i = 0;
      while (i < filteredSelfAuditItems.length) {
         const current = filteredSelfAuditItems[i];
         const key = `${current.element?.element_id || ''}_${(current.item.sub_element_title || '').trim().toLowerCase()}`;
         let j = i + 1;
         while (
            j < filteredSelfAuditItems.length &&
            `${filteredSelfAuditItems[j].element?.element_id || ''}_${(filteredSelfAuditItems[j].item.sub_element_title || '').trim().toLowerCase()}` === key
         ) {
            j++;
         }
         const count = j - i;
         spans[i] = count;
         for (let k = i + 1; k < j; k++) {
            spans[k] = 0; // Omit cell in subsequent rows
         }
         i = j;
      }
      return spans;
   }, [filteredSelfAuditItems]);

   // Precompute rowSpan for Expected Evidence column in flat monitoring table
   const monitoringEvidenceSpans = useMemo(() => {
      const spans: Record<number, number> = {};
      let i = 0;
      while (i < filteredSelfAuditItems.length) {
         const current = filteredSelfAuditItems[i];
         const groupId = (current.item.evidence_group_id || '').trim().toLowerCase();
         if (groupId) {
            let j = i + 1;
            while (
               j < filteredSelfAuditItems.length &&
               (filteredSelfAuditItems[j].item.evidence_group_id || '').trim().toLowerCase() === groupId
            ) {
               j++;
            }
            const count = j - i;
            spans[i] = count;
            for (let k = i + 1; k < j; k++) {
               spans[k] = 0; // Omit cell in subsequent rows
            }
            i = j;
         } else {
            spans[i] = 1;
            i++;
         }
      }
      return spans;
   }, [filteredSelfAuditItems]);

   const filteredSnapshotVerificationItems = useMemo(() => {
      if (!activeSnapshot || !Array.isArray(activeSnapshot.verification_snapshot)) {
         return [];
      }

      const masterItemMap = new Map<string, any>();
      const masterElementMap = new Map<string, any>();
      for (const el of selfAuditData?.elements || []) {
         masterElementMap.set(el.element_id, el);
         for (const it of el.checklist_items || []) {
            masterItemMap.set(it.checklist_item_id, { item: it, element: el });
         }
      }

      const rtps = displayedSnapshotRtps || [];

      // Map self-audit snapshot items by checklist_item_id
      const saSnapMap = new Map<string, any>();
      if (Array.isArray(activeSnapshot.self_audit_snapshot)) {
         for (const sa of activeSnapshot.self_audit_snapshot) {
            if (sa?.checklist_item_id) {
               saSnapMap.set(sa.checklist_item_id, sa);
            }
         }
      }

      // Map verification snapshot items by checklist_item_id
      const vaSnapMap = new Map<string, any>();
      for (const va of activeSnapshot.verification_snapshot) {
         if (va?.checklist_item_id) {
            vaSnapMap.set(va.checklist_item_id, va);
         }
      }

      // Build base items list: from master elements (158 items) or self_audit_snapshot or verification_snapshot
      let allBaseItems: any[] = [];
      if (selfAuditData?.elements && selfAuditData.elements.length > 0) {
         for (const el of selfAuditData.elements) {
            for (const it of el.checklist_items || []) {
               allBaseItems.push({
                  checklist_item_id: it.checklist_item_id,
                  item_number: it.item_number,
                  checklist_item: it.checklist_item,
                  sub_element_title: it.sub_element_title,
                  expected_evidence: it.expected_evidence,
                  element_id: el.element_id,
               });
            }
         }
      } else if (Array.isArray(activeSnapshot.self_audit_snapshot) && activeSnapshot.self_audit_snapshot.length > 0) {
         allBaseItems = activeSnapshot.self_audit_snapshot.map((sa: any) => ({
            checklist_item_id: sa.checklist_item_id,
            item_number: sa.item_number,
            checklist_item: sa.checklist_item,
            sub_element_title: '',
            expected_evidence: [],
            element_id: '',
         }));
      } else {
         allBaseItems = activeSnapshot.verification_snapshot;
      }

      let items: any[] = allBaseItems.map((baseItem: any) => {
         const snapItem = vaSnapMap.get(baseItem.checklist_item_id) || baseItem;
         const master = masterItemMap.get(baseItem.checklist_item_id);
         const itemObj = master?.item || {
            checklist_item_id: baseItem.checklist_item_id,
            item_number: baseItem.item_number || snapItem.item_number || '',
            checklist_item: baseItem.checklist_item || snapItem.checklist_item || '',
            sub_element_title: baseItem.sub_element_title || '',
            expected_evidence: baseItem.expected_evidence || [],
         };
         const elementObj = master?.element || {
            element_id: baseItem.element_id || '',
            element_code: '',
            element_name: '',
         };

         // Parse verification response (supporting object format, legacy string format, or null)
         const hasVerifEntry = vaSnapMap.has(baseItem.checklist_item_id);
         let verResp: any = null;
         if (hasVerifEntry) {
            const rawV = snapItem.verification_response;
            if (typeof rawV === 'object' && rawV !== null) {
               verResp = { ...rawV };
            } else if (typeof rawV === 'string' && rawV.trim()) {
               verResp = {
                  audit_response: rawV,
                  audit_evidence_url: snapItem.evidence_url || snapItem.audit_evidence_url || null,
                  remark: snapItem.remark || null,
               };
            }
         }

         const itemRtp =
            verResp?.rtp ||
            rtps.find(
               (r: any) =>
                  r.audit_response_id === verResp?.audit_response_id ||
                  r.checklist_item_id === baseItem.checklist_item_id ||
                  r.statement_code === itemObj.item_number
            ) ||
            null;

         if (verResp) {
            verResp.rtp = itemRtp;
         }

         // Parse self response (supporting object format, legacy string, or lookup from self_audit_snapshot)
         const saItem = saSnapMap.get(baseItem.checklist_item_id);
         let selfResp: any = null;
         const rawS = snapItem.self_response;
         if (typeof rawS === 'object' && rawS !== null) {
            selfResp = { ...rawS };
         } else if (typeof rawS === 'string' && rawS.trim()) {
            selfResp = {
               audit_response: rawS,
               audit_evidence_url: saItem?.evidence_url || saItem?.audit_evidence_url || null,
               remark: saItem?.remark || null,
               answered_by: saItem?.answered_by || null,
            };
         } else if (saItem) {
            const rawSaResp = saItem.response;
            const ans = typeof rawSaResp === 'object' && rawSaResp !== null ? rawSaResp.audit_response : rawSaResp;
            selfResp = {
               audit_response: ans || null,
               audit_evidence_url: saItem.evidence_url || saItem.audit_evidence_url || null,
               remark: saItem.remark || null,
               answered_by: saItem.answered_by || null,
            };
         }
         if (selfResp) {
            selfResp.rtp = itemRtp;
         }

         return {
            checklist_item_id: baseItem.checklist_item_id,
            element_id: elementObj.element_id,
            item_number: itemObj.item_number,
            sub_element_title: itemObj.sub_element_title || '',
            checklist_item: itemObj.checklist_item,
            expected_evidence: itemObj.expected_evidence || [],
            self_response: selfResp,
            verification_response: verResp,
         };
      });

      if (selfAuditSelectedElement !== 'ALL') {
         items = items.filter(
            (i) => i.element_id === selfAuditSelectedElement || i.item_number?.startsWith(selfAuditSelectedElement)
         );
      }

      if (selfAuditResponseFilter === 'DISCREPANCIES') {
         items = items.filter((item) => {
            const selfAns = item.self_response?.audit_response;
            const verAns = item.verification_response?.audit_response;
            return selfAns && verAns && selfAns !== verAns;
         });
      } else if (selfAuditResponseFilter !== 'ALL') {
         items = items.filter((item) => item.verification_response?.audit_response === selfAuditResponseFilter);
      }

      if (selfAuditSearchQuery.trim()) {
         const q = selfAuditSearchQuery.toLowerCase();
         items = items.filter(
            (item) =>
               item.item_number?.toLowerCase().includes(q) ||
               item.checklist_item?.toLowerCase().includes(q) ||
               item.sub_element_title?.toLowerCase().includes(q) ||
               item.verification_response?.remark?.toLowerCase().includes(q)
         );
      }

      return items.slice().sort((a, b) =>
         a.item_number.localeCompare(b.item_number, undefined, { numeric: true, sensitivity: 'base' })
      );
   }, [
      activeSnapshot,
      selfAuditData,
      selfAuditSelectedElement,
      selfAuditResponseFilter,
      selfAuditSearchQuery,
      displayedSnapshotRtps,
   ]);

   const snapshotVerificationResponsesMap = useMemo(() => {
      if (!activeSnapshot || !Array.isArray(activeSnapshot.verification_snapshot)) return {};
      const map: Record<string, any> = {};
      activeSnapshot.verification_snapshot.forEach((r: any) => {
         const rawV = r.verification_response;
         let vResp: any = null;
         if (typeof rawV === 'object' && rawV !== null) {
            vResp = { ...rawV };
         } else if (typeof rawV === 'string' && rawV.trim()) {
            vResp = {
               audit_response: rawV,
               audit_evidence_url: r.evidence_url || r.audit_evidence_url || null,
               remark: r.remark || null,
            };
         }
         if (vResp && r.checklist_item_id) {
            map[r.checklist_item_id] = vResp;
         }
      });
      return map;
   }, [activeSnapshot]);

   const filteredCurrentVerificationItems = useMemo(() => {
      if (!verificationAuditData) return [];

      let allItems: any[] = [];
      for (const el of verificationAuditData.elements || []) {
         for (const it of el.items || []) {
            allItems.push({
               ...it,
               element_id: el.element_id,
            });
         }
      }

      if (selfAuditSelectedElement !== 'ALL') {
         allItems = allItems.filter(
            (i) => i.element_id === selfAuditSelectedElement || i.item_number?.startsWith(selfAuditSelectedElement)
         );
      }

      if (selfAuditResponseFilter === 'DISCREPANCIES') {
         allItems = allItems.filter((item) => {
            const selfAns = item.self_response?.audit_response;
            const verAns = item.verification_response?.audit_response;
            return selfAns && verAns && selfAns !== verAns;
         });
      } else if (selfAuditResponseFilter !== 'ALL') {
         allItems = allItems.filter((item) => item.verification_response?.audit_response === selfAuditResponseFilter);
      }

      if (selfAuditSearchQuery.trim()) {
         const q = selfAuditSearchQuery.toLowerCase();
         allItems = allItems.filter(
            (item) =>
               item.item_number?.toLowerCase().includes(q) ||
               item.checklist_item?.toLowerCase().includes(q) ||
               item.sub_element_title?.toLowerCase().includes(q) ||
               item.verification_response?.remark?.toLowerCase().includes(q)
         );
      }

      return allItems.slice().sort((a, b) =>
         a.item_number.localeCompare(b.item_number, undefined, { numeric: true, sensitivity: 'base' })
      );
   }, [
      verificationAuditData,
      selfAuditSelectedElement,
      selfAuditResponseFilter,
      selfAuditSearchQuery,
   ]);

   const currentVerificationResponsesMap = useMemo(() => {
      return verificationAuditData?.verification_audit?.responses || {};
   }, [verificationAuditData]);

   const scStats = useMemo(() => {
      const scItems = displayedScItems || [];
      const total = scItems.length || 15;
      const answered = scItems.filter((it: any) => it.response?.is_violate !== null && it.response?.is_violate !== undefined).length;
      const compliant = scItems.filter((it: any) => it.response?.is_violate === false).length;
      const violations = scItems.filter((it: any) => it.response?.is_violate === true).length;
      // Strictly counting SC RTPs with status OPEN (or missing/unassigned RTP on violation)
      const openRtps = scItems.filter(
         (it: any) => it.response?.is_violate === true && (!it.response.rtp || it.response.rtp.status === 'OPEN')
      ).length;
      const submittedRtps = scItems.filter(
         (it: any) => it.response?.is_violate === true && it.response.rtp?.status === 'COMPLETED'
      ).length;
      const verifiedRtps = scItems.filter(
         (it: any) => it.response?.is_violate === true && it.response.rtp?.status === 'VERIFIED'
      ).length;

      return {
         total,
         answered,
         compliant,
         violations,
         openRtps,
         submittedRtps,
         verifiedRtps,
      };
   }, [displayedScItems]);

   const selfAuditRtpStats = useMemo(() => {
      if (activeSnapshot) {
         const rtps = displayedSnapshotRtps || activeSnapshot.rtps_snapshot || [];
         const saRtps = rtps.filter((r: any) => r.source === 'SELF_AUDIT' || Boolean(r.audit_response_id));
         return {
            total: saRtps.length,
            open: saRtps.filter((r: any) => !r.status || r.status === 'OPEN').length,
            submitted: saRtps.filter((r: any) => r.status === 'COMPLETED').length,
            verified: saRtps.filter((r: any) => r.status === 'VERIFIED').length,
         };
      }
      if (!selfAuditData) return { total: 0, open: 0, submitted: 0, verified: 0 };
      const responsesMap = selfAuditData.responses || {};
      let total = 0;
      let open = 0;
      let submitted = 0;
      let verified = 0;

      for (const el of selfAuditData.elements || []) {
         for (const it of el.checklist_items || []) {
            const resp = responsesMap[it.checklist_item_id];
            if (resp?.audit_response === 'NO') {
               total++;
               const status = resp.rtp?.status;
               if (!status || status === 'OPEN') {
                  open++;
               } else if (status === 'COMPLETED') {
                  submitted++;
               } else if (status === 'VERIFIED') {
                  verified++;
               }
            }
         }
      }

      return { total, open, submitted, verified };
   }, [selfAuditData, activeSnapshot, displayedSnapshotRtps]);

   const handleFlagNonCompliant = (item: StarScItem) => {
      setItemToFlag(item);
   };

   const handleClearFlag = (item: StarScItem) => {
      setItemToClear(item);
   };

   const executeFlagViolation = async () => {
      if (!labId || !data || !itemToFlag) return;

      try {
         setFlaggingId(itemToFlag.sc_id);
         const clean = itemToFlag.response?.remark?.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim() || '';
         const newRemark = clean ? `${clean} [Flagged as violation by RFaC]` : '[Flagged as violation by RFaC]';

         await saveSafetyComplianceDraft({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            responses: [
               {
                  sc_item_id: itemToFlag.sc_id,
                  is_violate: true,
                  remark: newRemark,
                  evidence_url: itemToFlag.response?.evidence_url || null,
               },
            ],
         });

         setItemToFlag(null);
         await reloadData();
      } catch (err: any) {
         console.error('Failed to flag item as violation:', err);
         showActionError(err, 'common.update_failed', 'star.monitoring.flag_failed');
      } finally {
         setFlaggingId(null);
      }
   };

   const executeClearFlag = async () => {
      if (!labId || !data || !itemToClear) return;

      try {
         setFlaggingId(itemToClear.sc_id);
         const clean = itemToClear.response?.remark?.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim() || null;

         await saveSafetyComplianceDraft({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            responses: [
               {
                  sc_item_id: itemToClear.sc_id,
                  is_violate: false,
                  remark: clean,
                  evidence_url: itemToClear.response?.evidence_url || null,
               },
            ],
         });

         setItemToClear(null);
         await reloadData();
      } catch (err: any) {
         console.error('Failed to clear violation flag:', err);
         showActionError(err, 'common.update_failed', 'star.monitoring.clear_flag_failed');
      } finally {
         setFlaggingId(null);
      }
   };

   const handleRequestReaudit = async (reason: string) => {
      if (!labId || !data) return;
      try {
         setIsReauditSubmitting(true);
         await requestReaudit({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            reaudit_reason: reason,
         });
         setIsReauditModalOpen(false);
         await reloadData();
      } catch (err: any) {
         console.error('Failed to request re-audit:', err);
         showActionError(err, 'common.request_failed', 'star.monitoring.request_reaudit_failed');
      } finally {
         setIsReauditSubmitting(false);
      }
   };

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium text-secondary">
               {t('common.loading_details') || 'Loading laboratory monitoring dossier...'}
            </p>
         </div>
      );
   }

   if (!data && errorMsg) {
      return (
         <LoadError message={errorMsg} onRetry={() => setReloadKey((k) => k + 1)}>
            <button
               type="button"
               onClick={() => navigate('/star')}
               className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-light-gray bg-white px-4 py-2 text-sm font-semibold text-primary transition hover:bg-field active:scale-95"
            >
               <ChevronLeft size={16} />
               <span>{t('star.hub.back_to_monitoring')}</span>
            </button>
         </LoadError>
      );
   }

   if (!data) {
      return (
         <div className="w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-light-gray">
            <ShieldAlert className="mx-auto mb-3 text-red" size={48} />
            <h2 className="text-lg font-bold text-primary">Laboratory record not found.</h2>
            <button
               type="button"
               onClick={() => navigate('/star')}
               className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
               <ChevronLeft size={18} />
               <span>{t('star.hub.back_to_monitoring')}</span>
            </button>
         </div>
      );
   }

   const { lab, cycle, stats } = data;
   const isScSubmitted = Boolean(
      data?.cycle?.is_sc_submitted !== undefined
         ? data.cycle.is_sc_submitted
         : (cycle.sc_submitted_at || (cycle.is_sc_pass && cycle.sc_passed_at) || cycle.current_stage !== 'SAFETY_COMPLIANCE')
   );



   return (
      <div className="flex flex-col gap-4 pb-4 w-full">
         {errorPopup}
         {/* Top Header with Chevron < Back Button and Lab Information */}
         <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate('/star')}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('star.hub.back_to_monitoring')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-primary flex items-center gap-2.5">
                     <span>{lab.lab_name}</span>
                  </h1>
               </div>
            </div>

            {/* Top Right: Actions & Lab Hierarchy details */}
            <div className="flex items-center gap-2.5 flex-wrap">
               {/* Super Admin Re-Audit Action Button */}
               {isSuperAdmin && !cycle.completed_at && Boolean(cycle.started_at) && !isArchivedCycle && (
                  <button
                     type="button"
                     onClick={() => setIsReauditModalOpen(true)}
                     className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-red/30 bg-light-red hover:bg-red hover:text-white text-red px-3.5 text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs"
                     title={t('star.monitoring.request_reaudit_tooltip')}
                  >
                     <RotateCcw size={13} />
                     <span>{t('star.reaudit.request_reaudit_btn', 'Request Re-Audit')}</span>
                  </button>
               )}

               {/* Cycle Year Selector Dropdown */}
               {availableCycles.length > 1 && (() => {
                  const selectedCycleObj =
                     availableCycles.find((c) => c.cycle_year === cycle.cycle_year) || cycle;
                  const hasAward =
                     selectedCycleObj?.committee_decision?.awarded_star !== undefined &&
                     selectedCycleObj?.committee_decision?.awarded_star !== null;
                  let isPastCycleSelected = false;
                  if (hasAward) {
                     const validUntilStr = selectedCycleObj?.committee_decision?.valid_until;
                     let isExpired = false;
                     if (validUntilStr) {
                        const validUntilDate = new Date(validUntilStr);
                        if (validUntilStr.length === 10) {
                           validUntilDate.setHours(23, 59, 59, 999);
                        }
                        isExpired = validUntilDate.getTime() < Date.now();
                     }
                     isPastCycleSelected = isExpired;
                  } else {
                     isPastCycleSelected = !(
                        selectedCycleObj.cycle_year >= currentYear || !selectedCycleObj.completed_at
                     );
                  }

                  return (
                     <div
                        className={`relative inline-flex items-center h-9 rounded-xl shadow-2xs transition ${isPastCycleSelected
                           ? 'bg-amber-50/80 border border-amber-300 ring-2 ring-amber-400/20'
                           : 'bg-emerald-50/70 border border-emerald-300/90 hover:border-emerald-400 ring-2 ring-emerald-500/10'
                           }`}
                     >
                        <select
                           value={cycle.cycle_year}
                           onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
                           className={`bg-transparent text-xs font-bold outline-none cursor-pointer appearance-none pl-3.5 pr-8 py-1.5 ${isPastCycleSelected ? 'text-amber-950' : 'text-emerald-950'
                              }`}
                        >
                           {availableCycles.map((c) => {
                              const itemHasAward =
                                 c.committee_decision?.awarded_star !== undefined &&
                                 c.committee_decision?.awarded_star !== null;
                              let label = '';
                              if (itemHasAward) {
                                 const validUntilStr = c.committee_decision?.valid_until;
                                 let isExpired = false;
                                 if (validUntilStr) {
                                    const validUntilDate = new Date(validUntilStr);
                                    if (validUntilStr.length === 10) {
                                       validUntilDate.setHours(23, 59, 59, 999);
                                    }
                                    isExpired = validUntilDate.getTime() < Date.now();
                                 }
                                 const starVal = Number(c.committee_decision!.awarded_star).toFixed(2);
                                 if (!isExpired) {
                                    label = t('star.common.cycle_current_rating', { rating: starVal, year: c.cycle_year });
                                 } else {
                                    label = t('star.common.cycle_past_rating', { rating: starVal, year: c.cycle_year });
                                 }
                              } else {
                                 if (c.cycle_year >= currentYear || !c.completed_at) {
                                    const isNotStarted = (c.current_stage as string) === 'NOT_STARTED';
                                    label = isNotStarted
                                       ? t('star.common.cycle_audit_not_started', { year: c.cycle_year })
                                       : t('star.common.cycle_audit_in_progress', { year: c.cycle_year });
                                 } else {
                                    label = t('star.common.cycle_past_audit_incomplete', { year: c.cycle_year });
                                 }
                              }

                              return (
                                 <option key={c.cycle_year} value={c.cycle_year} className="bg-white text-primary">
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

               {/* Compact White block with Building2 icon & Lab Hierarchy details */}
               <div className="flex items-center gap-2 h-9 rounded-xl border border-light-gray bg-white px-2.5 shadow-2xs">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-light-gray text-secondary shrink-0">
                     <Building2 size={13} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-secondary font-medium leading-tight">
                     <span className="text-primary font-semibold">{lab.faculty_name}</span>
                     {lab.department_name && (
                        <>
                           <span className="text-secondary/40">•</span>
                           <span>{lab.department_name}</span>
                        </>
                     )}
                     {lab.location && (
                        <>
                           <span className="text-secondary/40">•</span>
                           <span className="text-secondary/80">{lab.location}</span>
                        </>
                     )}
                  </div>
               </div>
            </div>
         </div>

         {/* Progress / Roadmap: Safety Compliance - Self-Audit - Audit Verification - Committee Decision */}
         {(() => {
            const currentStage = cycle.current_stage;
            const hasUnverifiedScRtps =
               scStats.openRtps + scStats.submittedRtps > 0 ||
               scStats.violations > scStats.verifiedRtps;
            const isScDone =
               isScSubmitted &&
               !hasUnverifiedScRtps &&
               Boolean(
                  cycle.is_sc_pass &&
                  (cycle.current_stage !== 'SAFETY_COMPLIANCE' || cycle.sc_passed_at)
               );

            // Step 1: Safety Compliance
            const scStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = isScDone ? 'COMPLETED' : 'CURRENT';

            const isSaSubmitted = Boolean(
               data?.self_audit?.is_submitted ||
               data?.self_audit?.status === 'SUBMITTED' ||
               selfAuditData?.summary?.is_submitted ||
               selfAuditData?.audit?.status === 'SUBMITTED' ||
               currentStage === 'VERIFICATION_AUDIT' ||
               currentStage === 'COMMITTEE_DECISION'
            );

            // Step 2: Self-Audit
            let saStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = 'LATER';
            if (isSaSubmitted) {
               saStatus = 'COMPLETED';
            } else if (isScDone && currentStage === 'SELF_AUDIT') {
               saStatus = 'CURRENT';
            }

            // Step 3: Audit Verification
            let avStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = 'LATER';
            if (currentStage === 'COMMITTEE_DECISION') {
               avStatus = 'COMPLETED';
            } else if (currentStage === 'VERIFICATION_AUDIT') {
               avStatus = 'CURRENT';
            }

            // Step 4: Committee Decision
            const cdStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = data.cycle.committee_decision
               ? 'COMPLETED'
               : currentStage === 'COMMITTEE_DECISION'
                  ? 'CURRENT'
                  : 'LATER';

            const roadmapSteps = [
               {
                  id: 'sc',
                  stepNum: 1,
                  label: t('star.stages.stage_1_name', 'Safety Compliance'),
                  status: scStatus,
                  tabKey: 'SAFETY_COMPLIANCE' as const,
               },
               {
                  id: 'sa',
                  stepNum: 2,
                  label: t('star.stages.stage_2_name', 'Self-Audit'),
                  status: saStatus,
                  tabKey: 'SELF_AUDIT' as const,
               },
               {
                  id: 'av',
                  stepNum: 3,
                  label: t('star.stages.stage_3_name', 'Audit Verification'),
                  status: avStatus,
                  tabKey: 'VERIFICATION_AUDIT' as const,
               },
               {
                  id: 'cd',
                  stepNum: 4,
                  label: t('star.stages.stage_4_name', 'Committee Decision'),
                  status: cdStatus,
                  tabKey: 'COMMITTEE_DECISION' as const,
               },
            ];

            if (selectedAttempt !== 'CURRENT') return null;

            return (
               <div className="rounded-xl border border-light-gray bg-white px-4 py-3.5 sm:px-6 shadow-2xs relative">
                  {Boolean((cycle.current_attempt || 1) > 1 && cycle.reaudit_reason) && (
                     <div className="mb-4 rounded-xl border border-light-gray bg-field/60 px-4 py-3 shadow-2xs transition-all text-xs text-left">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                           <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap leading-relaxed">
                              <span className="flex h-5.5 w-5.5 items-center justify-center rounded-md bg-white text-secondary border border-light-gray shrink-0 shadow-2xs">
                                 <RotateCcw size={11} className="stroke-[2.5]" />
                              </span>
                              <span className="font-bold text-primary whitespace-nowrap">
                                 {t('star.reaudit.re_audit', 'Re-Audit')} #
                                 {(cycle.current_attempt || 2) - 1}:
                              </span>
                              <span className="font-semibold text-primary break-words">
                                 &ldquo;{cycle.reaudit_reason}&rdquo;
                              </span>
                              <span className="text-secondary font-normal whitespace-normal sm:whitespace-nowrap">
                                 &mdash; {t('star.common.requested_by_prefix', 'requested by')}{' '}
                                 <strong className="text-primary font-semibold">
                                    {cycle.reaudit_requester_name ||
                                       t('roles.super_admin', 'Super Admin')}
                                 </strong>
                                 {cycle.reaudit_requested_at && (
                                    <>
                                       {' '}
                                       &middot;{' '}
                                       <span>{formatReauditDate(cycle.reaudit_requested_at)}</span>
                                    </>
                                 )}
                              </span>
                           </div>

                           {pastReaudits.length > 0 && (
                              <button
                                 type="button"
                                 onClick={() =>
                                    setShowRoadmapReauditHistory(!showRoadmapReauditHistory)
                                 }
                                 className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-[11px] font-bold text-secondary hover:text-primary border border-light-gray transition shadow-2xs active:scale-95 cursor-pointer shrink-0 ml-auto whitespace-nowrap"
                              >
                                 <span>
                                    {showRoadmapReauditHistory
                                       ? t('star.common.hide_history', 'Hide History')
                                       : t('star.common.view_history', 'View History')}{' '}
                                    ({pastReaudits.length})
                                 </span>
                                 {showRoadmapReauditHistory ? (
                                    <ChevronUp size={12} />
                                 ) : (
                                    <ChevronDown size={12} />
                                 )}
                              </button>
                           )}
                        </div>

                        {/* Clean Collapsible Past History Line Items */}
                        {showRoadmapReauditHistory && pastReaudits.length > 0 && (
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
                                          {snap.submitter?.full_name ||
                                             t('roles.super_admin', 'Super Admin')}
                                       </strong>
                                       {(snap.reaudit_requested_at || snap.submitted_at) && (
                                          <>
                                             {' '}
                                             &middot;{' '}
                                             <span>
                                                {formatReauditDate(
                                                   snap.reaudit_requested_at || snap.submitted_at
                                                )}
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

                  <div className="flex items-start justify-between relative max-w-3xl mx-auto">
                     {roadmapSteps.map((step, idx) => {
                        const isCompleted = step.status === 'COMPLETED';
                        const isCurrent = step.status === 'CURRENT';
                        const isLast = idx === roadmapSteps.length - 1;
                        const nextStep = roadmapSteps[idx + 1];

                        const isLineActive =
                           isCompleted &&
                           (nextStep?.status === 'COMPLETED' || nextStep?.status === 'CURRENT');

                        return (
                           <div
                              key={step.id}
                              onClick={() => setActiveTab(step.tabKey)}
                              className="flex-1 flex flex-col items-center relative text-center group cursor-pointer"
                           >
                              {/* Connecting Line to next step */}
                              {!isLast && (
                                 <div
                                    className={`absolute top-3.5 left-1/2 w-full h-[2px] -translate-y-1/2 z-0 transition-colors ${isLineActive ? 'bg-green' : 'bg-slate-200'
                                       }`}
                                 />
                              )}

                              {/* Step Circle */}
                              <div
                                 className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition-all shadow-2xs ${isCompleted
                                    ? 'bg-green text-white ring-3 ring-light-green'
                                    : isCurrent
                                       ? 'bg-primary text-white ring-3 ring-primary/20 scale-105'
                                       : 'bg-slate-200 text-secondary ring-2 ring-slate-100'
                                    }`}
                              >
                                 {isCompleted ? (
                                    <Check size={13} strokeWidth={3} className="text-white" />
                                 ) : (
                                    <span>{step.stepNum}</span>
                                 )}
                              </div>

                              {/* Step Label below circle */}
                              <span
                                 className={`mt-1.5 text-[10px] sm:text-[11px] leading-tight px-0.5 transition-colors ${isCurrent
                                    ? 'text-primary font-bold'
                                    : isCompleted
                                       ? 'text-slate-800 font-semibold'
                                       : 'text-secondary/70 font-medium'
                                    }`}
                              >
                                 {step.label}
                              </span>
                           </div>
                        );
                     })}
                  </div>
               </div>
            );
         })()}

         {/* 5 Tabs Navigation Bar + Attempt Selector beside */}
         <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
               {/* Tab 1: Safety Compliance */}
               <button
                  type="button"
                  onClick={() => setActiveTab('SAFETY_COMPLIANCE')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'SAFETY_COMPLIANCE'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <ShieldCheck
                     size={15}
                     className={
                        activeTab === 'SAFETY_COMPLIANCE' ? 'text-primary' : 'text-secondary'
                     }
                  />
                  <span>{t('star.stages.stage_1_name', 'Safety Compliance')}</span>
               </button>

               {/* Tab 2: Self-Audit */}
               <button
                  type="button"
                  onClick={() => setActiveTab('SELF_AUDIT')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'SELF_AUDIT'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <FileCheck
                     size={15}
                     className={activeTab === 'SELF_AUDIT' ? 'text-primary' : 'text-secondary'}
                  />
                  <span>{t('star.stages.stage_2_name', 'Self-Audit')}</span>
               </button>

               {/* Tab 3: Corrective Action Plan (RTP) */}
               <button
                  type="button"
                  onClick={() => setActiveTab('RTP')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'RTP'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <FileSpreadsheet
                     size={15}
                     className={activeTab === 'RTP' ? 'text-primary' : 'text-secondary'}
                  />
                  <span>{t('star.common.rtp_title', 'Corrective Action Plan (RTP)')}</span>
               </button>

               {/* Tab 4: Audit Verification */}
               <button
                  type="button"
                  onClick={() => setActiveTab('VERIFICATION_AUDIT')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'VERIFICATION_AUDIT'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <UserCheck
                     size={15}
                     className={
                        activeTab === 'VERIFICATION_AUDIT' ? 'text-primary' : 'text-secondary'
                     }
                  />
                  <span>{t('star.stages.stage_3_name', 'Audit Verification')}</span>
               </button>

               {/* Tab 5: Committee Decision */}
               <button
                  type="button"
                  onClick={() => setActiveTab('COMMITTEE_DECISION')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'COMMITTEE_DECISION'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Award
                     size={15}
                     className={
                        activeTab === 'COMMITTEE_DECISION' ? 'text-primary' : 'text-secondary'
                     }
                  />
                  <span>{t('star.stages.stage_4_name', 'Committee Decision')}</span>
               </button>
            </div>

            {/* Attempt Selector Dropdown beside tabs */}
            {(historySnapshots.length > 0 || (cycle.current_attempt || 1) > 1) && (
               <div
                  className={`relative inline-flex items-center h-9 rounded-xl shadow-2xs transition shrink-0 mb-1 sm:mb-0 ${selectedAttempt === 'CURRENT'
                     ? 'bg-emerald-50/70 border border-emerald-300/90 hover:border-emerald-400 ring-2 ring-emerald-500/10'
                     : 'bg-amber-50/80 border border-amber-300 ring-2 ring-amber-400/20'
                     }`}
               >
                  <select
                     value={selectedAttempt}
                     onChange={(e) =>
                        setSelectedAttempt(
                           e.target.value === 'CURRENT' ? 'CURRENT' : Number(e.target.value)
                        )
                     }
                     className={`bg-transparent text-xs font-bold outline-none cursor-pointer appearance-none pl-3.5 pr-8 py-1.5 h-full ${selectedAttempt === 'CURRENT' ? 'text-emerald-950' : 'text-amber-950'
                        }`}
                  >
                     <option value="CURRENT" className="bg-white text-primary">
                        {t('star.monitoring.current_attempt_label', 'Attempt {{attempt}} (Active)', {
                           attempt: cycle.current_attempt || 1,
                        })}
                     </option>
                     {historySnapshots.map((snap) => (
                        <option key={snap.attempt} value={snap.attempt} className="bg-white text-primary">
                           {t('star.monitoring.archived_attempt_label', 'Attempt {{attempt}} (Archived)', {
                              attempt: snap.attempt,
                           })}
                        </option>
                     ))}
                  </select>
                  <span
                     className={`absolute inset-y-0 right-2.5 flex items-center pointer-events-none transition-colors ${selectedAttempt === 'CURRENT' ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                  >
                     <ChevronDown size={14} />
                  </span>
               </div>
            )}
         </div>

         {/* Historical Snapshot Notice Banner */}
         {selectedAttempt !== 'CURRENT' && activeSnapshot && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 shadow-2xs flex items-center justify-between gap-3 text-xs flex-wrap">
               <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs text-amber-700 bg-amber-100 border border-amber-300/60">
                     <FileClock size={16} className="stroke-[2.2]" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                     <p className="font-bold text-primary text-xs">
                        {t('star.monitoring.history_banner_title', 'Viewing Attempt {{attempt}} (Archived)', {
                           attempt: selectedAttempt,
                        })}
                     </p>
                     <p className="text-[11.5px] text-secondary font-medium leading-relaxed">
                        {t(
                           'star.monitoring.history_failed_desc',
                           'This attempt was archived after a re-audit was requested.'
                        )}
                     </p>
                  </div>
               </div>

               <button
                  type="button"
                  onClick={() => setSelectedAttempt('CURRENT')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer shrink-0 ml-auto leading-none"
               >
                  <span className="leading-none">{t('star.monitoring.view_active_attempt', 'View Active Attempt')}</span>
                  <ArrowRight size={13} className="text-white shrink-0" />
               </button>
            </div>
         )}

         {/* TAB 1: SAFETY COMPLIANCE (READ-ONLY EVALUATION TABLE WITH RFAC ACTION) */}
         {activeTab === 'SAFETY_COMPLIANCE' &&
            (!activeSnapshot && !isScSubmitted ? (
               (data?.cycle.current_attempt || 1) > 1 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Clock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.reaudit.in_progress_title', 'Re-Audit in progress')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t(
                           'star.reaudit.in_progress_desc',
                           'The laboratory is currently re-audit across Safety Compliance and Self-Audit.'
                        )}
                     </p>
                     {historySnapshots.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                           className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                           title={t('star.common.view_archived_attempt', 'View Archived Attempt')}
                        >
                           <FileClock size={15} />
                           <span className="leading-none">
                              {t('star.common.view_archived_attempt', 'View Archived Attempt')}
                           </span>
                        </button>
                     )}
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Clock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.common.awaiting_submission', 'Awaiting submission')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t(
                           'star.sc.empty_desc',
                           'Lab has not submitted the Safety Compliance self‑evaluation yet.'
                        )}
                     </p>
                  </div>
               )
            ) : (
               <div className="space-y-4">
                  {/* Executive SC Status Banner */}
                  {data && (
                     <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        {/* Zone 1: Status & Submission Metadata */}
                        <div className="flex items-center gap-2.5 min-w-[220px]">
                           {(() => {
                              const isScIncomplete = Boolean(
                                 activeSnapshot && !isSnapshotScSubmitted
                              );
                              const passedDateStr = activeSnapshot
                                 ? isScIncomplete
                                    ? activeSnapshot.reaudit_requested_at ||
                                    activeSnapshot.submitted_at ||
                                    activeSnapshot.created_at
                                    : Array.isArray(activeSnapshot.sc_snapshot)
                                       ? activeSnapshot.sc_snapshot.find((i: any) => i.submitted_at)
                                          ?.submitted_at ||
                                       activeSnapshot.sc_snapshot.find((i: any) => i.updated_at)
                                          ?.updated_at ||
                                       activeSnapshot.sc_snapshot.find((i: any) => i.created_at)
                                          ?.created_at
                                       : activeSnapshot.sc_snapshot?.submitted_at
                                 : data.cycle.sc_submitted_at ||
                                 data.items.find((i) => i.response?.submitted_at)?.response
                                    ?.submitted_at ||
                                 data.cycle.sc_passed_at;

                              return (
                                 <>
                                    <div
                                       className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${isScIncomplete
                                          ? 'bg-light-orange text-orange border-orange/20'
                                          : 'bg-light-green text-green border-green/20'
                                          }`}
                                    >
                                       {isScIncomplete ? (
                                          <Clock size={18} className="stroke-[2.2]" />
                                       ) : (
                                          <ShieldCheck size={18} className="stroke-[2.2]" />
                                       )}
                                    </div>
                                    <div className="justify-between">
                                       <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-primary">
                                             {isScIncomplete
                                                ? t(
                                                   'star.sc.incomplete_title',
                                                   'Safety Compliance Incomplete'
                                                )
                                                : t(
                                                   'star.sc.submitted_title',
                                                   'Safety Compliance Submitted'
                                                )}
                                          </span>
                                       </div>
                                       <p className="text-xs text-secondary mt-0.5">
                                          {passedDateStr
                                             ? `${isScIncomplete ? `${t('star.common.archived_on', 'Archived on')}: ` : ''}${formatDatetime(passedDateStr)}`
                                             : '15 Safety Compliance Items Compliant'}
                                       </p>
                                    </div>
                                 </>
                              );
                           })()}
                        </div>

                        {/* Zone 2: Compliance Metrics Counter Badges */}
                        <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 leading-none">
                           {/* Total Items */}
                           <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                              <span className="text-secondary font-medium">{t('star.common.total')}:</span>
                              <span className="font-bold text-primary">
                                 {activeSnapshot && !isSnapshotScSubmitted
                                    ? t('star.common.items_answered_count', { answered: scStats.answered, total: scStats.total })
                                    : `${scStats.total} ${t('star.common.items', 'Items')}`}
                              </span>
                           </div>

                           <div className="h-3.5 w-px bg-light-gray/80" />

                           {/* Compliant */}
                           <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                              <span className="font-medium text-secondary">{t('star.common.compliant_label', 'Compliant')}:</span>
                              <span>{scStats.compliant}</span>
                           </div>

                           {/* Violations */}
                           <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                              <span className="font-medium text-secondary">{t('star.common.violations_label', 'Violations')}:</span>
                              <span>{scStats.violations}</span>
                           </div>

                           {/* Open RTP */}
                           <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                              <span className="font-medium text-secondary">{t('star.common.open_rtp_label', 'Open RTP')}:</span>
                              <span>{scStats.openRtps}</span>
                           </div>
                        </div>
                     </div>
                  )}

                  {/* 15 Safety Compliance Evaluation Table */}
                  <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[1200px]">
                           {/* Table Header */}
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="py-3.5 px-3 w-12 text-center">
                                    {t('star.table.no', 'No.')}
                                 </th>
                                 <th className="py-3.5 px-4 border-l border-light-gray/50">
                                    {t('star.table.sc_item', 'Safety Compliance Item')}
                                 </th>
                                 <th className="py-3.5 px-3 w-[150px] min-w-[140px] text-center border-l border-light-gray/50">
                                    {t('star.table.evaluation', 'Evaluation')}
                                 </th>
                                 <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">
                                    {t('star.table.evidence_remark', 'Evidence & Remark')}
                                 </th>
                                 <th className="py-3.5 px-2 w-[115px] min-w-[105px] text-center border-l border-light-gray/50">
                                    {t('star.table.rtp', 'RTP')}
                                 </th>
                                 {!activeSnapshot && !isArchivedCycle && (
                                    <th className="py-3.5 px-3 w-[170px] min-w-[160px] text-center border-l border-light-gray/50">
                                       {t('star.table.action', 'Action')}
                                    </th>
                                 )}
                              </tr>
                           </thead>

                           {/* Table Body */}
                           <tbody className="divide-y divide-light-gray/60 text-xs">
                              {displayedScItems.map((item: any, index: number) => {
                                 const resp = item.response;
                                 const hasViolation = resp?.is_violate === true;
                                 const isNoViolation = resp?.is_violate === false;
                                 const rtp = resp?.rtp;

                                 const isBm =
                                    i18n.language === 'ms' ||
                                    i18n.language === 'bm' ||
                                    i18n.language?.startsWith('ms');
                                 const criterionText = isBm
                                    ? item.sc_item || item.sc_item_en
                                    : item.sc_item_en || item.sc_item;

                                 return (
                                    <tr
                                       key={item.sc_id}
                                       className="hover:bg-slate-50/50 transition"
                                    >
                                       {/* 1. Item Index */}
                                       <td className="py-3.5 px-3 align-top text-center font-bold text-primary tabular-nums w-12">
                                          {index + 1}
                                       </td>

                                       {/* 2. Safety Compliance Item Text */}
                                       <td className="py-3.5 px-4 align-top border-l border-light-gray/50">
                                          <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                             {criterionText}
                                          </p>
                                       </td>

                                       {/* 3. Evaluation Status Pill */}
                                       <td className="py-3.5 px-3 align-top text-center w-[150px] min-w-[140px] border-l border-light-gray/50">
                                          <div className="flex items-center justify-center">
                                             {hasViolation ? (
                                                <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-[120px] py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
                                                   <span>{t('star.common.violation', 'Violation')}</span>
                                                </span>
                                             ) : isNoViolation ? (
                                                <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-[120px] py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                                   <span>
                                                      {t('star.common.no_violation', 'No Violation')}
                                                   </span>
                                                </span>
                                             ) : (
                                                <span className="text-xs text-secondary/40 font-medium">
                                                   —
                                                </span>
                                             )}
                                          </div>
                                       </td>

                                       {/* 4. Evidence & Remark */}
                                       <td className="py-3.5 px-3.5 align-top w-[260px] min-w-[240px] border-l border-light-gray/50">
                                          {(() => {
                                             const ev = resp?.evidence_url
                                                ? parseEvidenceFile(resp.evidence_url)
                                                : null;
                                             const clean = resp?.remark
                                                ?.replace(
                                                   /\[\s*Flagged as violation by RFaC\s*\]/gi,
                                                   ''
                                                )
                                                .trim();

                                             if (!ev && !clean) {
                                                return (
                                                   <div className="text-center">
                                                      <span className="text-xs text-secondary/40 font-medium">
                                                         —
                                                      </span>
                                                   </div>
                                                );
                                             }
                                             return (
                                                <div className="space-y-2 w-full max-w-full min-w-0">
                                                   {/* Uploaded Evidence File */}
                                                   {ev && (
                                                      <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                                         <div className="group flex items-center justify-between gap-1 rounded-lg border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-2 py-1 text-xs text-primary transition shadow-2xs w-full min-w-0">
                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                                                               <Paperclip
                                                                  size={12}
                                                                  className="shrink-0 text-primary"
                                                               />
                                                               <a
                                                                  href={resolveAssetUrl(ev.url)}
                                                                  target="_blank"
                                                                  rel="noreferrer"
                                                                  className="font-medium truncate hover:underline hover:text-selected text-[11.5px] block min-w-0 flex-1"
                                                                  title={ev.name}
                                                               >
                                                                  {ev.name}
                                                               </a>
                                                            </div>
                                                            <a
                                                               href={resolveAssetUrl(ev.url)}
                                                               target="_blank"
                                                               rel="noreferrer"
                                                               className="text-secondary/50 hover:text-primary transition p-0.5 rounded hover:bg-light-gray/60 cursor-pointer shrink-0"
                                                               title={t('common.open_file_new_tab')}
                                                            >
                                                               <ExternalLink size={12} />
                                                            </a>
                                                         </div>
                                                      </div>
                                                   )}

                                                   {/* Remark Card */}
                                                   {clean && (
                                                      <div
                                                         className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${ev ? 'mt-1.5' : ''}`}
                                                      >
                                                         <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                            <MessageSquare
                                                               size={11}
                                                               className="text-slate-600 shrink-0"
                                                            />
                                                            <span>
                                                               {t('common.remark', 'Remark')}:
                                                            </span>
                                                         </div>
                                                         <p className="text-secondary pl-3">
                                                            {clean}
                                                         </p>
                                                      </div>
                                                   )}
                                                </div>
                                             );
                                          })()}
                                       </td>

                                       {/* 6. RTP (Eye icon + Status text, no dot) */}
                                       <td className="py-3.5 px-2 text-center align-top whitespace-nowrap w-[115px] min-w-[105px] border-l border-light-gray/50">
                                          {rtp ? (
                                             <button
                                                type="button"
                                                disabled={rtp.status === 'OPEN'}
                                                onClick={() => {
                                                   if (rtp.status === 'OPEN') return;
                                                   setSelectedRtp({
                                                      ...rtp,
                                                      statement_code: item.sc_code,
                                                      statement_text: item.sc_item,
                                                      statement_text_en: item.sc_item_en,
                                                      violation_remark:
                                                         item.response?.remark ||
                                                         rtp.violation_remark,
                                                   });
                                                   setRtpModalOpen(true);
                                                }}
                                                className={`inline-flex items-center justify-center gap-1.5 font-bold text-[10.5px] w-24 py-1 rounded-lg border transition shadow-2xs select-none ${rtp.status === 'VERIFIED'
                                                   ? 'bg-light-green text-green border-green/30 hover:bg-green/15 cursor-pointer active:scale-95'
                                                   : rtp.status === 'COMPLETED'
                                                      ? 'bg-light-purple text-purple border-purple/30 hover:bg-purple/15 cursor-pointer active:scale-95'
                                                      : 'bg-light-orange text-orange border-orange/30 opacity-60 cursor-not-allowed'
                                                   }`}
                                                title={
                                                   rtp.status === 'OPEN'
                                                      ? t(
                                                         'star.rtp.open_cannot_verify_tip',
                                                         'Awaiting laboratory submission before verification'
                                                      )
                                                      : t(
                                                         'star.common.click_view_rtp',
                                                         'Click to view & manage Corrective Action Plan'
                                                      )
                                                }
                                             >
                                                <Eye size={12} className="shrink-0" />
                                                <span>
                                                   {rtp.status === 'COMPLETED'
                                                      ? t('common.submitted', 'Submitted')
                                                      : rtp.status === 'VERIFIED'
                                                         ? t('star.common.status_verified', 'Verified')
                                                         : t('star.rtp.status_open', 'Open')}
                                                </span>
                                             </button>
                                          ) : (
                                             <span className="text-xs text-secondary/40 font-medium">
                                                —
                                             </span>
                                          )}
                                       </td>

                                       {/* 7. RFaC Action (Only rendered in active attempt) */}
                                       {!activeSnapshot && !isArchivedCycle && (
                                          <td className="py-3.5 px-3 align-top text-center w-[170px] min-w-[160px] border-l border-light-gray/50">
                                             <div className="flex items-center justify-center gap-1.5">
                                                {item.response?.is_flagged_by_rfac &&
                                                   rtp?.status !== 'VERIFIED' ? (
                                                   <button
                                                      type="button"
                                                      onClick={() => handleClearFlag(item)}
                                                      disabled={flaggingId === item.sc_id}
                                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-secondary hover:text-red hover:bg-light-red/40 border border-light-gray transition active:scale-95 cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
                                                      title={t('star.monitoring.remove_flag_tooltip')}
                                                   >
                                                      <RotateCcw size={11} />
                                                      <span>
                                                         {t('star.monitoring.remove_flag_btn', 'Remove Flag')}
                                                      </span>
                                                   </button>
                                                ) : !hasViolation ? (
                                                   <button
                                                      type="button"
                                                      onClick={() => handleFlagNonCompliant(item)}
                                                      disabled={flaggingId === item.sc_id}
                                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-red/40 bg-white text-red hover:bg-red hover:text-white transition active:scale-95 cursor-pointer shadow-2xs disabled:opacity-50 whitespace-nowrap"
                                                      title={t('star.monitoring.flag_violation_tooltip')}
                                                   >
                                                      {flaggingId === item.sc_id ? (
                                                         <Loader2
                                                            size={12}
                                                            className="animate-spin"
                                                         />
                                                      ) : (
                                                         <ShieldAlert size={12} />
                                                      )}
                                                      <span>{t('star.monitoring.flag_as_violation')}</span>
                                                   </button>
                                                ) : (
                                                   <span className="text-xs text-secondary/40 font-medium">
                                                      —
                                                   </span>
                                                )}
                                             </div>
                                          </td>
                                       )}
                                    </tr>
                                 );
                              })}
                           </tbody>
                        </table>
                     </div>
                  </div>
               </div>
            ))}

         {/* TAB 2: 02. SELF-AUDIT (FULL INSPECTION PREVIEW) */}
         {activeTab === 'SELF_AUDIT' &&
            (selfAuditLoading ? (
               <div className="flex h-64 flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-light-gray p-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                  <p className="text-xs font-medium text-secondary">
                     {t('common.loading_details') || 'Loading Self-Audit data...'}
                  </p>
               </div>
            ) : selfAuditError ? (
               <LoadError message={selfAuditError} onRetry={() => setTabReloadKey((k) => k + 1)} />
            ) : activeSnapshot && activeSnapshot.reaudit_stage === 'SAFETY_COMPLIANCE' ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                  <Lock size={48} className="mb-2 opacity-40 text-primary" />
                  <p className="text-lg font-bold text-secondary">
                     {t('star.self_audit.not_started_title', 'Self-Audit not started')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                     {t(
                        'star.self_audit.not_started_desc',
                        'This attempt was archived before reaching the Self-Audit stage.'
                     )}
                  </p>
               </div>
            ) : !activeSnapshot &&
               (!selfAuditData ||
                  !selfAuditData.summary?.is_submitted ||
                  selfAuditData.audit?.status !== 'SUBMITTED') ? (
               (data?.cycle.current_attempt || 1) > 1 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Clock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.reaudit.in_progress_title', 'Re-Audit in progress')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t(
                           'star.reaudit.in_progress_desc',
                           'The laboratory is currently re-audit across Safety Compliance and Self-Audit.'
                        )}
                     </p>
                     {historySnapshots.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                           className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                           title={t('star.common.view_archived_attempt', 'View Archived Attempt')}
                        >
                           <FileClock size={15} />
                           <span className="leading-none">
                              {t('star.common.view_archived_attempt', 'View Archived Attempt')}
                           </span>
                        </button>
                     )}
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Clock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.common.awaiting_submission', 'Awaiting submission')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star.self_audit.empty_desc', 'Awaiting Self-Audit start by laboratory')}
                     </p>
                  </div>
               )
            ) : (
               <div className="space-y-4">
                  {/* Executive Self-Audit Scorecard Header (Modular 3-Zone Banner) */}
                  {(() => {
                     const isSaIncomplete = Boolean(activeSnapshot && !isSnapshotSaSubmitted);
                     return (
                        <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                           {/* Zone 1: Status & Submission Metadata */}
                           <div className="flex items-center gap-2.5 min-w-[220px]">
                              <div
                                 className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${isSaIncomplete
                                    ? 'bg-light-orange text-orange border-orange/20'
                                    : 'bg-light-green text-green border-green/20'
                                    }`}
                              >
                                 {isSaIncomplete ? (
                                    <Clock size={18} className="stroke-[2.2]" />
                                 ) : (
                                    <FileCheck size={18} className="stroke-[2.2]" />
                                 )}
                              </div>
                              <div>
                                 <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-primary">
                                       {isSaIncomplete
                                          ? t('star.self_audit.incomplete_title', 'Self-Audit Incomplete')
                                          : t('star.self_audit.submitted_title', 'Self-Audit Submitted')}
                                    </span>
                                 </div>
                                 <p className="text-xs text-secondary mt-0.5">
                                    {(() => {
                                       const saDateStr = activeSnapshot
                                          ? isSaIncomplete
                                             ? activeSnapshot.reaudit_requested_at ||
                                             activeSnapshot.submitted_at ||
                                             activeSnapshot.created_at
                                             : (Array.isArray(activeSnapshot.self_audit_snapshot)
                                                ? activeSnapshot.self_audit_snapshot.find(
                                                   (i: any) => i.submitted_at
                                                )?.submitted_at ||
                                                activeSnapshot.self_audit_snapshot
                                                   .filter((i: any) => i.answered_at)
                                                   .sort(
                                                      (a: any, b: any) =>
                                                         new Date(b.answered_at).getTime() -
                                                         new Date(a.answered_at).getTime()
                                                   )[0]?.answered_at ||
                                                activeSnapshot.self_audit_snapshot.find(
                                                   (i: any) => i.response?.submitted_at
                                                )?.response?.submitted_at ||
                                                activeSnapshot.self_audit_snapshot.find(
                                                   (i: any) => i.response?.answered_at
                                                )?.response?.answered_at
                                                : activeSnapshot.self_audit_snapshot
                                                   ?.submitted_at) ||
                                             activeSnapshot.submitted_at ||
                                             activeSnapshot.reaudit_requested_at ||
                                             activeSnapshot.created_at
                                          : selfAuditData?.audit?.submitted_at ||
                                          (data as any)?.self_audit?.submitted_at ||
                                          (selfAuditData?.responses &&
                                             Object.values(selfAuditData.responses)
                                                .filter((r: any) => r?.answered_at)
                                                .sort(
                                                   (a: any, b: any) =>
                                                      new Date(b.answered_at).getTime() -
                                                      new Date(a.answered_at).getTime()
                                                )[0]?.answered_at) ||
                                          data?.cycle?.started_at;

                                       return saDateStr
                                          ? `${isSaIncomplete ? `${t('star.common.archived_on', 'Archived on')}: ` : ''}${formatDatetime(saDateStr)}`
                                          : '—';
                                    })()}
                                 </p>
                              </div>
                           </div>

                           {/* Zone 2: Compliance Metrics Counter Badges */}
                           <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 leading-none">
                              {/* Total Answered */}
                              <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                                 <span className="text-secondary font-medium">{t('star.common.total', 'Total')}:</span>
                                 <span className="font-bold text-primary">
                                    {isSaIncomplete
                                       ? t('star.common.items_answered_count', {
                                            answered: activeSaSummary?.answered_count ?? 0,
                                            total: activeSaSummary?.total_items ?? 158,
                                         })
                                       : `${activeSaSummary?.total_items ?? selfAuditData?.summary?.total_items ?? 158} ${t('star.common.items', 'Items')}`}
                                 </span>
                              </div>

                              <div className="h-3.5 w-px bg-light-gray/80" />

                              {/* Yes Compliant */}
                              <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                                 <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                                 <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                                 <span>
                                    {activeSaSummary?.yes_count ??
                                       selfAuditData?.summary?.yes_count ??
                                       0}
                                 </span>
                              </div>

                              {/* No RTP Triggers */}
                              <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                                 <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                                 <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                                 <span>
                                    {activeSaSummary?.no_count ??
                                       selfAuditData?.summary?.no_count ??
                                       0}
                                 </span>
                              </div>

                              {/* N/A */}
                              <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                                 <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                                 <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                                 <span className="text-primary">
                                    {activeSaSummary?.na_count ??
                                       selfAuditData?.summary?.na_count ??
                                       0}
                                 </span>
                              </div>

                              {/* Open RTP */}
                              <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap">
                                 <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                                 <span className="font-medium text-secondary">{t('star.common.open_rtp_label', 'Open RTP')}:</span>
                                 <span>{selfAuditRtpStats.open}</span>
                              </div>
                           </div>

                           {/* Zone 3: Self-Audit Rating & Rating Breakdown Modal Trigger */}
                           <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold leading-none shrink-0">
                                 <span className="text-secondary font-medium text-[11px]">
                                    {t('star.common.self_audit_rating', 'Self-Audit Rating')}:
                                 </span>
                                 {isSaIncomplete ? (
                                    <span className="text-secondary font-extrabold text-xs">—</span>
                                 ) : (
                                    <>
                                       <Star
                                          size={13}
                                          className="text-yellow fill-yellow shrink-0"
                                       />
                                       <span className="text-amber-950 font-extrabold text-xs">
                                          {activeSaSummary?.total_contribution !== undefined &&
                                             activeSaSummary?.total_contribution !== null
                                             ? Number(activeSaSummary.total_contribution).toFixed(2)
                                             : selfAuditData?.summary?.total_contribution !==
                                                undefined
                                                ? Number(
                                                   selfAuditData.summary.total_contribution
                                                ).toFixed(2)
                                                : '0.00'}
                                       </span>
                                    </>
                                 )}
                              </div>

                              {!isSaIncomplete && (
                                 <button
                                    type="button"
                                    onClick={() => setIsScoreModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                 >
                                    <Calculator size={13} />
                                    <span>{t('star.common.rating_breakdown')}</span>
                                 </button>
                              )}
                           </div>
                        </div>
                     );
                  })()}

                  {/* Filter Options Toolbar */}
                  <div className="bg-white p-4 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
                     {/* Search Input */}
                     <div className="relative min-w-[240px] flex-[1.5] flex">
                        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                           <Search size={16} />
                        </span>
                        <input
                           type="text"
                           placeholder={t(
                              'star.common.search_checklist_placeholder',
                              'Search checklist items, clauses...'
                           )}
                           value={selfAuditSearchQuery}
                           onChange={(e) => setSelfAuditSearchQuery(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
                        />
                     </div>

                     {/* Element Filter */}
                     <div className="relative flex-1 min-w-[200px] flex">
                        <select
                           value={selfAuditSelectedElement}
                           onChange={(e) => setSelfAuditSelectedElement(e.target.value)}
                           className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                        >
                           <option value="ALL">{t('star.common.all_10_elements', 'All 10 Elements')}</option>
                           {(selfAuditData?.elements || []).map((el) => (
                              <option key={el.element_id} value={el.element_id}>
                                 {el.element_code}: {el.element_name} ({Number(el.weightage) * 100}
                                 %)
                              </option>
                           ))}
                        </select>
                        <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                           <ChevronDown size={14} />
                        </span>
                     </div>

                     {/* Response Filter */}
                     <div className="relative flex-1 min-w-[140px] flex">
                        <select
                           value={selfAuditResponseFilter}
                           onChange={(e) => setSelfAuditResponseFilter(e.target.value as any)}
                           className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                        >
                           <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                           <option value="NO">
                              {t('star.common.no', 'No')} (
                              {activeSaSummary?.no_count ?? selfAuditData?.summary?.no_count ?? 0})
                           </option>
                           <option value="YES">
                              {t('star.common.yes', 'Yes')} (
                              {activeSaSummary?.yes_count ?? selfAuditData?.summary?.yes_count ?? 0}
                              )
                           </option>
                           <option value="N/A">
                              {t('common.not_applicable', 'N/A')} (
                              {activeSaSummary?.na_count ?? selfAuditData?.summary?.na_count ?? 0})
                           </option>
                        </select>
                        <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                           <ChevronDown size={14} />
                        </span>
                     </div>

                     {/* Clear Filter */}
                     {(selfAuditSelectedElement !== 'ALL' ||
                        selfAuditResponseFilter !== 'ALL' ||
                        selfAuditSearchQuery !== '') && (
                           <button
                              type="button"
                              onClick={() => {
                                 setSelfAuditSelectedElement('ALL');
                                 setSelfAuditResponseFilter('ALL');
                                 setSelfAuditSearchQuery('');
                              }}
                              className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                           >
                              {t('common.reset', 'Reset')}
                           </button>
                        )}
                  </div>

                  {/* 158 Checklist Inspection Table or Empty Filter State */}
                  {filteredSelfAuditItems.length === 0 ? (
                     <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                        <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                        <p className="text-lg font-bold text-secondary">
                           {t(
                              'star.common.no_checklist_items_match',
                              'No checklist items match the filter criteria.'
                           )}
                        </p>
                        <p className="text-sm font-medium text-secondary mt-1">
                           {t(
                              'common.try_clearing_filters',
                              'Try clearing filters or changing your search term.'
                           )}
                        </p>
                     </div>
                  ) : (
                     <div className="w-full rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                           <table className="w-full text-left border-collapse min-w-[1040px]">
                              <thead>
                                 <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                    <th className="py-3.5 pl-3 pr-2 w-10 text-center">
                                       {t('star.table.no', 'No.')}
                                    </th>
                                    <th className="py-3.5 px-2.5 w-[110px] min-w-[100px] max-w-[120px] border-x border-light-gray/50">
                                       {t('star.table.sub_element', 'Sub-Element')}
                                    </th>
                                    <th className="py-3.5 pl-2 pr-4 min-w-[185px] max-w-[260px]">
                                       {t('star.table.checklist_item', 'Checklist Item')}
                                    </th>
                                    <th className="py-3.5 px-4 min-w-[160px] max-w-[240px] border-x border-light-gray/50">
                                       {t('star.table.expected_evidence', 'Expected Evidence')}
                                    </th>
                                    <th className="py-3.5 px-3 w-24 text-center">{t('star.table.response')}</th>
                                    <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">
                                       {t('star.table.evidence_remark', 'Evidence & Remark')}
                                    </th>
                                    <th className="py-3.5 px-3 w-[115px] min-w-[105px] text-center border-l border-light-gray/50">
                                       RTP
                                    </th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-light-gray/70 text-xs text-primary">
                                 {filteredSelfAuditItems.map(({ item, response }, index) => {
                                    const ans = response?.audit_response;
                                    const rtp = response?.rtp;
                                    const rawEvidence = response?.audit_evidence_url;
                                    const evidenceFiles: Array<{ url: string; name: string }> = [];

                                    if (Array.isArray(rawEvidence)) {
                                       for (const it of rawEvidence) {
                                          if (typeof it === 'string') {
                                             evidenceFiles.push({
                                                url: it,
                                                name: it.split('/').pop() || 'Evidence',
                                             });
                                          } else if (it && typeof it === 'object') {
                                             const fileUrl = it.file_url || it.url || '';
                                             const fileName =
                                                it.original_name ||
                                                it.name ||
                                                fileUrl.split('/').pop() ||
                                                'Evidence';
                                             if (fileUrl)
                                                evidenceFiles.push({
                                                   url: fileUrl,
                                                   name: fileName,
                                                });
                                          }
                                       }
                                    } else if (typeof rawEvidence === 'string') {
                                       evidenceFiles.push({
                                          url: rawEvidence,
                                          name: rawEvidence.split('/').pop() || 'Evidence',
                                       });
                                    } else if (rawEvidence && typeof rawEvidence === 'object') {
                                       const fileUrl =
                                          (rawEvidence as any).file_url ||
                                          (rawEvidence as any).url ||
                                          '';
                                       const fileName =
                                          (rawEvidence as any).original_name ||
                                          (rawEvidence as any).name ||
                                          fileUrl.split('/').pop() ||
                                          'Evidence';
                                       if (fileUrl)
                                          evidenceFiles.push({ url: fileUrl, name: fileName });
                                    }

                                    const expectedEvidenceList: string[] = Array.isArray(
                                       item.expected_evidence
                                    )
                                       ? item.expected_evidence
                                       : [];

                                    const subElementSpanCount =
                                       monitoringSubElementSpans[index] ?? 1;
                                    const evidenceSpanCount = monitoringEvidenceSpans[index] ?? 1;

                                    return (
                                       <tr
                                          key={item.checklist_item_id}
                                          className="hover:bg-slate-50/50 transition"
                                       >
                                          {/* 1. Item Number */}
                                          <td className="py-3.5 pl-3 pr-2 align-top text-center font-bold text-primary tabular-nums w-10">
                                             {item.item_number}
                                          </td>

                                          {/* 2. Sub-Element (RowSpan Grouped) */}
                                          {subElementSpanCount > 0 && (
                                             <td
                                                rowSpan={subElementSpanCount}
                                                className="py-3.5 px-2.5 align-top font-bold text-[11.5px] text-primary border-x border-light-gray/50 w-[110px] min-w-[100px] max-w-[120px]"
                                             >
                                                <div className="sticky top-2 leading-snug break-words">
                                                   {item.sub_element_title || '—'}
                                                </div>
                                             </td>
                                          )}

                                          {/* 3. Requirement Clause */}
                                          <td className="py-3.5 pl-2 pr-4 align-top">
                                             <p className="text-xs font-semibold text-primary leading-relaxed break-words">
                                                {item.checklist_item}
                                             </p>
                                          </td>

                                          {/* 4. Expected Evidence (RowSpan Grouped) */}
                                          {evidenceSpanCount > 0 && (
                                             <td
                                                rowSpan={evidenceSpanCount}
                                                className="py-3.5 px-4 align-top border-x border-light-gray/50 bg-blue/10"
                                             >
                                                <div className="space-y-1.5 sticky top-2">
                                                   {expectedEvidenceList.length > 0 ? (
                                                      <ul className="list-disc pl-3.5 space-y-1 text-[11px] text-secondary leading-normal">
                                                         {expectedEvidenceList.map(
                                                            (evidence, eIdx) => (
                                                               <li
                                                                  key={eIdx}
                                                                  className="break-words"
                                                               >
                                                                  {evidence}
                                                               </li>
                                                            )
                                                         )}
                                                      </ul>
                                                   ) : (
                                                      <span className="text-xs text-secondary/50 font-medium italic">
                                                         {t(
                                                            'star.common.no_specific_evidence',
                                                            'General compliance documentation'
                                                         )}
                                                      </span>
                                                   )}
                                                </div>
                                             </td>
                                          )}

                                          {/* 5. Response Badge */}
                                          <td className="py-3.5 px-3 text-center align-top whitespace-nowrap w-24">
                                             {ans === 'YES' ? (
                                                <span className="inline-flex items-center justify-center font-bold text-green bg-light-green px-2.5 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                                                   <span>{t('star.common.yes', 'Yes')}</span>
                                                </span>
                                             ) : ans === 'NO' ? (
                                                <span className="inline-flex items-center justify-center font-bold text-red bg-light-red px-2.5 py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
                                                   <span>{t('star.common.no', 'No')}</span>
                                                </span>
                                             ) : ans === 'N/A' ? (
                                                <span className="inline-flex items-center justify-center font-bold text-secondary bg-slate-100 px-2.5 py-1.5 leading-none rounded-full text-xs border border-slate-200 whitespace-nowrap">
                                                   <span>{t('common.not_applicable', 'N/A')}</span>
                                                </span>
                                             ) : (
                                                <span className="text-secondary/40 font-medium">
                                                   —
                                                </span>
                                             )}
                                          </td>

                                          {/* 6. Evidence & Remark */}
                                          <td className="py-3.5 px-3.5 align-top w-[260px] min-w-[240px] border-l border-light-gray/50">
                                             <div className="space-y-2 w-full max-w-full min-w-0">
                                                {/* Uploaded Evidence Files */}
                                                {evidenceFiles.length > 0 && (
                                                   <div className="flex flex-col gap-1.5 pt-0.5 w-full min-w-0">
                                                      {evidenceFiles.map((file, idx) => (
                                                         <div
                                                            key={idx}
                                                            className="group flex items-center justify-between gap-1 rounded-lg border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-2 py-1 text-xs text-primary transition shadow-2xs w-full min-w-0"
                                                         >
                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                                                               <Paperclip
                                                                  size={12}
                                                                  className="shrink-0 text-primary"
                                                               />
                                                               <a
                                                                  href={resolveAssetUrl(file.url)}
                                                                  target="_blank"
                                                                  rel="noreferrer"
                                                                  className="font-medium truncate hover:underline hover:text-selected text-[11.5px] block min-w-0 flex-1"
                                                                  title={file.name}
                                                               >
                                                                  {file.name}
                                                               </a>
                                                            </div>
                                                            <div className="flex items-center gap-0.5 shrink-0">
                                                               <a
                                                                  href={resolveAssetUrl(file.url)}
                                                                  target="_blank"
                                                                  rel="noreferrer"
                                                                  className="text-secondary/50 hover:text-primary transition p-0.5 rounded hover:bg-light-gray/60 cursor-pointer"
                                                                  title={t('common.open_file_new_tab')}
                                                               >
                                                                  <ExternalLink size={12} />
                                                               </a>
                                                            </div>
                                                         </div>
                                                      ))}
                                                   </div>
                                                )}

                                                {/* Remark Card */}
                                                {response?.remark?.trim() && (
                                                   <div
                                                      className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${evidenceFiles.length > 0 ? 'mt-1.5' : ''}`}
                                                   >
                                                      <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                         <MessageSquare
                                                            size={11}
                                                            className="text-slate-600 shrink-0"
                                                         />
                                                         <span>
                                                            {t('common.remark', 'Remark')}:
                                                         </span>
                                                      </div>
                                                      <p className="text-secondary pl-3">
                                                         {response.remark.trim()}
                                                      </p>
                                                   </div>
                                                )}

                                                {/* Fallback if both empty */}
                                                {evidenceFiles.length === 0 &&
                                                   !response?.remark?.trim() && (
                                                      <div className="text-center">
                                                         <span className="text-xs text-secondary/40 font-medium">
                                                            —
                                                         </span>
                                                      </div>
                                                   )}
                                             </div>
                                          </td>

                                          {/* 8. Linked RTP (Eye icon + Status text, no dot) */}
                                          <td className="py-3.5 px-2 text-center align-top whitespace-nowrap w-[115px] min-w-[105px] border-l border-light-gray/50">
                                             {rtp ? (
                                                <button
                                                   type="button"
                                                   disabled={rtp.status === 'OPEN'}
                                                   onClick={() => {
                                                      if (rtp.status === 'OPEN') return;
                                                      setSelectedRtp({
                                                         ...rtp,
                                                         statement_code:
                                                            rtp.statement_code || item.item_number,
                                                         statement_text:
                                                            rtp.statement_text ||
                                                            item.checklist_item,
                                                         statement_text_en:
                                                            rtp.statement_text_en ||
                                                            item.checklist_item,
                                                         violation_remark:
                                                            rtp.violation_remark ||
                                                            response?.remark,
                                                      });
                                                      setRtpModalOpen(true);
                                                   }}
                                                   className={`inline-flex items-center justify-center gap-1.5 font-bold text-[10.5px] w-24 py-1 rounded-lg border transition shadow-2xs select-none ${rtp.status === 'VERIFIED'
                                                      ? 'bg-light-green text-green border-green/30 hover:bg-green/15 cursor-pointer active:scale-95'
                                                      : rtp.status === 'COMPLETED'
                                                         ? 'bg-light-purple text-purple border-purple/30 hover:bg-purple/15 cursor-pointer active:scale-95'
                                                         : 'bg-light-orange text-orange border-orange/30 opacity-60 cursor-not-allowed'
                                                      }`}
                                                   title={
                                                      rtp.status === 'OPEN'
                                                         ? t(
                                                            'star.rtp.open_cannot_verify_tip',
                                                            'Awaiting laboratory submission before verification'
                                                         )
                                                         : t(
                                                            'star.common.click_view_rtp',
                                                            'Click to view & manage Corrective Action Plan'
                                                         )
                                                   }
                                                >
                                                   <Eye size={12} className="shrink-0" />
                                                   <span>
                                                      {rtp.status === 'COMPLETED'
                                                         ? t(
                                                            'common.submitted',
                                                            'Submitted'
                                                         )
                                                         : rtp.status === 'VERIFIED'
                                                            ? t(
                                                               'star.common.status_verified',
                                                               'Verified'
                                                            )
                                                            : t('star.rtp.status_open', 'Open')}
                                                   </span>
                                                </button>
                                             ) : (
                                                <span className="text-xs text-secondary/40 font-medium">
                                                   —
                                                </span>
                                             )}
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
            ))}

         {/* TAB 3: CORRECTIVE ACTION PLAN (RTP) FULL ENTERPRISE MANAGEMENT */}
         {activeTab === 'RTP' &&
            (activeSnapshot ? (
               <RtpManagement
                  labId={labId || ''}
                  isRfacAuditor={true}
                  readOnly={true}
                  snapshotRtps={displayedSnapshotRtps || []}
               />
            ) : !isScSubmitted ? (
               (data?.cycle.current_attempt || 1) > 1 ? (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Clock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.reaudit.in_progress_title', 'Re-Audit in progress')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t(
                           'star.reaudit.in_progress_desc',
                           'The laboratory is currently re-audit across Safety Compliance and Self-Audit.'
                        )}
                     </p>
                     {historySnapshots.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                           className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                           title={t('star.common.view_archived_attempt', 'View Archived Attempt')}
                        >
                           <FileClock size={15} />
                           <span className="leading-none">
                              {t('star.common.view_archived_attempt', 'View Archived Attempt')}
                           </span>
                        </button>
                     )}
                  </div>
               ) : (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                     <Clock size={48} className="mb-2 opacity-40 text-primary" />
                     <p className="text-lg font-bold text-secondary">
                        {t('star.common.awaiting_submission', 'Awaiting submission')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t(
                           'star.sc.empty_desc',
                           'Lab has not submitted the Safety Compliance self‑evaluation yet.'
                        )}
                     </p>
                  </div>
               )
            ) : (stats?.rtp_summary?.total || 0) === 0 ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                  <CheckCircle2 size={48} className="mb-2 text-green opacity-70" />
                  <p className="text-lg font-bold text-secondary">
                     {t('star.rtp.no_action_required', 'No corrective action required')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                     {t(
                        'star.rtp.no_action_required_desc',
                        'All safety compliance items and checklist elements are compliant.'
                     )}
                  </p>
               </div>
            ) : (
               <RtpManagement
                  labId={labId || ''}
                  isRfacAuditor={true}
                  year={selectedYear || data?.cycle?.cycle_year}
                  readOnly={isArchivedCycle}
               />
            ))}

         {/* TAB 4: AUDIT VERIFICATION */}
         {activeTab === 'VERIFICATION_AUDIT' &&
            (verificationAuditLoading ? (
               <div className="flex h-64 flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-light-gray p-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                  <p className="text-xs font-medium text-secondary">
                     {t('common.loading_details') || 'Loading Verification Audit data...'}
                  </p>
               </div>
            ) : verificationAuditError || selfAuditError ? (
               <LoadError message={(verificationAuditError || selfAuditError)!} onRetry={() => setTabReloadKey((k) => k + 1)} />
            ) : (
               (() => {
                  // 1. If viewing an archived attempt snapshot
                  if (activeSnapshot) {
                     const isVerificationConducted =
                        (activeSnapshot.reaudit_stage === 'VERIFICATION_AUDIT' ||
                           activeSnapshot.reaudit_stage === 'COMMITTEE_DECISION' ||
                           !activeSnapshot.reaudit_stage) &&
                        Array.isArray(activeSnapshot.verification_snapshot) &&
                        activeSnapshot.verification_snapshot.length > 0;

                     if (!isVerificationConducted) {
                        return (
                           <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                              <Lock size={48} className="mb-2 opacity-40 text-primary" />
                              <p className="text-lg font-bold text-secondary">
                                 {t('star.verification.not_started_title', 'Audit Verification not started')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                                 {t(
                                    'star.verification.not_started_desc',
                                    'This attempt was archived before reaching the Audit Verification stage.'
                                 )}
                              </p>
                           </div>
                        );
                     }

                     const _assignedAuditor =
                        activeSnapshot.submitter ||
                        data?.verification_audit?.assigned_auditor ||
                        selfAuditData?.verification_audit?.assigned_auditor;
                     void _assignedAuditor;
                     const starRating =
                        activeSnapshot.star_rating !== undefined &&
                           activeSnapshot.star_rating !== null
                           ? Number(activeSnapshot.star_rating)
                           : 0;
                     const snapTotal =
                        (selfAuditData?.elements || []).reduce(
                           (acc: number, el: any) => acc + (el.checklist_items?.length || 0),
                           0
                        ) ||
                        (Array.isArray(activeSnapshot.verification_snapshot)
                           ? activeSnapshot.verification_snapshot.length
                           : 0) ||
                        158;
                     let snapYes = 0,
                        snapNo = 0,
                        snapNa = 0,
                        snapDiscrepancies = 0;
                     if (Array.isArray(activeSnapshot.verification_snapshot)) {
                        const saSnapMap = new Map<string, any>();
                        if (Array.isArray(activeSnapshot.self_audit_snapshot)) {
                           for (const sa of activeSnapshot.self_audit_snapshot) {
                              if (sa?.checklist_item_id) {
                                 saSnapMap.set(sa.checklist_item_id, sa);
                              }
                           }
                        }

                        activeSnapshot.verification_snapshot.forEach((r: any) => {
                           const rawV = r.verification_response;
                           const vAns =
                              typeof rawV === 'object' && rawV !== null
                                 ? rawV.audit_response
                                 : typeof rawV === 'string'
                                    ? rawV
                                    : null;
                           const rawS = r.self_response;
                           let sAns =
                              typeof rawS === 'object' && rawS !== null
                                 ? rawS.audit_response
                                 : typeof rawS === 'string'
                                    ? rawS
                                    : null;
                           if (!sAns && r.checklist_item_id) {
                              const saItem = saSnapMap.get(r.checklist_item_id);
                              if (saItem) {
                                 sAns =
                                    typeof saItem.response === 'object' && saItem.response !== null
                                       ? saItem.response.audit_response
                                       : saItem.response;
                              }
                           }

                           if (vAns === 'YES') snapYes++;
                           else if (vAns === 'NO') snapNo++;
                           else if (vAns === 'N/A') snapNa++;
                           if (sAns && vAns && sAns !== vAns) snapDiscrepancies++;
                        });
                     }
                     const snapAnswered = snapYes + snapNo + snapNa;
                     const isVerified =
                        Boolean(activeSnapshot.verification_submitted) &&
                        snapTotal > 0 &&
                        snapAnswered === snapTotal;
                     const isVerificationIncomplete = !isVerified;
                     const verifDateStr = isVerificationIncomplete
                        ? activeSnapshot.reaudit_requested_at ||
                        activeSnapshot.submitted_at ||
                        activeSnapshot.created_at
                        : activeSnapshot.submitted_at || activeSnapshot.created_at;
                     const submittedDate = verifDateStr
                        ? `${isVerificationIncomplete ? `${t('star.common.archived_on', 'Archived on')}: ` : ''}${formatDatetime(verifDateStr)}`
                        : '—';

                     return (
                        <div className="space-y-4">
                           {/* Executive Unified Header for Snapshot */}
                           <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                              <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                                 {/* Zone 1: Status & Outcome */}
                                 <div className="flex items-center gap-2.5 min-w-[220px]">
                                    <div
                                       className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${isVerified
                                          ? 'bg-light-green text-green border-green/20'
                                          : isVerificationIncomplete
                                             ? 'bg-light-orange text-orange border-orange/20'
                                             : 'bg-light-red text-red border-red/20'
                                          }`}
                                    >
                                       {isVerified ? (
                                          <UserCheck size={18} />
                                       ) : isVerificationIncomplete ? (
                                          <Clock size={18} />
                                       ) : (
                                          <ShieldAlert size={18} />
                                       )}
                                    </div>
                                    <div>
                                       <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-primary">
                                             {isVerified
                                                ? t('star.common.audit_verified', 'Audit Verified')
                                                : isVerificationIncomplete
                                                   ? t(
                                                      'star.verification.incomplete_title',
                                                      'Audit Verification Incomplete'
                                                   )
                                                   : t(
                                                      'star.common.audit_verification_failed',
                                                      'Audit Verification Failed'
                                                   )}
                                          </span>
                                       </div>
                                       <p className="text-xs text-secondary mt-0.5">
                                          {submittedDate}
                                       </p>
                                    </div>
                                 </div>

                                 {/* Zone 2: Compliance Metrics Counter Badges */}
                                 <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 leading-none shrink-0">
                                    {/* Total Items */}
                                    <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                                       <span className="text-secondary font-medium">
                                          {t('star.common.total', 'Total')}:
                                       </span>
                                       <span className="font-bold text-primary">
                                          {isVerificationIncomplete
                                             ? t('star.common.items_answered_count', { answered: snapAnswered, total: snapTotal })
                                             : `${snapTotal} ${t('star.common.items', 'Items')}`}
                                       </span>
                                    </div>

                                    <div className="h-3.5 w-px bg-light-gray/80" />

                                    {/* YES Compliant */}
                                    <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                                       <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                                       <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                                       <span>{snapYes}</span>
                                    </div>

                                    {/* NO */}
                                    <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                                       <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                                       <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                                       <span>{snapNo}</span>
                                    </div>

                                    {/* N/A */}
                                    <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                                       <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                                       <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                                       <span className="text-primary">{snapNa}</span>
                                    </div>

                                    {/* Revised if any */}
                                    {snapDiscrepancies > 0 && (
                                       <>
                                          <div
                                             className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap"
                                             title={t(
                                                'star.common.revised_tooltip',
                                                "Auditor's answer differs from the lab's self-audit answer"
                                             )}
                                          >
                                             <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                                             <span className="font-medium text-secondary">
                                                {t('star.common.revised', 'Revised')}:
                                             </span>
                                             <span>{snapDiscrepancies}</span>
                                          </div>
                                       </>
                                    )}
                                 </div>

                                 {/* Zone 3: Score Breakdown */}
                                 <div className="flex items-center gap-2 shrink-0">
                                    <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                                       <span className="text-secondary font-medium text-[11px]">
                                          {t(
                                             'star.common.auditor_verified_rating',
                                             'Auditor-Verified Rating'
                                          )}
                                          :
                                       </span>
                                       {isVerificationIncomplete ? (
                                          <span className="text-secondary font-extrabold text-xs">
                                             —
                                          </span>
                                       ) : (
                                          <>
                                             <Star
                                                size={13}
                                                className="text-yellow fill-yellow shrink-0"
                                             />
                                             <span className="text-amber-950 font-extrabold text-xs">
                                                {starRating.toFixed(2)}
                                             </span>
                                          </>
                                       )}
                                    </div>

                                    {!isVerificationIncomplete && (
                                       <button
                                          type="button"
                                          onClick={() => setIsScoreModalOpen(true)}
                                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                       >
                                          <Calculator size={13} />
                                          <span>{t('star.common.rating_breakdown')}</span>
                                       </button>
                                    )}
                                 </div>
                              </div>
                           </div>

                           {/* Filter Options Toolbar */}
                           <div className="bg-white p-4 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
                              {/* Search Input */}
                              <div className="relative min-w-[240px] flex-[1.5] flex">
                                 <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                                    <Search size={16} />
                                 </span>
                                 <input
                                    type="text"
                                    placeholder={t(
                                       'star.monitoring.search_verification_findings_placeholder',
                                       'Search checklist items, clauses, findings...'
                                    )}
                                    value={selfAuditSearchQuery}
                                    onChange={(e) => setSelfAuditSearchQuery(e.target.value)}
                                    className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
                                 />
                              </div>

                              {/* Element Filter */}
                              <div className="relative flex-1 min-w-[200px] flex">
                                 <select
                                    value={selfAuditSelectedElement}
                                    onChange={(e) => setSelfAuditSelectedElement(e.target.value)}
                                    className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                                 >
                                    <option value="ALL">{t('star.common.all_10_elements', 'All 10 Elements')}</option>
                                    {(selfAuditData?.elements || []).map((el) => (
                                       <option key={el.element_id} value={el.element_id}>
                                          {el.element_code}: {el.element_name} (
                                          {Number(el.weightage) * 100}%)
                                       </option>
                                    ))}
                                 </select>
                                 <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                                    <ChevronDown size={14} />
                                 </span>
                              </div>

                              {/* Response Filter */}
                              <div className="relative flex-1 min-w-[140px] flex">
                                 <select
                                    value={selfAuditResponseFilter}
                                    onChange={(e) =>
                                       setSelfAuditResponseFilter(e.target.value as any)
                                    }
                                    className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                                 >
                                    <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                                    <option value="DISCREPANCIES">
                                       {t('star.common.revised', 'Revised')} ({snapDiscrepancies})
                                    </option>
                                    <option value="NO">{t('star.common.no', 'No')} ({snapNo})</option>
                                    <option value="YES">{t('star.common.yes', 'Yes')} ({snapYes})</option>
                                    <option value="N/A">{t('common.not_applicable', 'N/A')} ({snapNa})</option>
                                 </select>
                                 <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                                    <ChevronDown size={14} />
                                 </span>
                              </div>

                              {/* Clear Filter */}
                              {(selfAuditSelectedElement !== 'ALL' ||
                                 selfAuditResponseFilter !== 'ALL' ||
                                 selfAuditSearchQuery !== '') && (
                                    <button
                                       type="button"
                                       onClick={() => {
                                          setSelfAuditSelectedElement('ALL');
                                          setSelfAuditResponseFilter('ALL');
                                          setSelfAuditSearchQuery('');
                                       }}
                                       className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                                    >
                                       {t('common.reset', 'Reset')}
                                    </button>
                                 )}
                           </div>

                           {/* 158-Item Side-by-Side Verification Findings Table (Read-Only) or Empty State */}
                           {filteredSnapshotVerificationItems.length === 0 ? (
                              <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                                 <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                                 <p className="text-lg font-bold text-secondary">
                                    {t(
                                       'star.common.no_checklist_items_match',
                                       'No checklist items match the filter criteria.'
                                    )}
                                 </p>
                                 <p className="text-sm font-medium text-secondary mt-1">
                                    {t(
                                       'common.try_clearing_filters',
                                       'Try clearing filters or changing your search term.'
                                    )}
                                 </p>
                              </div>
                           ) : (
                              <VerificationAuditTable
                                 items={filteredSnapshotVerificationItems}
                                 responses={snapshotVerificationResponsesMap}
                                 readOnly={true}
                                 onViewRtp={(rtp) => {
                                    setSelectedRtp(rtp);
                                    setRtpModalOpen(true);
                                 }}
                              />
                           )}
                        </div>
                     );
                  }

                  // 2. If viewing CURRENT attempt
                  const isSaSubmitted =
                     selfAuditData?.summary?.is_submitted ||
                     selfAuditData?.audit?.status === 'SUBMITTED';
                  const rtpTotal = data?.stats?.rtp_summary?.total || 0;
                  const rtpVerified = data?.stats?.rtp_summary?.verified || 0;
                  const hasUnverifiedRtps =
                     (rtpTotal > 0 && rtpVerified < rtpTotal) ||
                     Boolean(verificationAuditData?.has_unverified_rtps);

                  if (!isSaSubmitted) {
                     // If cycle is in Re-Audit Attempt > 1
                     if ((cycle.current_attempt || 1) > 1) {
                        return (
                           <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                              <Clock size={48} className="mb-2 opacity-40 text-primary" />
                              <p className="text-lg font-bold text-secondary">
                                 {t('star.reaudit.in_progress_title', 'Re-Audit in progress')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                                 {t(
                                    'star.common.awaiting_self_audit_desc',
                                    'Awaiting lab’s Self-Audit submission before Audit Verification can proceed.'
                                 )}
                              </p>
                              {historySnapshots.length > 0 && (
                                 <button
                                    type="button"
                                    onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                                    className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                                    title={t('star.common.view_archived_attempt', 'View Archived Attempt')}
                                 >
                                    <FileClock size={15} />
                                    <span className="leading-none">
                                       {t('star.common.view_archived_findings', 'View Archived Findings')}
                                    </span>
                                 </button>
                              )}
                           </div>
                        );
                     }

                     return (
                        <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                           <Lock size={48} className="mb-2 opacity-40 text-primary" />
                           <p className="text-lg font-bold text-secondary">
                              {t('star.verification.empty_title', 'Verification not started')}
                           </p>
                           <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                              {t(
                                 'star.common.awaiting_self_audit_desc',
                                 'Awaiting lab’s Self-Audit submission before audit verification can proceed.'
                              )}
                           </p>
                        </div>
                     );
                  }

                  if (hasUnverifiedRtps) {
                     return (
                        <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                           <ShieldAlert size={48} className="mb-2 opacity-40 text-primary" />
                           <p className="text-lg font-bold text-secondary">
                              {t('star.rtp.verification_required', 'RTP verification required')}
                           </p>
                           <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                              {t(
                                 'star.rtp.verification_required_desc',
                                 'Corrective Action Plan (RTP) from Safety Compliance and Self-Audit must be verified before an auditor can be assigned for Audit Verification.'
                              )}
                           </p>
                           <button
                              type="button"
                              onClick={() => setActiveTab('RTP')}
                              className="mt-4 inline-flex items-center justify-center rounded-xl bg-primary hover:bg-selected px-4 py-2 text-sm font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                           >
                              <span>{t('star.monitoring.review_open_rtps', 'Review & Verify Open RTPs')}</span>
                           </button>
                        </div>
                     );
                  }

                  const verificationAudit =
                     data?.verification_audit || selfAuditData?.verification_audit || null;
                  const assignedAuditor = verificationAudit?.assigned_auditor || null;
                  const isAuditorAssigned = Boolean(
                     verificationAudit?.assigned_auditor_id || assignedAuditor
                  );

                  if (isAuditorAssigned) {
                     const isVerified = Boolean(
                        cycle.current_stage === 'COMMITTEE_DECISION' ||
                        verificationAudit?.status === 'SUBMITTED'
                     );
                     const isFailed = Boolean(
                        (cycle.current_stage === 'SAFETY_COMPLIANCE' ||
                           cycle.current_stage === 'SELF_AUDIT') &&
                        cycle.reaudit_reason
                     );
                     const isPending = !isVerified && !isFailed;

                     const assignedAtDate = verificationAudit?.assigned_auditor_at
                        ? formatDatetime(verificationAudit.assigned_auditor_at)
                        : '—';

                     const failedAtDate = verificationAudit?.submitted_at
                        ? formatDatetime(verificationAudit.submitted_at)
                        : assignedAtDate;

                     const verifiedAtDate = verificationAudit?.submitted_at
                        ? formatDatetime(verificationAudit.submitted_at)
                        : verificationAudit?.assigned_auditor_at
                           ? formatDatetime(verificationAudit.assigned_auditor_at)
                           : '—';

                     return (
                        <div className="space-y-4">
                           {/* Executive Verification Audit Header (Modular 3-Zone Banner) */}
                           <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                              {/* Zone 1: Conditional Status & Timestamp */}
                              {isPending && (
                                 <div className="flex items-center gap-2.5 min-w-[220px]">
                                    <div className="h-9 w-9 rounded-xl bg-light-yellow text-yellow flex items-center justify-center shrink-0 border border-yellow/40">
                                       <Clock size={18} className="stroke-[2.2]" />
                                    </div>
                                    <div>
                                       <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-primary">
                                             {t(
                                                'star.verification.pending',
                                                'Verification Pending'
                                             )}
                                          </span>
                                       </div>
                                       <p className="text-xs text-secondary mt-0.5">
                                          {t('star.monitoring.auditor_assigned_on', 'Auditor assigned on')}{' '}
                                          {assignedAtDate}
                                       </p>
                                    </div>
                                 </div>
                              )}

                              {isFailed && (
                                 <div className="flex items-center gap-2.5 min-w-[220px]">
                                    <div className="h-9 w-9 rounded-xl bg-light-red text-red flex items-center justify-center shrink-0 border border-red/20">
                                       <ShieldAlert size={18} className="stroke-[2.2]" />
                                    </div>
                                    <div>
                                       <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-primary">
                                             {t(
                                                'star.common.audit_verification_failed',
                                                'Audit Verification Failed'
                                             )}
                                          </span>
                                          <span className="inline-flex items-center justify-center px-2.5 py-1.5 leading-none rounded-full text-xs font-bold bg-light-red text-red border border-red/20 whitespace-nowrap">
                                             {t(
                                                'star.common.re_audit_required',
                                                'Re-Audit Required'
                                             )}
                                          </span>
                                       </div>
                                       <p className="text-xs text-secondary mt-0.5">
                                          {t('star.monitoring.failed_at', 'Failed at')} {failedAtDate}
                                       </p>
                                    </div>
                                 </div>
                              )}

                              {isVerified && (
                                 <div className="flex items-center gap-2.5 min-w-[220px]">
                                    <div className="h-9 w-9 rounded-xl bg-light-green text-green flex items-center justify-center shrink-0 border border-green/20">
                                       <UserCheck size={18} className="stroke-[2.2]" />
                                    </div>
                                    <div>
                                       <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-primary">
                                             {t('star.common.audit_verified', 'Audit Verified')}
                                          </span>
                                       </div>
                                       <p className="text-xs text-secondary mt-0.5">
                                          {verifiedAtDate}
                                       </p>
                                    </div>
                                 </div>
                              )}

                              {/* Zone 2: Appointed Auditor Details or Compliance Metrics */}
                              {!isPending ? (
                                 <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 shrink-0">
                                    {/* Total Items */}
                                    <div className="h-6 flex items-center gap-1.5 px-2 text-xs leading-none">
                                       <span className="text-secondary font-medium">
                                          {t('star.common.total', 'Total')}:
                                       </span>
                                       <span className="font-bold text-primary">
                                          {verificationAuditData?.summary?.total_items || 158} Items
                                       </span>
                                    </div>

                                    <div className="h-3.5 w-px bg-light-gray/80" />

                                    {/* YES Compliant */}
                                    <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-green text-green text-xs font-bold leading-none border border-green/20 whitespace-nowrap">
                                       <span className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
                                       <span className="font-medium text-secondary">{t('star.common.yes', 'Yes')}:</span>
                                       <span>{verificationAuditData?.summary?.yes_count ?? 0}</span>
                                    </div>

                                    {/* NO */}
                                    <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-red text-red text-xs font-bold leading-none border border-red/20 whitespace-nowrap">
                                       <span className="w-1.5 h-1.5 rounded-full bg-red shrink-0" />
                                       <span className="font-medium text-secondary">{t('star.common.no', 'No')}:</span>
                                       <span>{verificationAuditData?.summary?.no_count ?? 0}</span>
                                    </div>

                                    {/* N/A */}
                                    <div className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-white text-secondary text-xs font-bold leading-none border border-light-gray whitespace-nowrap">
                                       <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 shrink-0" />
                                       <span className="font-medium text-secondary">{t('common.not_applicable', 'N/A')}:</span>
                                       <span className="text-primary">
                                          {verificationAuditData?.summary?.na_count ?? 0}
                                       </span>
                                    </div>

                                    {/* Revised if any */}
                                    {(verificationAuditData?.summary?.discrepancy_count ?? 0) >
                                       0 && (
                                          <>
                                             <div
                                                className="h-6 inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-light-orange text-orange text-xs font-bold leading-none border border-orange/20 whitespace-nowrap"
                                                title={t(
                                                   'star.common.revised_tooltip',
                                                   "Auditor's answer differs from the lab's self-audit answer"
                                                )}
                                             >
                                                <span className="w-1.5 h-1.5 rounded-full bg-orange shrink-0" />
                                                <span className="font-medium text-secondary">
                                                   {t('star.common.revised', 'Revised')}:
                                                </span>
                                                <span>
                                                   {verificationAuditData?.summary?.discrepancy_count}
                                                </span>
                                             </div>
                                          </>
                                       )}
                                 </div>
                              ) : (
                                 <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                                    {/* Appointed Auditor */}
                                    <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                       <span className="text-secondary font-medium">
                                          {t('star.common.appointed_auditor', 'Appointed Auditor')}:
                                       </span>
                                       <span className="font-bold text-primary">
                                          {assignedAuditor?.full_name || '—'}
                                       </span>
                                    </div>

                                    <div className="h-3.5 w-px bg-light-gray/80" />

                                    {/* Faculty (no border, no bg color) */}
                                    <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                       <span className="text-secondary font-medium">
                                          {t('common.faculty', 'Faculty')}:
                                       </span>
                                       <span className="font-semibold text-primary">
                                          {assignedAuditor?.faculty_name || '—'}
                                       </span>
                                    </div>

                                    {assignedAuditor?.email && (
                                       <>
                                          <div className="h-3.5 w-px bg-light-gray/80" />
                                          <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                             <span className="text-secondary font-medium">
                                                {t('common.email', 'Email')}:
                                             </span>
                                             <span className="font-semibold text-primary">
                                                {assignedAuditor.email}
                                             </span>
                                          </div>
                                       </>
                                    )}
                                 </div>
                              )}

                              {/* Zone 3: Conditional Action Buttons */}
                              <div className="flex items-center gap-2 shrink-0">
                                 {isSuperAdmin && (isPending || isFailed) && !isArchivedCycle && (
                                    <button
                                       type="button"
                                       onClick={() => setIsAssignModalOpen(true)}
                                       className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                    >
                                       <RotateCcw size={13} />
                                       <span>{t('star.auditor.reassign_auditor', 'Reassign Auditor')}</span>
                                    </button>
                                 )}

                                 {isVerified && (
                                    <>
                                       <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                                          <span className="text-secondary font-medium text-[11px]">
                                             {t(
                                                'star.common.auditor_verified_rating',
                                                'Auditor-Verified Rating'
                                             )}
                                             :
                                          </span>
                                          <Star
                                             size={13}
                                             className="text-yellow fill-yellow shrink-0"
                                          />
                                          <span className="text-amber-950 font-extrabold text-xs">
                                             {Number(
                                                verificationAuditData?.summary?.star_rating ??
                                                (data?.verification_audit as any)?.star_rating ??
                                                0
                                             ).toFixed(2)}
                                          </span>
                                       </div>

                                       <button
                                          type="button"
                                          onClick={() => setIsScoreModalOpen(true)}
                                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                       >
                                          <Calculator size={13} />
                                          <span>
                                             {t('star.common.rating_breakdown', 'Rating Breakdown')}
                                          </span>
                                       </button>
                                    </>
                                 )}
                              </div>
                           </div>

                           {isPending ? (
                              <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                                 <Clock size={48} className="mb-2 opacity-40 text-primary" />
                                 <p className="text-lg font-bold text-secondary">
                                    {t(
                                       'star.monitoring.awaiting_verification_findings_title',
                                       'Awaiting auditor verification findings'
                                    )}
                                 </p>
                                 <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                                    {t(
                                       'star.monitoring.awaiting_verification_findings_desc',
                                       'Cross-faculty auditor has been appointed and is currently conducting the evaluation across the 158 checklist items. Findings, score breakdown, and verification outcome will appear here once submitted.'
                                    )}
                                 </p>
                              </div>
                           ) : (
                              <>
                                 {/* Filter Options Toolbar */}
                                 <div className="bg-white p-4 rounded-2xl shadow-xs border border-light-gray flex flex-wrap items-center gap-3 w-full">
                                    {/* Search Input */}
                                    <div className="relative min-w-[240px] flex-[1.5] flex">
                                       <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary pointer-events-none">
                                          <Search size={16} />
                                       </span>
                                       <input
                                          type="text"
                                          placeholder={t(
                                             'star.monitoring.search_verification_findings_placeholder',
                                             'Search checklist items, clauses, findings...'
                                          )}
                                          value={selfAuditSearchQuery}
                                          onChange={(e) => setSelfAuditSearchQuery(e.target.value)}
                                          className="w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-2 text-primary text-xs focus:border-primary focus:outline-none transition"
                                       />
                                    </div>

                                    {/* Element Filter */}
                                    <div className="relative flex-1 min-w-[200px] flex">
                                       <select
                                          value={selfAuditSelectedElement}
                                          onChange={(e) =>
                                             setSelfAuditSelectedElement(e.target.value)
                                          }
                                          className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                                       >
                                          <option value="ALL">{t('star.common.all_10_elements', 'All 10 Elements')}</option>
                                          {(
                                             verificationAuditData?.elements ||
                                             selfAuditData?.elements ||
                                             []
                                          ).map((el) => (
                                             <option key={el.element_id} value={el.element_id}>
                                                {el.element_code}: {el.element_name} (
                                                {Number(el.weightage) * 100}%)
                                             </option>
                                          ))}
                                       </select>
                                       <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                                          <ChevronDown size={14} />
                                       </span>
                                    </div>

                                    {/* Response Filter */}
                                    <div className="relative flex-1 min-w-[140px] flex">
                                       <select
                                          value={selfAuditResponseFilter}
                                          onChange={(e) =>
                                             setSelfAuditResponseFilter(e.target.value as any)
                                          }
                                          className="w-full rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs focus:border-primary focus:outline-none transition font-medium cursor-pointer appearance-none"
                                       >
                                          <option value="ALL">{t('star.common.all_responses', 'All Responses')}</option>
                                          <option value="DISCREPANCIES">
                                             {t('star.common.revised', 'Revised')} (
                                             {verificationAuditData?.summary?.discrepancy_count ??
                                                0}
                                             )
                                          </option>
                                          <option value="NO">
                                             {t('star.common.no', 'No')} ({verificationAuditData?.summary?.no_count ?? 0})
                                          </option>
                                          <option value="YES">
                                             {t('star.common.yes', 'Yes')} ({verificationAuditData?.summary?.yes_count ?? 0})
                                          </option>
                                          <option value="N/A">
                                             {t('common.not_applicable', 'N/A')} ({verificationAuditData?.summary?.na_count ?? 0})
                                          </option>
                                       </select>
                                       <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                                          <ChevronDown size={14} />
                                       </span>
                                    </div>

                                    {/* Clear Filter */}
                                    {(selfAuditSelectedElement !== 'ALL' ||
                                       selfAuditResponseFilter !== 'ALL' ||
                                       selfAuditSearchQuery !== '') && (
                                          <button
                                             type="button"
                                             onClick={() => {
                                                setSelfAuditSelectedElement('ALL');
                                                setSelfAuditResponseFilter('ALL');
                                                setSelfAuditSearchQuery('');
                                             }}
                                             className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                                          >
                                             {t('common.reset', 'Reset')}
                                          </button>
                                       )}
                                 </div>

                                 {/* 158-Item Side-by-Side Verification Findings Table (Read-Only) or Empty State */}
                                 {filteredCurrentVerificationItems.length === 0 ? (
                                    <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                                       <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                                       <p className="text-lg font-bold text-secondary">
                                          {t(
                                             'star.common.no_checklist_items_match',
                                             'No checklist items match the filter criteria.'
                                          )}
                                       </p>
                                       <p className="text-sm font-medium text-secondary mt-1">
                                          {t(
                                             'common.try_clearing_filters',
                                             'Try clearing filters or changing your search term.'
                                          )}
                                       </p>
                                    </div>
                                 ) : (
                                    <VerificationAuditTable
                                       items={filteredCurrentVerificationItems}
                                       responses={currentVerificationResponsesMap}
                                       readOnly={true}
                                       onViewRtp={(rtp) => {
                                          setSelectedRtp(rtp);
                                          setRtpModalOpen(true);
                                       }}
                                    />
                                 )}
                              </>
                           )}
                        </div>
                     );
                  }

                  return (
                     <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                        <UserCheck size={48} className="mb-2 opacity-40 text-primary" />
                        <p className="text-lg font-bold text-secondary">
                           {t('star.monitoring.ready_for_assignment_title', 'Ready for auditor assignment')}
                        </p>
                        <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                           {t(
                              'star.monitoring.ready_for_assignment_desc',
                              'All prerequisite Safety Compliance, Self-Audit, and associated RTP submissions have been completed and submitted. A cross-faculty auditor may now be assigned for verification.'
                           )}
                        </p>
                        {isSuperAdmin && !isArchivedCycle && (
                           <button
                              type="button"
                              onClick={() => setIsAssignModalOpen(true)}
                              className="mt-4 inline-flex items-center justify-center rounded-xl bg-primary hover:bg-selected px-4 py-2 text-sm font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                           >
                              <span>{t('star.auditor.assign_auditor', 'Assign Auditor')}</span>
                           </button>
                        )}
                     </div>
                  );
               })()
            ))}

         {/* TAB 5: COMMITTEE DECISION (EMPTY STATE) */}
         {activeTab === 'COMMITTEE_DECISION' &&
            (verificationAuditError || selfAuditError ? (
               <LoadError message={(verificationAuditError || selfAuditError)!} onRetry={() => setTabReloadKey((k) => k + 1)} />
            ) : activeSnapshot ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                  <Lock size={48} className="mb-2 opacity-40 text-primary" />
                  <p className="text-lg font-bold text-secondary">
                     {t('star.committee.empty_title', 'Not yet ready for committee decision')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                     {t(
                        'star.committee.not_started_desc',
                        'This attempt was archived before reaching the Committee Decision stage.'
                     )}
                  </p>
               </div>
            ) : data.cycle.committee_decision ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm p-5 sm:p-6">
                  <div className="flex items-center gap-3">
                     <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-light-green text-green">
                        <CheckCircle2 size={24} />
                     </div>
                     <div>
                        <h2 className="text-lg font-bold text-primary">
                           {t('star.committee.decision_recorded_title', 'Committee decision recorded')}
                        </h2>
                        <p className="mt-1 text-xs font-medium text-secondary">
                           {t(
                              'star.committee.decision_recorded_desc',
                              'The committee’s final decision has been recorded.'
                           )}
                        </p>
                     </div>
                  </div>

                  <div className="mt-5 flex flex-col gap-4 rounded-xl border border-primary/15 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                     <div>
                        <p className="text-xs font-semibold text-secondary">
                           {t('star.common.final_awarded_rating', 'Final Awarded Rating')}
                        </p>
                        <p className="mt-0.5 text-3xl font-extrabold leading-tight text-primary">
                           {Number(data.cycle.committee_decision.awarded_star).toFixed(2)}{' '}
                           <span className="text-3xl text-yellow">★</span>
                        </p>
                     </div>
                     <div className="rounded-lg border border-light-gray bg-white px-4 py-3 sm:min-w-[290px]">
                        <p className="text-xs font-semibold text-secondary">
                           {t('star.common.validity_period', 'Award Validity')}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                           <span className="font-bold text-primary">
                              {formatCommitteeDate(
                                 data.cycle.committee_decision.valid_from.slice(0, 10)
                              )}
                           </span>
                           <span className="text-secondary">{t('star.common.to_connector', 'to')}</span>
                           <span className="font-bold text-primary">
                              {formatCommitteeDate(
                                 data.cycle.committee_decision.valid_until.slice(0, 10)
                              )}
                           </span>
                        </div>
                     </div>
                  </div>

                  <div className="mt-5 grid items-stretch gap-4 md:grid-cols-2">
                     <div className="rounded-xl border border-light-gray bg-slate-50 p-4">
                        <h3 className="flex items-center gap-2 border-b border-light-gray pb-2.5 text-base font-bold text-primary">
                           <ClipboardCheck size={17} className="text-primary" />
                           <span>{t('star.committee.decision_summary', 'Decision Summary')}</span>
                        </h3>
                        <div className="mt-3 space-y-2.5">
                           <div className="space-y-1">
                              <span className="block text-xs font-semibold text-secondary">
                                 {t('star.common.decision', 'Decision')}
                              </span>
                              <span className="inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border border-green/20 bg-light-green text-green whitespace-nowrap w-fit">
                                 {data.cycle.committee_decision.decision === 'AWARD_AS_PROPOSED'
                                    ? t('star.committee.award_as_proposed', 'Award As Proposed')
                                    : t('star.committee.change_star_rating', 'Change Star Rating')}
                              </span>
                           </div>
                           <div className="space-y-1">
                              <span className="text-xs font-semibold text-secondary">
                                 {t('star.common.proposed_star_rating', 'Proposed Star Rating')}
                              </span>
                              <span className="block text-sm font-bold text-primary">
                                 {Number(data.cycle.committee_decision.proposed_star).toFixed(2)} ★
                              </span>
                           </div>
                           {data.cycle.committee_decision.decision === 'CHANGE_STAR_RATING' && (
                              <div className="space-y-1 border-t border-light-gray pt-2.5">
                                 <span className="text-xs font-semibold text-secondary">
                                    {t('star.common.final_awarded_rating', 'Final Awarded Rating')}
                                 </span>
                                 <span className="block text-sm font-bold text-primary">
                                    {Number(data.cycle.committee_decision.awarded_star).toFixed(2)}{' '}
                                    ★
                                 </span>
                              </div>
                           )}
                        </div>
                     </div>

                     <div className="rounded-xl border border-light-gray bg-slate-50 p-4">
                        <h3 className="flex items-center gap-2 border-b border-light-gray pb-2.5 text-base font-bold text-primary">
                           <CalendarDays size={17} className="text-primary" />
                           <span>{t('star.committee.meeting_details', 'Committee Meeting Details')}</span>
                        </h3>
                        <div className="mt-3 space-y-2.5">
                           <div className="space-y-1">
                              <span className="text-xs font-semibold text-secondary">
                                 {t('star.common.meeting_date', 'Meeting Date')}
                              </span>
                              <span className="block text-sm font-bold text-primary">
                                 {formatCommitteeDate(
                                    data.cycle.committee_decision.meeting_date.slice(0, 10)
                                 )}
                              </span>
                           </div>
                           <div className="space-y-1">
                              <span className="text-xs font-semibold text-secondary block">
                                 {t('star.common.meeting_minutes_notes', 'Meeting Minutes')}
                              </span>
                              {(() => {
                                 const minutes = parseEvidenceFile(
                                    data.cycle.committee_decision.meeting_minutes
                                 );
                                 const minutesUrl =
                                    data.cycle.committee_decision.meeting_minutes?.trim();
                                 return minutes?.url ? (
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
                                 ) : minutesUrl ? (
                                    <a
                                       href={minutesUrl}
                                       target="_blank"
                                       rel="noreferrer"
                                       className="inline-flex max-w-full items-center gap-1 text-sm font-bold text-primary underline hover:text-selected"
                                    >
                                       <Paperclip size={13} className="shrink-0" />
                                       <span className="truncate">
                                          {t('star.committee.open_link', 'Open link')}
                                       </span>
                                    </a>
                                 ) : (
                                    <span className="block text-xs font-medium text-secondary/40">
                                       —
                                    </span>
                                 );
                              })()}
                           </div>
                           {data.cycle.committee_decision.remarks && (
                              <div className="pt-1">
                                 <p className="text-xs font-semibold text-secondary">
                                    {t('star.common.remark_label', 'Remark')}
                                 </p>
                                 <p className="mt-1 whitespace-pre-wrap text-sm font-medium leading-relaxed text-primary">
                                    {data.cycle.committee_decision.remarks}
                                 </p>
                              </div>
                           )}
                           {!data.cycle.committee_decision.remarks && (
                              <div className="pt-1">
                                 <p className="text-xs font-semibold text-secondary">
                                    {t('star.common.remark_label', 'Remark')}
                                 </p>
                                 <p className="mt-1 text-xs font-medium text-secondary/40">
                                    —
                                 </p>
                              </div>
                           )}
                        </div>
                     </div>

                     <div className="rounded-xl border border-light-gray bg-slate-50 p-4 md:col-span-2">
                        <h3 className="flex items-center gap-2 border-b border-light-gray pb-2.5 text-base font-bold text-primary">
                           <Clock size={17} className="text-primary" />
                           <span>{t('star.committee.audit_trail', 'Audit Trail')}</span>
                        </h3>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                           <div className="space-y-1">
                              <span className="text-xs font-semibold text-secondary">
                                 {t('star.common.recorded_by', 'Recorded By')}
                              </span>
                              <span className="block text-sm font-bold text-primary">
                                 {data.cycle.committee_decision.recorder?.full_name || '—'}{' '}
                                 {data.cycle.committee_decision.recorder?.email && (
                                    <span className="text-secondary text-xs font-normal">
                                       ({data.cycle.committee_decision.recorder.email})
                                    </span>
                                 )}
                              </span>
                           </div>
                           <div className="space-y-1">
                              <span className="text-xs font-semibold text-secondary">
                                 {t('star.common.recorded_at', 'Recorded At')}
                              </span>
                              <span className="block text-sm font-bold text-primary">
                                 {formatLocalizedDate(new Date(data.cycle.committee_decision.recorded_at))}
                                 {', '}
                                 {new Date(data.cycle.committee_decision.recorded_at).toLocaleTimeString('en-US', {
                                    hour: 'numeric',
                                    minute: '2-digit',
                                 })}
                              </span>
                           </div>
                        </div>
                     </div>
                  </div>
               </div>
            ) : cycle.current_stage !== 'COMMITTEE_DECISION' ||
               verificationAuditData?.verification_audit?.status !== 'SUBMITTED' ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                  <Lock size={48} className="mb-2 opacity-40 text-primary" />
                  <p className="text-lg font-bold text-secondary">
                     {t('star.committee.empty_title', 'Not yet ready for committee decision')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                     {t(
                        'star.committee.empty_desc',
                        'Awaiting completion of Audit Verification before committee decision can be recorded.'
                     )}
                  </p>
               </div>
            ) : isArchivedCycle ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                  <Lock size={48} className="mb-2 opacity-40 text-primary" />
                  <p className="text-lg font-bold text-secondary">
                     {t('star.committee.archived_none_title', 'No Committee Decision Recorded')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                     {t(
                        'star.committee.archived_none_desc',
                        'This past audit cycle concluded without a final Committee Decision endorsement.'
                     )}
                  </p>
               </div>
            ) : !isSuperAdmin ? (
               <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
                  <Lock size={48} className="mb-2 opacity-40 text-primary" />
                  <p className="text-lg font-bold text-secondary">
                     {t('star.committee.decision_pending', 'Committee decision pending')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1">
                     {t(
                        'star.committee.super_admin_only',
                        'Only a Super Admin can record the committee decision.'
                     )}
                  </p>
               </div>
            ) : (
               <form
                  className="rounded-2xl bg-white border border-light-gray shadow-sm p-6"
                  onSubmit={(event) => {
                     event.preventDefault();
                     openCommitteeConfirmation();
                  }}
               >
                  <div className="mb-4">
                     <h2 className="text-lg font-bold text-primary">
                        {t('star.committee.record_decision', 'Record Committee Decision')}
                     </h2>
                  </div>

                  <div className="rounded-xl border border-primary/15 bg-slate-50 p-4">
                     <p className="text-xs font-semibold text-secondary">
                        {t('star.common.proposed_star_rating', 'Proposed Star Rating')}
                     </p>
                     <p className="mt-0.5 text-3xl font-extrabold leading-tight text-primary">
                        {proposedCommitteeStar.toFixed(2)} <span className="text-3xl text-yellow">★</span>
                     </p>
                     <p className="mt-1 text-xs text-secondary">
                        {t(
                           'star.committee.calculated_from_verification',
                           'Calculated from the Audit Verification stage.'
                        )}
                     </p>
                  </div>

                  <div className="mt-5 space-y-2">
                     <label className="text-xs text-secondary font-semibold flex items-center gap-1">
                        <span>
                           {t('star.common.decision', 'Decision')} <span className="text-red">*</span>
                        </span>
                     </label>
                     <div className="grid gap-3 md:grid-cols-2">
                        <label
                           className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${committeeDecision === 'AWARD_AS_PROPOSED' ? 'border-primary bg-primary/5' : 'border-light-gray bg-white hover:bg-field'}`}
                        >
                           <input
                              type="radio"
                              name="committee-decision"
                              value="AWARD_AS_PROPOSED"
                              checked={committeeDecision === 'AWARD_AS_PROPOSED'}
                              onChange={() => setCommitteeDecision('AWARD_AS_PROPOSED')}
                              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                           />
                           <span>
                              <span>
                                 <span className="block text-sm font-bold text-primary">
                                    {t('star.committee.award_as_proposed', 'Award As Proposed')}
                                 </span>
                                 <span className="mt-1 block text-xs text-secondary">
                                    {t(
                                       'star.committee.award_as_proposed_desc',
                                       'Accept and award the proposed star rating of'
                                    )}{' '}
                                    {proposedCommitteeStar.toFixed(2)}.
                                 </span>
                              </span>
                           </span>
                        </label>
                        <label
                           className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${committeeDecision === 'CHANGE_STAR_RATING' ? 'border-primary bg-primary/5' : 'border-light-gray bg-white hover:bg-field'}`}
                        >
                           <input
                              type="radio"
                              name="committee-decision"
                              value="CHANGE_STAR_RATING"
                              checked={committeeDecision === 'CHANGE_STAR_RATING'}
                              onChange={() => setCommitteeDecision('CHANGE_STAR_RATING')}
                              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                           />
                           <span>
                              <span>
                                 <span className="block text-sm font-bold text-primary">
                                    {t('star.committee.change_star_rating', 'Change Star Rating')}
                                 </span>
                                 <span className="mt-1 block text-xs text-secondary">
                                    {t(
                                       'star.committee.change_star_rating_desc',
                                       'Award a different final star rating.'
                                    )}
                                 </span>
                              </span>
                           </span>
                        </label>
                     </div>
                  </div>

                  <div className="mt-5 space-y-2">
                     <div className="flex items-center justify-between">
                        <label
                           htmlFor="committee-awarded-star"
                           className="text-xs text-secondary font-semibold flex items-center gap-1"
                        >
                           <span>
                              {t('star.common.final_awarded_rating', 'Final Awarded Rating')}{' '}
                              <span className="text-red">*</span>
                           </span>
                        </label>
                        <span className="pr-8 text-xs text-secondary font-medium">
                           {t('star.committee.valid_rating_range', 'Valid from 1.00 to 6.00')}
                        </span>
                     </div>
                     <div className="flex items-center gap-3">
                        <input
                           id="committee-awarded-star"
                           type="number"
                           min="1"
                           max="6"
                           step="0.01"
                           pattern="^([1-5](\.\d{1,2})?|6(\.0{1,2})?)$"
                           required
                           readOnly={committeeDecision === 'AWARD_AS_PROPOSED'}
                           value={
                              committeeDecision === 'AWARD_AS_PROPOSED'
                                 ? proposedCommitteeStar.toFixed(2)
                                 : committeeAwardedStar
                           }
                           onChange={(event) => setCommitteeAwardedStar(event.target.value)}
                           placeholder={t('star.committee.rating_example', 'e.g. 4.50')}
                           className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:outline-none transition font-medium focus:border-primary"
                        />
                        <span className="text-xl text-yellow">★</span>
                     </div>
                  </div>

                  <div className="mt-5 space-y-2">
                     <label
                        htmlFor="committee-meeting-date"
                        className="text-xs text-secondary font-semibold flex items-center gap-1"
                     >
                        <span>
                           {t('star.committee.meeting_date', 'Committee Meeting Date')}{' '}
                           <span className="text-red">*</span>
                        </span>
                     </label>
                     <input
                        id="committee-meeting-date"
                        type="date"
                        required
                        value={committeeMeetingDate}
                        onChange={(event) => setCommitteeMeetingDate(event.target.value)}
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:outline-none transition font-medium focus:border-primary"
                     />
                  </div>

                  <div className="mt-5 space-y-3">
                     <label className="text-xs text-secondary font-semibold flex items-center gap-1">
                        <span>{t('star.common.meeting_minutes_notes', 'Meeting Minutes')}</span>
                     </label>
                     <div className="flex w-full rounded-xl border border-light-gray bg-white p-1.5">
                        <button
                           type="button"
                           onClick={() => setCommitteeMinutesMode('FILE')}
                           className={`cursor-pointer flex-1 rounded-lg px-3 py-2 text-xs font-bold transition ${committeeMinutesMode === 'FILE' ? 'bg-primary text-white shadow-xs' : 'text-secondary hover:bg-field'}`}
                        >
                           {t('star.committee.upload_file', 'Upload File')}
                        </button>
                        <button
                           type="button"
                           onClick={() => setCommitteeMinutesMode('URL')}
                           className={`cursor-pointer flex-1 rounded-lg px-3 py-2 text-xs font-bold transition ${committeeMinutesMode === 'URL' ? 'bg-primary text-white shadow-xs' : 'text-secondary hover:bg-field'}`}
                        >
                           {t('star.committee.enter_link', 'Enter Link')}
                        </button>
                     </div>
                     {committeeMinutesMode === 'FILE' ? (
                        <div>
                           {committeeMinutesFile ? (
                              <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-field/60 px-3 py-2.5 text-xs text-primary transition shadow-2xs hover:border-primary/40 hover:bg-white">
                                 <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                                    <Paperclip size={13} className="shrink-0 text-primary" />
                                    <button
                                       type="button"
                                       onClick={() =>
                                          openCommitteeMinutesFile(committeeMinutesFile)
                                       }
                                       className="block min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-medium text-primary hover:text-selected hover:underline"
                                       title={committeeMinutesFile.name}
                                    >
                                       {committeeMinutesFile.name}
                                    </button>
                                 </div>
                                 <div className="flex shrink-0 items-center gap-1">
                                    <button
                                       type="button"
                                       onClick={() =>
                                          openCommitteeMinutesFile(committeeMinutesFile)
                                       }
                                       className="cursor-pointer rounded p-1 text-secondary/70 transition hover:bg-light-gray/60 hover:text-primary"
                                       title={t('common.open_file_new_tab', 'Open file in new tab')}
                                    >
                                       <ExternalLink size={13} />
                                    </button>
                                    <button
                                       type="button"
                                       onClick={() => setCommitteeMinutesFile(null)}
                                       className="ml-1 cursor-pointer rounded p-1 text-secondary/70 transition hover:bg-light-red/30 hover:text-red"
                                       title={t('common.remove_file', 'Remove file')}
                                    >
                                       <X size={13} />
                                    </button>
                                 </div>
                              </div>
                           ) : (
                              <div className="relative flex cursor-pointer items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-light-gray bg-slate-50/50 px-4 py-5 transition hover:border-primary group">
                                 <FileUp
                                    size={20}
                                    className="shrink-0 text-secondary transition-colors group-hover:text-primary"
                                 />
                                 <span className="truncate text-sm font-semibold text-secondary transition-colors group-hover:text-primary">
                                    {t('common.select_or_drop_file', 'Select or drop file here')}
                                 </span>
                                 <input
                                    type="file"
                                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                                    className="absolute inset-0 cursor-pointer opacity-0"
                                    onChange={(event) =>
                                       setCommitteeMinutesFile(event.target.files?.[0] || null)
                                    }
                                 />
                              </div>
                           )}
                        </div>
                     ) : (
                        <div>
                           <input
                              type="url"
                              value={committeeMinutes}
                              onChange={(event) => setCommitteeMinutes(event.target.value)}
                              placeholder="https://example.com/meeting-minutes"
                              aria-invalid={committeeMinutesUrlError}
                              className={`w-full rounded-xl border bg-white px-4 py-3 text-primary text-sm focus:outline-none transition font-medium ${committeeMinutesUrlError ? 'border-red focus:border-red' : 'border-light-gray focus:border-primary'}`}
                           />
                           {committeeMinutesUrlError && (
                              <p className="mt-1 text-xs font-semibold text-red">
                                 {t(
                                    'star.committee.invalid_url',
                                    'Enter a valid HTTP or HTTPS URL.'
                                 )}
                              </p>
                           )}
                        </div>
                     )}
                  </div>

                  <div className="mt-5 space-y-2">
                     <label
                        htmlFor="committee-remarks"
                        className="text-xs text-secondary font-semibold flex items-center gap-1"
                     >
                        <span>{t('star.common.remark_label', 'Remark')}</span>
                     </label>
                     <textarea
                        id="committee-remarks"
                        value={committeeRemarks}
                        onChange={(event) => setCommitteeRemarks(event.target.value)}
                        rows={4}
                        placeholder={t(
                           'star.committee.remarks_placeholder',
                           'Enter any additional remarks...'
                        )}
                        className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:outline-none transition font-medium focus:border-primary"
                     />
                  </div>
                  <div className="mt-5 flex justify-end">
                     <button
                        type="submit"
                        disabled={committeeSubmitting}
                        className="inline-flex items-center gap-2 rounded-xl bg-primary hover:bg-selected px-4 py-2.5 text-sm font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                     >
                        {t('star.committee.record_decision', 'Record Committee Decision')}
                     </button>
                  </div>
               </form>
            ))}

         {/* Quick RTP Inspection & Verification Modal */}
         {rtpModalOpen && selectedRtp && (
            <RtpModal
               isOpen={rtpModalOpen}
               onClose={() => {
                  setRtpModalOpen(false);
                  setSelectedRtp(null);
               }}
               rtp={selectedRtp}
               labId={labId || ''}
               isRfacReviewer={!activeSnapshot && !isArchivedCycle}
               readOnly={Boolean(activeSnapshot) || isArchivedCycle}
               onRtpUpdated={() => {
                  setRtpModalOpen(false);
                  setSelectedRtp(null);
                  void reloadData();
               }}
            />
         )}

         {/* 10-Element Score Breakdown Modal */}
         {isScoreModalOpen &&
            (() => {
               const isVerificationTab = activeTab === 'VERIFICATION_AUDIT';
               if (isVerificationTab) {
                  const rawVerifiedScores = activeSnapshot
                     ? Array.isArray(activeSnapshot.scores_snapshot)
                        ? activeSnapshot.scores_snapshot
                        : activeSnapshot.scores_snapshot?.element_scores || []
                     : verificationAuditData?.verification_audit?.scores?.length
                        ? verificationAuditData.verification_audit.scores
                        : (verificationAuditData as any)?.scores?.length
                           ? (verificationAuditData as any).scores
                           : verificationAuditData?.self_audit?.scores?.length
                              ? verificationAuditData.self_audit.scores
                              : selfAuditData?.element_scores || [];

                  const verifiedScores = (rawVerifiedScores || []).map((s: any) => ({
                     ...s,
                     element_id: s.element_id || s.element?.element_id,
                     element_code: s.element_code || s.element?.element_code || '',
                     element_name: s.element_name || s.element?.element_name || '',
                     weightage:
                        s.weightage !== undefined
                           ? Number(s.weightage)
                           : Number(s.element?.weightage || 0),
                     total_original_list:
                        s.total_original_list !== undefined
                           ? Number(s.total_original_list)
                           : s.element?.total_original_list !== undefined
                              ? Number(s.element.total_original_list)
                              : Number(s.total_list_after_deduct_na || 0) + Number(s.num_of_na || 0),
                     num_of_na: Number(s.num_of_na || 0),
                     total_list_after_deduct_na: Number(s.total_list_after_deduct_na || 0),
                     num_yes_only: Number(s.num_yes_only || 0),
                     percentage_yes: Number(s.percentage_yes || 0),
                     rating: Number(s.rating || 0),
                     contribution_rating: Number(s.contribution_rating || 0),
                  }));

                  const verifiedRating = activeSnapshot
                     ? activeSnapshot.star_rating !== undefined &&
                        activeSnapshot.star_rating !== null
                        ? Number(activeSnapshot.star_rating)
                        : 0
                     : Number(
                        verificationAuditData?.summary?.star_rating ??
                        verificationAuditData?.verification_audit?.star_rating ??
                        (data?.verification_audit as any)?.star_rating ??
                        0
                     );

                  return (
                     <SelfAuditScoreModal
                        isOpen={isScoreModalOpen}
                        onClose={() => setIsScoreModalOpen(false)}
                        elementScores={verifiedScores}
                        totalContribution={verifiedRating}
                        starRating={verifiedRating}
                        starTier={`${verifiedRating.toFixed(2)} ★`}
                        title={t(
                           'star.common.auditor_verified_breakdown_title',
                           'Auditor-Verified Rating Breakdown'
                        )}
                        ratingLabel={t('star.common.auditor_verified_rating', 'Auditor-Verified Rating')}
                        ratingHint={t(
                           'star.common.auditor_verified_rating_hint',
                           "Calculated from the auditor's verification findings, submitted for final STAR Committee endorsement."
                        )}
                     />
                  );
               }

               // Self-Audit Tab (Tab 2)
               const saScores = activeSnapshot
                  ? snapshotSelfAuditScores.scores
                  : selfAuditData?.element_scores || [];
               const saTotal = activeSnapshot
                  ? snapshotSelfAuditScores.total_contribution
                  : Number(selfAuditData?.summary?.total_contribution || 0);
               const saRating = activeSnapshot
                  ? snapshotSelfAuditScores.star_rating
                  : Number(selfAuditData?.summary?.star_rating || 0);
               const saTier = activeSnapshot
                  ? snapshotSelfAuditScores.star_tier
                  : selfAuditData?.summary?.star_tier || '0.00 ★';

               return (
                  <SelfAuditScoreModal
                     isOpen={isScoreModalOpen}
                     onClose={() => setIsScoreModalOpen(false)}
                     elementScores={saScores}
                     totalContribution={saTotal}
                     starRating={saRating}
                     starTier={saTier}
                     title={t('star.common.self_audit_breakdown_title', 'Self-Audit Rating Breakdown')}
                     ratingLabel={t('star.common.self_audit_rating', 'Self-Audit Rating')}
                     ratingHint={t(
                        'star.common.self_audit_rating_hint',
                        'Calculated based on the self-audit responses and subject to audit verification and committee approval.'
                     )}
                  />
               );
            })()}

         <ConfirmModal
            open={isCommitteeConfirmOpen}
            variant="primary"
            title={t('star.committee.confirm_title', 'Confirm Record Committee Decision?')}
            message={
               <div className="space-y-3 text-center">
                  <p className="text-sm text-secondary">
                     {t(
                        'star.committee.confirm_message',
                        'Please check the final rating and validity dates before recording the decision.'
                     )}
                  </p>
                  <div className="rounded-2xl border border-light-gray bg-field p-4 space-y-2 text-xs text-left">
                     <div className="flex justify-between gap-4 py-1 border-b border-light-gray">
                        <span className="text-secondary">{t('star.common.decision', 'Decision')}</span>
                        <span className="text-right font-bold text-primary">
                           {committeeDecision === 'AWARD_AS_PROPOSED'
                              ? t('star.committee.award_as_proposed', 'Award As Proposed')
                              : t('star.committee.change_star_rating', 'Change Star Rating')}
                        </span>
                     </div>
                     <div className="flex justify-between gap-4 py-1 border-b border-light-gray">
                        <span className="text-secondary">
                           {t('star.common.final_awarded_rating', 'Final Awarded Rating')}
                        </span>
                        <span className="text-right font-bold text-primary">
                           {Number.isFinite(finalCommitteeStar)
                              ? finalCommitteeStar.toFixed(2)
                              : '—'}{' '}
                           ★
                        </span>
                     </div>
                     <div className="flex justify-between gap-4 py-1 border-b border-light-gray">
                        <span className="text-secondary">{t('star.common.valid_from', 'Valid From')}</span>
                        <span className="text-right font-bold text-primary">
                           {formatCommitteeDate(committeeMeetingDate)}
                        </span>
                     </div>
                     <div className="flex justify-between gap-4 py-1">
                        <span className="text-secondary">{t('common.valid_until', 'Valid Until')}</span>
                        <span className="text-right font-bold text-primary">
                           {formatCommitteeDate(committeeValidUntil)}
                        </span>
                     </div>
                  </div>
               </div>
            }
            confirmLabel={t('star.committee.confirm_decision', 'Confirm Decision')}
            cancelLabel={t('common.cancel', 'Cancel')}
            loading={committeeSubmitting}
            onConfirm={() => void handleCommitteeDecision()}
            onCancel={() => setIsCommitteeConfirmOpen(false)}
         />

         {/* Flag as Violation Confirmation Modal */}
         <ConfirmModal
            open={Boolean(itemToFlag)}
            variant="warning"
            title={t('star.sc.confirm_flag_violation_title', 'Flag Item as Violation?')}
            message={
               itemToFlag ? (
                  <p className="text-sm text-secondary leading-relaxed px-1">
                     <Trans
                        i18nKey="star.monitoring.confirm_flag_desc"
                        values={{ code: itemToFlag.sc_code }}
                        components={{ b: <span className="font-bold text-primary" /> }}
                     />
                  </p>
               ) : null
            }
            confirmLabel={t('star.sc.confirm_flag_btn', 'Yes, Flag as Violation')}
            cancelLabel={t('common.cancel', 'Cancel')}
            loading={Boolean(flaggingId && itemToFlag && flaggingId === itemToFlag.sc_id)}
            onConfirm={executeFlagViolation}
            onCancel={() => setItemToFlag(null)}
         />

         {/* Restore Compliance / Clear Flag Confirmation Modal */}
         <ConfirmModal
            open={Boolean(itemToClear)}
            variant="warning"
            title={t('star.sc.confirm_clear_flag_title', 'Remove Violation Flag?')}
            message={
               itemToClear ? (
                  <p className="text-sm text-secondary leading-relaxed px-1">
                     {t(
                        'star.sc.confirm_clear_flag_desc',
                        'This will remove the violation flag for {{code}} and remove its associated Corrective Action Plan (RTP). Do you want to proceed?',
                        { code: itemToClear.sc_code }
                     )}
                  </p>
               ) : null
            }
            confirmLabel={t('star.sc.confirm_clear_flag_btn', 'Yes, Remove Flag')}
            cancelLabel={t('common.cancel', 'Cancel')}
            loading={Boolean(flaggingId && itemToClear && flaggingId === itemToClear.sc_id)}
            onConfirm={executeClearFlag}
            onCancel={() => setItemToClear(null)}
         />

         {/* Verification Audit History Modal */}
         {isVerificationHistoryModalOpen && (
            <VerificationAuditHistoryModal
               isOpen={isVerificationHistoryModalOpen}
               onClose={() => setIsVerificationHistoryModalOpen(false)}
               historySnapshots={historySnapshots}
               elements={selfAuditData?.elements || []}
               labName={data?.lab?.lab_name || selfAuditData?.lab?.lab_name || 'Laboratory'}
            />
         )}

         {/* Assign Cross-PTj Auditor Modal */}
         <AssignAuditorModal
            isOpen={isAssignModalOpen}
            onClose={() => setIsAssignModalOpen(false)}
            labId={labId || ''}
            labName={data?.lab?.lab_name || selfAuditData?.lab?.lab_name || 'Laboratory'}
            facultyName={data?.lab?.faculty_name || selfAuditData?.lab?.faculty_name || ''}
            departmentName={data?.lab?.department_name || selfAuditData?.lab?.department_name || ''}
            location={data?.lab?.location || selfAuditData?.lab?.location || ''}
            currentAssignedAuditorId={
               data?.verification_audit?.assigned_auditor_id ||
               selfAuditData?.verification_audit?.assigned_auditor_id ||
               null
            }
            currentAssignedAuditor={
               data?.verification_audit?.assigned_auditor ||
               selfAuditData?.verification_audit?.assigned_auditor ||
               null
            }
            onAssigned={handleAuditorAssigned}
         />

         {/* Super Admin Request Re-Audit Modal */}
         {isReauditModalOpen && data && (
            <RequestReauditModal
               isOpen={isReauditModalOpen}
               onClose={() => setIsReauditModalOpen(false)}
               onConfirm={handleRequestReaudit}
               isSubmitting={isReauditSubmitting}
               labName={data.lab.lab_name}
               facultyName={data.lab.faculty_name}
               departmentName={data.lab.department_name}
               location={data.lab.location}
               currentAttempt={data.cycle.current_attempt || 1}
               currentStage={data.cycle.current_stage}
            />
         )}
      </div>
   );
}