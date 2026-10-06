import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Award,
   Building2,
   Calculator,
   Check,
   CheckCircle2,
   ChevronDown,
   ChevronLeft,
   Clock,
   ExternalLink,
   Eye,
   FileCheck,
   FileClock,
   FileSpreadsheet,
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
} from 'lucide-react';
import {
   getSafetyComplianceOverview,
   getSelfAuditOverview,
   getVerificationAuditOverview,
   getAuditHistory,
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

type ActiveTab = 'SAFETY_COMPLIANCE' | 'SELF_AUDIT' | 'VERIFICATION_AUDIT' | 'COMMITTEE_ENDORSEMENT' | 'RTP';

export default function StarLabMonitoringPage() {
   const { t, i18n } = useTranslation();
   const { labId } = useParams<{ labId: string }>();
   const navigate = useNavigate();
   const [searchParams] = useSearchParams();

   const [data, setData] = useState<SafetyComplianceOverviewResponse | null>(null);
   const [historySnapshots, setHistorySnapshots] = useState<StarAuditHistoryItem[]>([]);
   const [selectedAttempt, setSelectedAttempt] = useState<number | 'CURRENT'>('CURRENT');
   const [loading, setLoading] = useState(true);
   const [errorMsg, setErrorMsg] = useState('');

   const tabQuery = searchParams.get('tab') as ActiveTab | null;
   const validTabs: ActiveTab[] = ['SAFETY_COMPLIANCE', 'SELF_AUDIT', 'VERIFICATION_AUDIT', 'COMMITTEE_ENDORSEMENT', 'RTP'];
   const [activeTab, setActiveTab] = useState<ActiveTab>(
      tabQuery && validTabs.includes(tabQuery) ? tabQuery : 'SAFETY_COMPLIANCE'
   );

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
            setErrorMsg('');
            const [res, historyRes] = await Promise.all([
               getSafetyComplianceOverview(labId),
               getAuditHistory(labId).catch(() => ({ data: { current_attempt: 1, snapshots: [] } })),
            ]);
            setData(res.data);
            setHistorySnapshots(historyRes.data?.snapshots || []);
         } catch (err: any) {
            console.error('Failed to load lab monitoring dossier:', err);
            setErrorMsg(err.response?.data?.message || 'Failed to load laboratory monitoring data.');
         } finally {
            setLoading(false);
         }
      };

      void loadOverview();
   }, [labId, navigate]);

   const reloadData = async () => {
      if (!labId) return;
      try {
         const [res, historyRes] = await Promise.all([
            getSafetyComplianceOverview(labId),
            getAuditHistory(labId).catch(() => ({ data: { current_attempt: 1, snapshots: [] } })),
         ]);
         setData(res.data);
         setHistorySnapshots(historyRes.data?.snapshots || []);
         if (activeTab === 'SELF_AUDIT' || activeTab === 'VERIFICATION_AUDIT') {
            const saRes = await getSelfAuditOverview(labId);
            setSelfAuditData(saRes.data);
         }
         if (activeTab === 'VERIFICATION_AUDIT') {
            const vaRes = await getVerificationAuditOverview(labId);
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
            const res = await getSelfAuditOverview(labId);
            setSelfAuditData(res.data);
         } catch (err) {
            setSelfAuditData(null);
         } finally {
            setSelfAuditLoading(false);
         }
      };

      const loadVerificationAudit = async () => {
         try {
            setVerificationAuditLoading(true);
            const res = await getVerificationAuditOverview(labId);
            setVerificationAuditData(res.data);
         } catch (err) {
            setVerificationAuditData(null);
         } finally {
            setVerificationAuditLoading(false);
         }
      };

      if (activeTab === 'SELF_AUDIT') {
         void loadSelfAudit();
      } else if (activeTab === 'VERIFICATION_AUDIT') {
         void loadSelfAudit();
         void loadVerificationAudit();
      }
   }, [labId, activeTab]);

   const activeSnapshot = useMemo(() => {
      if (selectedAttempt === 'CURRENT') return null;
      return historySnapshots.find((s) => s.attempt === selectedAttempt) || null;
   }, [selectedAttempt, historySnapshots]);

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
         return activeSnapshot.sc_snapshot.map((snap: any) => ({
            sc_id: snap.sc_id,
            sc_code: snap.sc_code,
            sc_item: snap.sc_item || snap.title || '',
            sc_item_en: snap.sc_item_en || snap.sc_item || '',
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

   const activeSaSummary = useMemo(() => {
      if (!activeSnapshot || !Array.isArray(activeSnapshot.self_audit_snapshot)) {
         return selfAuditData?.summary || null;
      }
      const total = activeSnapshot.self_audit_snapshot.length;
      let yes = 0, no = 0, na = 0;
      activeSnapshot.self_audit_snapshot.forEach((r: any) => {
         const ans = typeof r.response === 'object' ? r.response?.audit_response : r.response;
         if (ans === 'YES') yes++;
         else if (ans === 'NO') no++;
         else if (ans === 'N/A') na++;
      });
      return {
         total_items: total,
         yes_count: yes,
         no_count: no,
         na_count: na,
         is_submitted: true,
         star_rating: snapshotSelfAuditScores.star_rating,
         total_contribution: snapshotSelfAuditScores.total_contribution,
         star_tier: snapshotSelfAuditScores.star_tier,
      };
   }, [activeSnapshot, selfAuditData?.summary, snapshotSelfAuditScores]);

   // Filter checklist items for Self-Audit inspection table
   const filteredSelfAuditItems = useMemo(() => {
      if (activeSnapshot && Array.isArray(activeSnapshot.self_audit_snapshot)) {
         const masterItemMap = new Map<string, any>();
         const masterElementMap = new Map<string, any>();
         for (const el of selfAuditData?.elements || []) {
            masterElementMap.set(el.element_id, el);
            for (const it of el.checklist_items || []) {
               masterItemMap.set(it.checklist_item_id, { item: it, element: el });
            }
         }

         const allItems: Array<{ item: any; element: any; response: any }> = [];
         const rtps = displayedSnapshotRtps || [];
         for (const snapItem of activeSnapshot.self_audit_snapshot) {
            const master = masterItemMap.get(snapItem.checklist_item_id);
            const itemObj = master?.item || {
               checklist_item_id: snapItem.checklist_item_id,
               item_number: snapItem.item_number,
               checklist_item: snapItem.checklist_item,
               sub_element_title: '',
               expected_evidence: [],
               evidence_group_id: '',
            };
            const elementObj = master?.element || {
               element_id: '',
               element_code: '',
               element_name: '',
            };

            if (selfAuditSelectedElement !== 'ALL' && elementObj.element_id && elementObj.element_id !== selfAuditSelectedElement) {
               continue;
            }

            const resp = typeof snapItem.response === 'object' ? snapItem.response : { audit_response: snapItem.response };
            const itemRtp =
               resp?.rtp ||
               rtps.find(
                  (r: any) =>
                     (r.audit_response?.checklist_item_id && r.audit_response.checklist_item_id === snapItem.checklist_item_id) ||
                     r.checklist_item_id === snapItem.checklist_item_id ||
                     r.statement_code === snapItem.item_number ||
                     (resp?.audit_response_id && r.audit_response_id === resp.audit_response_id)
               ) ||
               null;

            const mergedResp = {
               ...resp,
               rtp: itemRtp,
            };

            const ans = mergedResp?.audit_response || 'UNANSWERED';

            if (selfAuditResponseFilter !== 'ALL') {
               if (selfAuditResponseFilter === 'NO' && ans !== 'NO') continue;
               if (selfAuditResponseFilter === 'YES' && ans !== 'YES') continue;
               if (selfAuditResponseFilter === 'N/A' && ans !== 'N/A') continue;
            }

            if (selfAuditSearchQuery.trim()) {
               const q = selfAuditSearchQuery.toLowerCase();
               const matchCode = itemObj.item_number?.toLowerCase().includes(q);
               const matchItem = itemObj.checklist_item?.toLowerCase().includes(q);
               const matchSub = itemObj.sub_element_title?.toLowerCase().includes(q);
               const matchRemark = mergedResp?.remark?.toLowerCase().includes(q);
               if (!matchCode && !matchItem && !matchSub && !matchRemark) {
                  continue;
               }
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
   }, [selfAuditData, selfAuditSelectedElement, selfAuditResponseFilter, selfAuditSearchQuery, activeSnapshot]);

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

      let items: any[] = activeSnapshot.verification_snapshot.map((snapItem: any) => {
         const master = masterItemMap.get(snapItem.checklist_item_id);
         const itemObj = master?.item || {
            checklist_item_id: snapItem.checklist_item_id,
            item_number: snapItem.item_number || '',
            checklist_item: snapItem.checklist_item || '',
            sub_element_title: '',
            expected_evidence: [],
         };
         const elementObj = master?.element || {
            element_id: '',
            element_code: '',
            element_name: '',
         };

         const verResp = snapItem.verification_response || {};
         const itemRtp =
            verResp?.rtp ||
            rtps.find(
               (r: any) =>
                  r.audit_response_id === verResp?.audit_response_id ||
                  r.checklist_item_id === snapItem.checklist_item_id ||
                  r.statement_code === snapItem.item_number
            ) ||
            null;

         return {
            checklist_item_id: snapItem.checklist_item_id,
            element_id: elementObj.element_id,
            item_number: snapItem.item_number || itemObj.item_number,
            sub_element_title: itemObj.sub_element_title || '',
            checklist_item: snapItem.checklist_item || itemObj.checklist_item,
            expected_evidence: itemObj.expected_evidence || [],
            self_response: snapItem.self_response,
            verification_response: {
               ...verResp,
               rtp: itemRtp,
            },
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
         map[r.checklist_item_id] = r.verification_response;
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
         const responsesPayload = data.items.map((i) => {
            if (i.sc_id === itemToFlag.sc_id) {
               const clean = i.response?.remark?.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim() || '';
               const newRemark = clean ? `${clean} [Flagged as violation by RFaC]` : '[Flagged as violation by RFaC]';
               return {
                  sc_item_id: i.sc_id,
                  is_violate: true,
                  remark: newRemark,
                  evidence_url: i.response?.evidence_url || null,
               };
            }
            return {
               sc_item_id: i.sc_id,
               is_violate: i.response?.is_violate ?? false,
               remark: i.response?.remark || null,
               evidence_url: i.response?.evidence_url || null,
            };
         });

         await saveSafetyComplianceDraft({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            responses: responsesPayload,
         });

         setItemToFlag(null);
         await reloadData();
      } catch (err: any) {
         console.error('Failed to flag item as violation:', err);
         alert(err.response?.data?.message || 'Failed to flag item.');
      } finally {
         setFlaggingId(null);
      }
   };

   const executeClearFlag = async () => {
      if (!labId || !data || !itemToClear) return;

      try {
         setFlaggingId(itemToClear.sc_id);
         const responsesPayload = data.items.map((i) => {
            if (i.sc_id === itemToClear.sc_id) {
               const clean = i.response?.remark?.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim() || null;
               return {
                  sc_item_id: i.sc_id,
                  is_violate: false,
                  remark: clean,
                  evidence_url: i.response?.evidence_url || null,
               };
            }
            return {
               sc_item_id: i.sc_id,
               is_violate: i.response?.is_violate ?? false,
               remark: i.response?.remark || null,
               evidence_url: i.response?.evidence_url || null,
            };
         });

         await saveSafetyComplianceDraft({
            lab_id: labId,
            cycle_year: data.cycle.cycle_year,
            responses: responsesPayload,
         });

         setItemToClear(null);
         await reloadData();
      } catch (err: any) {
         console.error('Failed to clear violation flag:', err);
         alert(err.response?.data?.message || 'Failed to clear flag.');
      } finally {
         setFlaggingId(null);
      }
   };

   if (loading) {
      return (
         <div className="flex h-96 flex-col items-center justify-center gap-3">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium text-secondary">
               {t('loading_details') || 'Loading laboratory monitoring dossier...'}
            </p>
         </div>
      );
   }

   if (!data) {
      return (
         <div className="w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-light-gray">
            <ShieldAlert className="mx-auto mb-3 text-red" size={48} />
            <h2 className="text-lg font-bold text-primary">{errorMsg || 'Laboratory record not found.'}</h2>
            <button
               type="button"
               onClick={() => navigate('/star')}
               className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
               <ChevronLeft size={18} />
               <span>Back to Monitoring Dashboard</span>
            </button>
         </div>
      );
   }

   const { lab, cycle, stats } = data;
   const isScSubmitted = Boolean(
      cycle.is_sc_pass ||
      cycle.sc_passed_at ||
      cycle.current_stage !== 'SAFETY_COMPLIANCE'
   );



   return (
      <div className="flex flex-col gap-4 pb-4 w-full">
         {/* Top Header with Chevron < Back Button and Lab Information */}
         <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={() => navigate('/star')}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title="Back to Monitoring Dashboard"
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-primary flex items-center gap-2.5">
                     <span>{lab.lab_name}</span>
                  </h1>
               </div>
            </div>

            {/* Top Right: Compact White block with Building2 icon & Lab Hierarchy details */}
            <div className="flex items-center gap-2 rounded-lg border border-light-gray bg-white px-2.5 py-1.5 shadow-2xs">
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

         {/* Progress / Roadmap: Safety Compliance - Self-Audit - RTP review - Audit Verification - Committee Decision */}
         {(() => {
            const currentStage = cycle.current_stage;
            const isScDone = Boolean(
               cycle.is_sc_pass ||
               cycle.sc_passed_at ||
               currentStage !== 'SAFETY_COMPLIANCE'
            );

            // Step 1: Safety Compliance
            const scStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = isScDone ? 'COMPLETED' : 'CURRENT';

            const isSaSubmitted = Boolean(
               data?.self_audit?.is_submitted ||
               data?.self_audit?.status === 'SUBMITTED' ||
               selfAuditData?.summary?.is_submitted ||
               selfAuditData?.audit?.status === 'SUBMITTED' ||
               currentStage === 'VERIFICATION_AUDIT' ||
               currentStage === 'COMMITTEE_ENDORSEMENT'
            );

            // Step 2: Self-Audit
            let saStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = 'LATER';
            if (isSaSubmitted) {
               saStatus = 'COMPLETED';
            } else if (isScDone && currentStage === 'SELF_AUDIT') {
               saStatus = 'CURRENT';
            }

            // Step 3: RTP Review
            const rtpTotal = stats?.rtp_summary?.total || 0;
            const rtpOpen = stats?.rtp_summary?.open || 0;
            const rtpVerified = stats?.rtp_summary?.verified || 0;

            let rtpStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = 'LATER';
            if (currentStage === 'COMMITTEE_ENDORSEMENT') {
               rtpStatus = 'COMPLETED';
            } else if (currentStage === 'VERIFICATION_AUDIT') {
               rtpStatus = rtpOpen > 0 ? 'CURRENT' : 'COMPLETED';
            } else if (isSaSubmitted) {
               rtpStatus = rtpTotal === 0 || (rtpTotal > 0 && rtpVerified === rtpTotal) ? 'COMPLETED' : 'CURRENT';
            } else if (isScDone && (rtpOpen > 0 || (rtpTotal > 0 && rtpVerified < rtpTotal))) {
               rtpStatus = 'CURRENT';
            } else if (isScDone && rtpTotal > 0 && rtpVerified === rtpTotal && currentStage !== 'SAFETY_COMPLIANCE') {
               rtpStatus = 'COMPLETED';
            }

            // Step 4: Audit Verification
            let avStatus: 'COMPLETED' | 'CURRENT' | 'LATER' = 'LATER';
            if (currentStage === 'COMMITTEE_ENDORSEMENT') {
               avStatus = 'COMPLETED';
            } else if (currentStage === 'VERIFICATION_AUDIT') {
               avStatus = 'CURRENT';
            }

            // Step 5: Committee Decision
            const cdStatus: 'COMPLETED' | 'CURRENT' | 'LATER' =
               currentStage === 'COMMITTEE_ENDORSEMENT' ? 'CURRENT' : 'LATER';

            const roadmapSteps = [
               { id: 'sc', stepNum: 1, label: t('star_tab_sc', 'Safety Compliance'), status: scStatus, tabKey: 'SAFETY_COMPLIANCE' as const },
               { id: 'sa', stepNum: 2, label: t('star_tab_self_audit', 'Self-Audit'), status: saStatus, tabKey: 'SELF_AUDIT' as const },
               { id: 'rtp', stepNum: 3, label: t('star_tab_rtp', 'RTP review'), status: rtpStatus, tabKey: 'RTP' as const },
               { id: 'av', stepNum: 4, label: t('star_tab_verification_audit', 'Audit Verification'), status: avStatus, tabKey: 'VERIFICATION_AUDIT' as const },
               { id: 'cd', stepNum: 5, label: t('star_tab_committee', 'Committee Decision'), status: cdStatus, tabKey: 'COMMITTEE_ENDORSEMENT' as const },
            ];

            if (selectedAttempt !== 'CURRENT') return null;

            return (
               <div className="rounded-xl border border-light-gray bg-white px-4 py-3.5 sm:px-6 shadow-2xs relative">
                  {(cycle.current_attempt || 1) > 1 && (
                     <div className="mb-3 flex items-center justify-center gap-2 border-b border-light-gray/60 pb-2 text-primary">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-light-gray bg-field text-secondary">
                           <RotateCcw size={12} className="stroke-[2.5]" />
                        </span>
                        <span className="text-[11px] font-bold">
                           {t('star_reaudit_in_progress', 'Re-Audit in Progress')}
                        </span>
                     </div>
                  )}

                  <div className="flex items-start justify-between relative max-w-3xl mx-auto">
                     {roadmapSteps.map((step, idx) => {
                        const isCompleted = step.status === 'COMPLETED';
                        const isCurrent = step.status === 'CURRENT';
                        const isLast = idx === roadmapSteps.length - 1;
                        const nextStep = roadmapSteps[idx + 1];

                        const isLineActive = isCompleted && (nextStep?.status === 'COMPLETED' || nextStep?.status === 'CURRENT');

                        return (
                           <div
                              key={step.id}
                              onClick={() => setActiveTab(step.tabKey)}
                              className="flex-1 flex flex-col items-center relative text-center group cursor-pointer"
                           >
                              {/* Connecting Line to next step */}
                              {!isLast && (
                                 <div
                                    className={`absolute top-3.5 left-1/2 w-full h-[2px] -translate-y-1/2 z-0 transition-colors ${
                                       isLineActive ? 'bg-green' : 'bg-slate-200'
                                    }`}
                                 />
                              )}

                              {/* Step Circle */}
                              <div
                                 className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition-all shadow-2xs ${
                                    isCompleted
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
                                 className={`mt-1.5 text-[10px] sm:text-[11px] leading-tight px-0.5 transition-colors ${
                                    isCurrent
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
                  <ShieldCheck size={15} className={activeTab === 'SAFETY_COMPLIANCE' ? 'text-primary' : 'text-secondary'} />
                  <span>Safety Compliance</span>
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
                  <FileCheck size={15} className={activeTab === 'SELF_AUDIT' ? 'text-primary' : 'text-secondary'} />
                  <span>Self-Audit</span>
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
                  <FileSpreadsheet size={15} className={activeTab === 'RTP' ? 'text-primary' : 'text-secondary'} />
                  <span>Corrective Action Plan (RTP)</span>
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
                  <UserCheck size={15} className={activeTab === 'VERIFICATION_AUDIT' ? 'text-primary' : 'text-secondary'} />
                  <span>Audit Verification</span>
               </button>

               {/* Tab 5: Committee Decision */}
               <button
                  type="button"
                  onClick={() => setActiveTab('COMMITTEE_ENDORSEMENT')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'COMMITTEE_ENDORSEMENT'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Award size={15} className={activeTab === 'COMMITTEE_ENDORSEMENT' ? 'text-primary' : 'text-secondary'} />
                  <span>Committee Decision</span>
               </button>
            </div>

            {/* Attempt Selector Dropdown beside tabs */}
            {(historySnapshots.length > 0 || (cycle.current_attempt || 1) > 1) && (
               <div className="relative inline-flex items-center shrink-0 mb-1 sm:mb-0">
                  <select
                     value={selectedAttempt}
                     onChange={(e) =>
                        setSelectedAttempt(e.target.value === 'CURRENT' ? 'CURRENT' : Number(e.target.value))
                     }
                     className={`text-xs font-bold py-2 pl-3 pr-8 rounded-xl shadow-2xs transition cursor-pointer appearance-none ${
                        selectedAttempt === 'CURRENT'
                           ? 'bg-emerald-50/70 border border-emerald-300/90 text-emerald-950 hover:border-emerald-400 focus:outline-none ring-2 ring-emerald-500/10'
                           : 'bg-amber-50/80 border border-amber-300 text-amber-950 ring-2 ring-amber-400/20 focus:outline-none'
                     }`}
                  >
                     <option value="CURRENT">
                        {t('star_current_attempt_label', 'Attempt {{attempt}} (Active)', {
                           attempt: cycle.current_attempt || 1,
                        })}
                     </option>
                     {historySnapshots.map((snap) => (
                        <option key={snap.attempt} value={snap.attempt}>
                           {t('star_archived_attempt_label', 'Attempt {{attempt}} (Archived)', {
                              attempt: snap.attempt,
                           })}
                        </option>
                     ))}
                  </select>
                  <ChevronDown
                     size={14}
                     className={`absolute right-2.5 pointer-events-none transition-colors ${
                        selectedAttempt === 'CURRENT' ? 'text-emerald-800' : 'text-amber-800'
                     }`}
                  />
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
                        {t('star_history_banner_title', 'Viewing Attempt {{attempt}} (Archived)', { attempt: selectedAttempt })}
                     </p>
                     <p className="text-[11.5px] text-secondary font-medium leading-relaxed">
                        {activeSnapshot.outcome === 'FAILED'
                           ? t('star_history_failed_desc', 'This attempt did not pass audit verification and was returned for re-audit.')
                           : t('star_history_archived_desc', 'You are viewing a read-only record of Attempt {{attempt}}.', { attempt: selectedAttempt })}
                     </p>
                  </div>
               </div>

               <button
                  type="button"
                  onClick={() => setSelectedAttempt('CURRENT')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer shrink-0 ml-auto"
               >
                  <span>{t('star_view_active_attempt', 'View Active Attempt')}</span>
                  <ArrowRight size={13} className="text-white" />
               </button>
            </div>
         )}

         {/* TAB 1: SAFETY COMPLIANCE (READ-ONLY EVALUATION TABLE WITH RFAC ACTION) */}
         {activeTab === 'SAFETY_COMPLIANCE' && (
            !activeSnapshot && !isScSubmitted ? (
               (data?.cycle.current_attempt || 1) > 1 ? (
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <Clock size={44} className="mb-4 text-primary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_reaudit_in_progress_title', 'Re-Audit in Progress')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star_reaudit_sc_desc', 'The laboratory is currently re-audit across Safety Compliance and Self-Audit.')}
                     </p>
                     {historySnapshots.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                           className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                        >
                           <span>{t('star_view_archived_attempt', 'View Archived Attempt')}</span>
                        </button>
                     )}
                  </div>
               ) : (
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <Clock size={44} className="mb-4 text-primary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_sc_empty_title', 'Awaiting Submission')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star_sc_empty_desc', 'Lab has not submitted the Safety Compliance self‑evaluation yet.')}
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
                              const passedDateStr = activeSnapshot
                                 ? (Array.isArray(activeSnapshot.sc_snapshot)
                                      ? (activeSnapshot.sc_snapshot.find((i: any) => i.submitted_at)?.submitted_at ||
                                         activeSnapshot.sc_snapshot.find((i: any) => i.updated_at)?.updated_at ||
                                         activeSnapshot.sc_snapshot.find((i: any) => i.created_at)?.created_at)
                                      : activeSnapshot.sc_snapshot?.submitted_at)
                                 : (data.cycle.sc_passed_at || (data.items.find(i => i.response?.submitted_at)?.response?.submitted_at));

                              return (
                                 <>
                                    <div className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border bg-light-green text-green border-green/20">
                                       <ShieldCheck size={18} className="stroke-[2.2]" />
                                    </div>
                                    <div>
                                       <div className="flex items-center gap-1.5">
                                          <span className="text-xs font-bold text-primary">
                                             {t('star_sc_submitted_title', 'Safety Compliance Submitted')}
                                          </span>
                                       </div>
                                       <p className="text-[11px] text-secondary font-medium">
                                          {passedDateStr
                                             ? `${new Date(passedDateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date(passedDateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                                             : '15 Safety Compliance Items Compliant'}
                                       </p>
                                    </div>
                                 </>
                              );
                           })()}
                        </div>

                        {/* Zone 2: Compliance Metrics Counter Badges */}
                        <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                           {/* Total Items */}
                           <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                              <span className="text-secondary font-medium">Total:</span>
                              <span className="font-bold text-primary">{scStats.total} Items</span>
                           </div>

                           <div className="h-3.5 w-px bg-light-gray/80" />

                           {/* Compliant */}
                           <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-green text-green text-xs font-bold border border-green/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-green" />
                              <span className="font-medium text-secondary">Compliant:</span>
                              <span>{scStats.compliant}</span>
                           </div>

                           {/* Violations */}
                           <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-red text-red text-xs font-bold border border-red/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-red" />
                              <span className="font-medium text-secondary">Violations:</span>
                              <span>{scStats.violations}</span>
                           </div>

                           {/* Open RTP */}
                           <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-orange text-orange text-xs font-bold border border-orange/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-orange" />
                              <span className="font-medium text-secondary">Open RTP:</span>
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
                                 <th className="py-3.5 px-3 w-12 text-center">{t('star_th_no', 'No.')}</th>
                                 <th className="py-3.5 px-4 border-l border-light-gray/50">{t('star_th_sc_item', 'Safety Compliance Item')}</th>
                                 <th className="py-3.5 px-3 w-[150px] min-w-[140px] text-center border-l border-light-gray/50">{t('star_th_evaluation', 'Evaluation')}</th>
                                 <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">{t('star_th_evidence_remark', 'Evidence & Remark')}</th>
                                 <th className="py-3.5 px-2 w-[115px] min-w-[105px] text-center border-l border-light-gray/50">{t('star_th_rtp', 'RTP')}</th>
                                 {!activeSnapshot && (
                                    <th className="py-3.5 px-3 w-[170px] min-w-[160px] text-center border-l border-light-gray/50">{t('star_th_action', 'Action')}</th>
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

                                 const isBm = i18n.language === 'ms' || i18n.language === 'bm' || i18n.language?.startsWith('ms');
                                 const criterionText = isBm
                                    ? item.sc_item || item.sc_item_en
                                    : item.sc_item_en || item.sc_item;

                                 return (
                                    <tr key={item.sc_id} className="hover:bg-slate-50/50 transition">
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
                                                <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-[120px] py-1 rounded-full text-xs border border-red/20 whitespace-nowrap">
                                                   <span>{t('star_violation', 'Violation')}</span>
                                                </span>
                                             ) : isNoViolation ? (
                                                <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-[120px] py-1 rounded-full text-xs border border-green/20 whitespace-nowrap">
                                                   <span>{t('star_no_violation', 'No Violation')}</span>
                                                </span>
                                             ) : (
                                                <span className="text-xs text-secondary/40 font-medium">—</span>
                                             )}
                                          </div>
                                       </td>

                                       {/* 4. Evidence & Remark */}
                                       <td className="py-3.5 px-3.5 align-top w-[260px] min-w-[240px] border-l border-light-gray/50">
                                          {(() => {
                                             const ev = resp?.evidence_url ? parseEvidenceFile(resp.evidence_url) : null;
                                             const clean = resp?.remark?.replace(/\[\s*Flagged as violation by RFaC\s*\]/gi, '').trim();

                                             if (!ev && !clean) {
                                                return (
                                                   <div className="text-center">
                                                      <span className="text-xs text-secondary/40 font-medium">—</span>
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
                                                               <Paperclip size={12} className="shrink-0 text-primary" />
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
                                                               title="Open file in new tab"
                                                            >
                                                               <ExternalLink size={12} />
                                                            </a>
                                                         </div>
                                                      </div>
                                                   )}

                                                   {/* Remark Card */}
                                                   {clean && (
                                                      <div className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${ev ? 'mt-1.5' : ''}`}>
                                                         <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                            <MessageSquare size={11} className="text-slate-600 shrink-0" />
                                                            <span>{t('star_th_remark', 'Remark')}:</span>
                                                         </div>
                                                         <p className="text-secondary pl-3">{clean}</p>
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
                                                onClick={() => {
                                                   setSelectedRtp({
                                                      ...rtp,
                                                      statement_code: item.sc_code,
                                                      statement_text: item.sc_item,
                                                      statement_text_en: item.sc_item_en,
                                                      violation_remark: item.response?.remark || rtp.violation_remark,
                                                   });
                                                   setRtpModalOpen(true);
                                                }}
                                                className={`inline-flex items-center justify-center gap-1.5 font-bold text-[10.5px] w-24 py-1 rounded-lg border transition shadow-2xs cursor-pointer active:scale-95 ${rtp.status === 'VERIFIED'
                                                   ? 'bg-light-green text-green border-green/30 hover:bg-green/15'
                                                   : rtp.status === 'COMPLETED'
                                                      ? 'bg-light-purple text-purple border-purple/30 hover:bg-purple/15'
                                                      : 'bg-light-orange text-orange border-orange/30 hover:bg-orange/15'
                                                   }`}
                                                title="Click to view & verify Corrective Action Plan"
                                             >
                                                <Eye size={12} className="shrink-0" />
                                                <span>{rtp.status === 'COMPLETED' ? 'Submitted' : rtp.status === 'VERIFIED' ? 'Verified' : 'Open'}</span>
                                             </button>
                                          ) : (
                                             <span className="text-xs text-secondary/40 font-medium">—</span>
                                          )}
                                       </td>

                                       {/* 7. RFaC Action (Only rendered in active attempt) */}
                                       {!activeSnapshot && (
                                          <td className="py-3.5 px-3 align-top text-center w-[170px] min-w-[160px] border-l border-light-gray/50">
                                             <div className="flex items-center justify-center gap-1.5">
                                                {item.response?.is_flagged_by_rfac && rtp?.status !== 'VERIFIED' ? (
                                                   <button
                                                      type="button"
                                                      onClick={() => handleClearFlag(item)}
                                                      disabled={flaggingId === item.sc_id}
                                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-secondary hover:text-red hover:bg-light-red/40 border border-light-gray transition active:scale-95 cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
                                                      title="Remove violation flag and restore compliance"
                                                   >
                                                      <RotateCcw size={11} />
                                                      <span>{t('star_remove_flag_btn', 'Remove Flag')}</span>
                                                   </button>
                                                ) : !hasViolation ? (
                                                   <button
                                                      type="button"
                                                      onClick={() => handleFlagNonCompliant(item)}
                                                      disabled={flaggingId === item.sc_id}
                                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-red/40 bg-white text-red hover:bg-red hover:text-white transition active:scale-95 cursor-pointer shadow-2xs disabled:opacity-50 whitespace-nowrap"
                                                      title="Flag this item as a violation and enforce a Corrective Action Plan (RTP)"
                                                   >
                                                      {flaggingId === item.sc_id ? (
                                                         <Loader2 size={12} className="animate-spin" />
                                                      ) : (
                                                         <ShieldAlert size={12} />
                                                      )}
                                                      <span>Flag as Violation</span>
                                                   </button>
                                                ) : (
                                                   <span className="text-xs text-secondary/40 font-medium">—</span>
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
            )
         )}

         {/* TAB 2: 02. SELF-AUDIT (FULL INSPECTION PREVIEW) */}
         {activeTab === 'SELF_AUDIT' && (
            selfAuditLoading ? (
               <div className="flex h-64 flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-light-gray p-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                  <p className="text-xs font-medium text-secondary">{t('loading_details') || 'Loading Self-Audit data...'}</p>
               </div>
            ) : (!activeSnapshot && (!selfAuditData || !selfAuditData.summary?.is_submitted || selfAuditData.audit?.status !== 'SUBMITTED')) ? (
               (data?.cycle.current_attempt || 1) > 1 ? (
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <Clock size={44} className="mb-4 text-primary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_reaudit_in_progress_title', 'Re-Audit in Progress')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star_reaudit_sa_desc', 'The laboratory is currently re-audit across Safety Compliance and Self-Audit.')}
                     </p>
                     {historySnapshots.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                           className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                        >
                           <span>{t('star_view_archived_attempt', 'View Archived Attempt')}</span>
                        </button>
                     )}
                  </div>
               ) : (
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <Clock size={44} className="mb-4 text-primary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_sa_empty_title', 'Awaiting Submission')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star_sa_empty_desc', 'Awaiting Self-Audit start by laboratory')}
                     </p>
                  </div>
               )
            ) : (
               <div className="space-y-4">
                  {/* Executive Self-Audit Scorecard Header (Modular 3-Zone Banner) */}
                  <div className="rounded-2xl border border-light-gray bg-white px-4 py-3 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                     {/* Zone 1: Status & Submission Metadata */}
                     <div className="flex items-center gap-2.5 min-w-[220px]">
                        <div className="h-9 w-9 rounded-xl bg-light-green text-green flex items-center justify-center shrink-0 border border-green/20">
                           <FileCheck size={18} className="stroke-[2.2]" />
                        </div>
                        <div>
                           <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-primary">
                                 {t('star_sa_submitted_title', 'Self-Audit Submitted')}
                              </span>
                           </div>
                           <p className="text-[11px] text-secondary font-medium">
                              {(() => {
                                 const saDateStr = activeSnapshot
                                    ? (Array.isArray(activeSnapshot.self_audit_snapshot)
                                         ? (activeSnapshot.self_audit_snapshot.find((i: any) => i.submitted_at)?.submitted_at ||
                                            activeSnapshot.self_audit_snapshot.find((i: any) => i.response?.submitted_at)?.response?.submitted_at ||
                                            activeSnapshot.self_audit_snapshot.find((i: any) => i.response?.answered_at)?.response?.answered_at ||
                                            activeSnapshot.self_audit_snapshot.find((i: any) => i.response?.updated_at)?.response?.updated_at)
                                         : activeSnapshot.self_audit_snapshot?.submitted_at)
                                    : selfAuditData?.audit?.submitted_at;

                                 return saDateStr
                                    ? `${new Date(saDateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date(saDateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                                    : '10 Elements complete';
                              })()}
                           </p>
                        </div>
                     </div>

                     {/* Zone 2: Compliance Metrics Counter Badges */}
                     <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                        {/* Total Answered */}
                        <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                           <span className="text-secondary font-medium">Total:</span>
                           <span className="font-bold text-primary">{activeSaSummary?.total_items ?? selfAuditData?.summary?.total_items ?? 158} Items</span>
                        </div>

                        <div className="h-3.5 w-px bg-light-gray/80" />

                        {/* Yes Compliant */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-green text-green text-xs font-bold border border-green/20">
                           <span className="w-1.5 h-1.5 rounded-full bg-green" />
                           <span className="font-medium text-secondary">Yes:</span>
                           <span>{activeSaSummary?.yes_count ?? selfAuditData?.summary?.yes_count ?? 0}</span>
                        </div>

                        {/* No RTP Triggers */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-red text-red text-xs font-bold border border-red/20">
                           <span className="w-1.5 h-1.5 rounded-full bg-red" />
                           <span className="font-medium text-secondary">No:</span>
                           <span>{activeSaSummary?.no_count ?? selfAuditData?.summary?.no_count ?? 0}</span>
                        </div>

                        {/* N/A */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white text-secondary text-xs font-bold border border-light-gray">
                           <span className="w-1.5 h-1.5 rounded-full bg-secondary/60" />
                           <span className="font-medium text-secondary">N/A:</span>
                           <span className="text-primary">{activeSaSummary?.na_count ?? selfAuditData?.summary?.na_count ?? 0}</span>
                        </div>

                        {/* Open RTP */}
                        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-orange text-orange text-xs font-bold border border-orange/20">
                           <span className="w-1.5 h-1.5 rounded-full bg-orange" />
                           <span className="font-medium text-secondary">Open RTP:</span>
                           <span>{selfAuditRtpStats.open}</span>
                        </div>
                     </div>

                     {/* Zone 3: Self-Audit Rating & Rating Breakdown Modal Trigger */}
                     <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                           <span className="text-secondary font-medium text-[11px]">{t('star_self_audit_rating', 'Self-Audit Rating')}:</span>
                           <Star size={13} className="text-yellow fill-yellow shrink-0" />
                           <span className="text-amber-950 font-extrabold text-xs">
                              {activeSaSummary?.total_contribution !== undefined
                                 ? Number(activeSaSummary.total_contribution).toFixed(2)
                                 : selfAuditData?.summary?.total_contribution !== undefined
                                 ? Number(selfAuditData.summary.total_contribution).toFixed(2)
                                 : '0.00'}
                           </span>
                        </div>

                        <button
                           type="button"
                           onClick={() => setIsScoreModalOpen(true)}
                           className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                        >
                           <Calculator size={13} />
                           <span>Rating Breakdown</span>
                        </button>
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
                           placeholder="Search checklist items, clauses..."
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
                           <option value="ALL">All 10 Elements</option>
                           {(selfAuditData?.elements || []).map((el) => (
                              <option key={el.element_id} value={el.element_id}>
                                 {el.element_code}: {el.element_name} ({Number(el.weightage) * 100}%)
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
                           <option value="ALL">All Responses</option>
                           <option value="NO">No ({activeSaSummary?.no_count ?? selfAuditData?.summary?.no_count ?? 0})</option>
                           <option value="YES">Yes ({activeSaSummary?.yes_count ?? selfAuditData?.summary?.yes_count ?? 0})</option>
                           <option value="N/A">N/A ({activeSaSummary?.na_count ?? selfAuditData?.summary?.na_count ?? 0})</option>
                        </select>
                        <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                           <ChevronDown size={14} />
                        </span>
                     </div>

                     {/* Clear Filter */}
                     {(selfAuditSelectedElement !== 'ALL' || selfAuditResponseFilter !== 'ALL' || selfAuditSearchQuery !== '') && (
                        <button
                           type="button"
                           onClick={() => {
                              setSelfAuditSelectedElement('ALL');
                              setSelfAuditResponseFilter('ALL');
                              setSelfAuditSearchQuery('');
                           }}
                           className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0">
                                 {t('reset', 'Reset')}
                              </button>
                     )}
                  </div>

                  {/* 158 Checklist Inspection Table or Empty Filter State */}
                  {filteredSelfAuditItems.length === 0 ? (
                     <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-xs border border-light-gray">
                        <Inbox size={48} className="mb-4 opacity-40 text-primary" />
                        <p className="text-lg font-bold text-primary">
                           {t('no_checklist_items_match', 'No checklist items match the filter criteria.')}
                        </p>
                        <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                           {t('try_clearing_filters', 'Try clearing filters or changing your search term.')}
                        </p>
                     </div>
                  ) : (
                     <div className="w-full rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                           <table className="w-full text-left border-collapse min-w-[1040px]">
                              <thead>
                                 <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                    <th className="py-3.5 pl-3 pr-2 w-10 text-center">{t('star_th_no', 'No.')}</th>
                                    <th className="py-3.5 px-2.5 w-[110px] min-w-[100px] max-w-[120px] border-x border-light-gray/50">{t('star_th_sub_element', 'Sub-Element')}</th>
                                    <th className="py-3.5 pl-2 pr-4 min-w-[185px] max-w-[260px]">{t('star_th_checklist_item', 'Checklist Item')}</th>
                                    <th className="py-3.5 px-4 min-w-[160px] max-w-[240px] border-x border-light-gray/50">{t('star_th_expected_evidence', 'Expected Evidence')}</th>
                                    <th className="py-3.5 px-3 w-24 text-center">Response</th>
                                    <th className="py-3.5 px-3.5 w-[260px] min-w-[240px] border-l border-light-gray/50">{t('star_th_evidence_remark', 'Evidence & Remark')}</th>
                                    <th className="py-3.5 px-3 w-[115px] min-w-[105px] text-center border-l border-light-gray/50">RTP</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-light-gray/70 text-xs text-primary">
                                 {
                                 filteredSelfAuditItems.map(({ item, response }, index) => {
                                    const ans = response?.audit_response;
                                    const rtp = response?.rtp;
                                    const rawEvidence = response?.audit_evidence_url;
                                    const evidenceFiles: Array<{ url: string; name: string }> = [];

                                    if (Array.isArray(rawEvidence)) {
                                       for (const it of rawEvidence) {
                                          if (typeof it === 'string') {
                                             evidenceFiles.push({ url: it, name: it.split('/').pop() || 'Evidence' });
                                          } else if (it && typeof it === 'object') {
                                             const fileUrl = it.file_url || it.url || '';
                                             const fileName = it.original_name || it.name || fileUrl.split('/').pop() || 'Evidence';
                                             if (fileUrl) evidenceFiles.push({ url: fileUrl, name: fileName });
                                          }
                                       }
                                    } else if (typeof rawEvidence === 'string') {
                                       evidenceFiles.push({ url: rawEvidence, name: rawEvidence.split('/').pop() || 'Evidence' });
                                    } else if (rawEvidence && typeof rawEvidence === 'object') {
                                       const fileUrl = (rawEvidence as any).file_url || (rawEvidence as any).url || '';
                                       const fileName = (rawEvidence as any).original_name || (rawEvidence as any).name || fileUrl.split('/').pop() || 'Evidence';
                                       if (fileUrl) evidenceFiles.push({ url: fileUrl, name: fileName });
                                    }

                                    const expectedEvidenceList: string[] = Array.isArray(item.expected_evidence)
                                       ? item.expected_evidence
                                       : [];

                                    const subElementSpanCount = monitoringSubElementSpans[index] ?? 1;
                                    const evidenceSpanCount = monitoringEvidenceSpans[index] ?? 1;

                                    return (
                                       <tr key={item.checklist_item_id} className="hover:bg-slate-50/50 transition">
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
                                                         {expectedEvidenceList.map((evidence, eIdx) => (
                                                            <li key={eIdx} className="break-words">
                                                               {evidence}
                                                            </li>
                                                         ))}
                                                      </ul>
                                                   ) : (
                                                      <span className="text-xs text-secondary/50 font-medium italic">
                                                         {t('star_no_specific_evidence', 'General compliance documentation')}
                                                      </span>
                                                   )}
                                                </div>
                                             </td>
                                          )}

                                          {/* 5. Response Badge */}
                                          <td className="py-3.5 px-3 text-center align-top whitespace-nowrap w-24">
                                             {ans === 'YES' ? (
                                                <span className="inline-flex items-center justify-center font-bold text-green bg-light-green px-2.5 py-1 rounded-full text-xs border border-green/20">
                                                   <span>{t('yes', 'Yes')}</span>
                                                </span>
                                             ) : ans === 'NO' ? (
                                                <span className="inline-flex items-center gap-1 font-bold text-red bg-light-red px-2.5 py-1 rounded-full text-xs border border-red/20">
                                                   <span>{t('no', 'No')}</span>
                                                </span>
                                             ) : ans === 'N/A' ? (
                                                <span className="inline-flex items-center gap-1 font-bold text-secondary bg-slate-100 px-2.5 py-1 rounded-full text-xs border border-slate-200">
                                                   <span>N/A</span>
                                                </span>
                                             ) : (
                                                <span className="text-secondary/50 font-medium italic">Unanswered</span>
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
                                                               <Paperclip size={12} className="shrink-0 text-primary" />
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
                                                                  title="Open file in new tab"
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
                                                   <div className={`text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs ${evidenceFiles.length > 0 ? 'mt-1.5' : ''}`}>
                                                      <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                         <MessageSquare size={11} className="text-slate-600 shrink-0" />
                                                         <span>{t('star_th_remark', 'Remark')}:</span>
                                                      </div>
                                                      <p className="text-secondary pl-3">{response.remark.trim()}</p>
                                                   </div>
                                                )}

                                                {/* Fallback if both empty */}
                                                {evidenceFiles.length === 0 && !response?.remark?.trim() && (
                                                   <div className="text-center">
                                                      <span className="text-xs text-secondary/40 font-medium">—</span>
                                                   </div>
                                                )}
                                             </div>
                                          </td>

                                          {/* 8. Linked RTP (Eye icon + Status text, no dot) */}
                                          <td className="py-3.5 px-2 text-center align-top whitespace-nowrap w-[115px] min-w-[105px] border-l border-light-gray/50">
                                             {rtp ? (
                                                <button
                                                   type="button"
                                                   onClick={() => {
                                                      setSelectedRtp({
                                                         ...rtp,
                                                         statement_code: rtp.statement_code || item.item_number,
                                                         statement_text: rtp.statement_text || item.checklist_item,
                                                         statement_text_en: rtp.statement_text_en || item.checklist_item,
                                                         violation_remark: rtp.violation_remark || response?.remark,
                                                      });
                                                      setRtpModalOpen(true);
                                                   }}
                                                   className={`inline-flex items-center justify-center gap-1.5 font-bold text-[10.5px] w-24 py-1 rounded-lg border transition shadow-2xs cursor-pointer active:scale-95 ${rtp.status === 'VERIFIED'
                                                      ? 'bg-light-green text-green border-green/30 hover:bg-green/15'
                                                      : rtp.status === 'COMPLETED'
                                                         ? 'bg-light-purple text-purple border-purple/30 hover:bg-purple/15'
                                                         : 'bg-light-orange text-orange border-orange/30 hover:bg-orange/15'
                                                      }`}
                                                   title="Click to view & verify Corrective Action Plan"
                                                >
                                                   <Eye size={12} className="shrink-0" />
                                                   <span>{rtp.status === 'COMPLETED' ? 'Submitted' : rtp.status === 'VERIFIED' ? 'Verified' : 'Open'}</span>
                                                </button>
                                             ) : (
                                                <span className="text-xs text-secondary/40 font-medium">—</span>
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
            )
         )}

         {/* TAB 3: CORRECTIVE ACTION PLAN (RTP) FULL ENTERPRISE MANAGEMENT */}
         {activeTab === 'RTP' && (
            activeSnapshot ? (
               <RtpManagement
                  labId={labId || ''}
                  isRfacAuditor={false}
                  readOnly={true}
                  snapshotRtps={displayedSnapshotRtps || []}
               />
            ) : !isScSubmitted ? (
               (data?.cycle.current_attempt || 1) > 1 ? (
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <Clock size={44} className="mb-4 text-primary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_reaudit_in_progress_title', 'Re-Audit in Progress')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1">
                        {t('star_reaudit_sc_desc', 'The laboratory is currently re-audit across Safety Compliance and Self-Audit.')}
                     </p>
                     {historySnapshots.length > 0 && (
                        <button
                           type="button"
                           onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                           className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                        >
                           <span>{t('star_view_archived_attempt', 'View Archived Attempt')}</span>
                        </button>
                     )}
                  </div>
               ) : (
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <Clock size={44} className="mb-4 text-primary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_rtp_tab_empty_title', 'Awaiting Submission')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                        {t('star_sc_empty_desc', 'Lab has not submitted the Safety Compliance self‑evaluation yet.')}
                     </p>
                  </div>
               )
            ) : (stats?.rtp_summary?.total || 0) === 0 ? (
               <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                  <CheckCircle2 size={44} className="mb-4 text-green opacity-70" />
                  <p className="text-lg font-bold text-primary">
                     {t('star_rtp_no_action_required', 'No Corrective Action Required')}
                  </p>
                  <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                     {t('star_rtp_no_action_required_desc', 'All safety compliance items and checklist elements are compliant.')}
                  </p>
               </div>
            ) : (
               <RtpManagement labId={labId || ''} isRfacAuditor={true} />
            )
         )}

         {/* TAB 4: AUDIT VERIFICATION */}
         {activeTab === 'VERIFICATION_AUDIT' && (
            verificationAuditLoading ? (
               <div className="flex h-64 flex-col items-center justify-center gap-3 bg-white rounded-2xl border border-light-gray p-8">
                  <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
                  <p className="text-xs font-medium text-secondary">{t('loading_details') || 'Loading Verification Audit data...'}</p>
               </div>
            ) : (() => {
               // 1. If viewing an archived attempt snapshot
               if (activeSnapshot) {
                  const isVerified = activeSnapshot.outcome === 'VERIFIED';
                  const returnReason = activeSnapshot.return_reason;
                  const assignedAuditor = activeSnapshot.submitter || data?.verification_audit?.assigned_auditor || selfAuditData?.verification_audit?.assigned_auditor;
                  const starRating = activeSnapshot.star_rating !== undefined && activeSnapshot.star_rating !== null
                     ? Number(activeSnapshot.star_rating)
                     : 0;
                  const submittedDate = activeSnapshot.submitted_at
                     ? `${new Date(activeSnapshot.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date(activeSnapshot.submitted_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                     : '—';

                  const snapTotal = Array.isArray(activeSnapshot.verification_snapshot) ? activeSnapshot.verification_snapshot.length : 0;
                  let snapYes = 0, snapNo = 0, snapNa = 0, snapDiscrepancies = 0;
                  if (Array.isArray(activeSnapshot.verification_snapshot)) {
                     activeSnapshot.verification_snapshot.forEach((r: any) => {
                        const vAns = r.verification_response?.audit_response;
                        const sAns = r.self_response?.audit_response;
                        if (vAns === 'YES') snapYes++;
                        else if (vAns === 'NO') snapNo++;
                        else if (vAns === 'N/A') snapNa++;
                        if (sAns && vAns && sAns !== vAns) snapDiscrepancies++;
                     });
                  }

                  return (
                     <div className="space-y-4">
                        {/* Executive Unified Header for Snapshot */}
                        <div className="rounded-2xl border border-light-gray bg-white shadow-xs overflow-hidden">
                           <div className="px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                              {/* Zone 1: Status & Outcome */}
                              <div className="flex items-center gap-2.5 min-w-[220px]">
                                 <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                                    isVerified ? 'bg-light-green text-green border-green/20' : 'bg-light-red text-red border-red/20'
                                 }`}>
                                 {isVerified ? <UserCheck size={18} /> : <ShieldAlert size={18} />}
                                 </div>
                                 <div>
                                    <div className="flex items-center gap-1.5">
                                       <span className="text-xs font-bold text-primary">
                                          {isVerified ? t('star_audit_verified', 'Audit Verified') : t('star_audit_verification_failed', 'Audit Verification Failed')}
                                       </span>
                                    </div>
                                    <p className="text-[11px] text-secondary font-medium">
                                       {submittedDate}
                                    </p>
                                 </div>
                              </div>

                              {/* Zone 2: Compliance Metrics Counter Badges */}
                              <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 shrink-0">
                                 {/* Total Items */}
                                 <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                    <span className="text-secondary font-medium">{t('total', 'Total')}:</span>
                                    <span className="font-bold text-primary">{snapTotal} Items</span>
                                 </div>

                                 <div className="h-3.5 w-px bg-light-gray/80" />

                                 {/* YES Compliant */}
                                 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-green text-green text-xs font-bold border border-green/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-green" />
                                    <span className="font-medium text-secondary">Yes:</span>
                                    <span>{snapYes}</span>
                                 </div>

                                 {/* NO */}
                                 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-red text-red text-xs font-bold border border-red/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red" />
                                    <span className="font-medium text-secondary">No:</span>
                                    <span>{snapNo}</span>
                                 </div>

                                 {/* N/A */}
                                 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white text-secondary text-xs font-bold border border-light-gray">
                                    <span className="w-1.5 h-1.5 rounded-full bg-secondary/60" />
                                    <span className="font-medium text-secondary">N/A:</span>
                                    <span className="text-primary">{snapNa}</span>
                                 </div>

                                 {/* Revised if any */}
                                 {snapDiscrepancies > 0 && (
                                    <>
                                       <div className="h-3.5 w-px bg-light-gray/80" />
                                       <div
                                          className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-orange text-orange text-xs font-bold border border-orange/20"
                                          title={t('star_revised_tooltip', "Auditor's answer differs from the lab's self-audit answer")}
                                       >
                                          <span className="w-1.5 h-1.5 rounded-full bg-orange" />
                                          <span className="font-medium text-secondary">{t('star_revised_title', 'Revised')}:</span>
                                          <span>{snapDiscrepancies}</span>
                                       </div>
                                    </>
                                 )}
                              </div>

                              {/* Zone 3: Score Breakdown */}
                              <div className="flex items-center gap-2 shrink-0">
                                 <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                                    <span className="text-secondary font-medium text-[11px]">{t('star_auditor_verified_rating', 'Auditor-Verified Rating')}:</span>
                                    <Star size={13} className="text-yellow fill-yellow shrink-0" />
                                    <span className="text-amber-950 font-extrabold text-xs">
                                       {starRating.toFixed(2)}
                                    </span>
                                 </div>

                                 <button
                                    type="button"
                                    onClick={() => setIsScoreModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                 >
                                    <Calculator size={13} />
                                    <span>Rating Breakdown</span>
                                 </button>
                              </div>
                           </div>

                           {/* Integrated Auditor Return Reason Bar if failed */}
                           {returnReason && (
                              <div className="border-t border-red/20 bg-light-red/40 px-4 py-3 flex items-start gap-2.5 text-xs">
                                 <div className="w-9 flex items-center justify-center shrink-0 pt-0.5">
                                    <div className="h-6 w-6 rounded-lg bg-red text-white flex items-center justify-center shadow-2xs">
                                       <RotateCcw size={13} />
                                    </div>
                                 </div>
                                 <div className="flex-1 space-y-0.5">
                                    <div className="flex items-center gap-2">
                                       <span className="font-bold text-red text-xs">
                                          {t('star_re_audit_requested', 'Re-Audit Requested')}
                                       </span>
                                       {assignedAuditor?.full_name && (
                                          <span className="text-[11px] text-secondary font-medium">
                                             • by {assignedAuditor.full_name}{assignedAuditor.email ? ` (${assignedAuditor.email})` : ''}
                                          </span>
                                       )}
                                    </div>
                                    <p className="text-[11px] text-secondary font-medium leading-relaxed">
                                       <span className="mr-1">{t('star_auditor_remark_prefix', 'Auditor Remark:')}</span>
                                       <span>{returnReason}</span>
                                    </p>
                                 </div>
                              </div>
                           )}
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
                                 placeholder="Search checklist items, clauses, findings..."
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
                                 <option value="ALL">All 10 Elements</option>
                                 {(selfAuditData?.elements || []).map((el) => (
                                    <option key={el.element_id} value={el.element_id}>
                                       {el.element_code}: {el.element_name} ({Number(el.weightage) * 100}%)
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
                                 <option value="ALL">All Responses</option>
                                 <option value="DISCREPANCIES">{t('star_revised_title', 'Revised')} ({snapDiscrepancies})</option>
                                 <option value="NO">No ({snapNo})</option>
                                 <option value="YES">Yes ({snapYes})</option>
                                 <option value="N/A">N/A ({snapNa})</option>
                              </select>
                              <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={14} />
                              </span>
                           </div>

                           {/* Clear Filter */}
                           {(selfAuditSelectedElement !== 'ALL' || selfAuditResponseFilter !== 'ALL' || selfAuditSearchQuery !== '') && (
                              <button
                                 type="button"
                                 onClick={() => {
                                    setSelfAuditSelectedElement('ALL');
                                    setSelfAuditResponseFilter('ALL');
                                    setSelfAuditSearchQuery('');
                                 }}
                                 className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0">
                                 {t('reset', 'Reset')}
                              </button>
                           )}
                        </div>

                        {/* 158-Item Side-by-Side Verification Findings Table (Read-Only) or Empty State */}
                        {filteredSnapshotVerificationItems.length === 0 ? (
                           <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-xs border border-light-gray">
                              <Inbox size={48} className="mb-4 opacity-40 text-primary" />
                              <p className="text-lg font-bold text-primary">
                                 {t('no_checklist_items_match', 'No checklist items match the filter criteria.')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                                 {t('try_clearing_filters', 'Try clearing filters or changing your search term.')}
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
               const isSaSubmitted = selfAuditData?.summary?.is_submitted || selfAuditData?.audit?.status === 'SUBMITTED';
               const rtpTotal = data?.stats?.rtp_summary?.total || 0;
               const rtpVerified = data?.stats?.rtp_summary?.verified || 0;
               const hasUnverifiedRtps = (rtpTotal > 0 && rtpVerified < rtpTotal) || Boolean(verificationAuditData?.has_unverified_rtps);

               if (!isSaSubmitted) {
                  // If cycle is in Re-Audit Attempt > 1
                   if ((cycle.current_attempt || 1) > 1) {
                      return (
                         <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                            <Clock size={44} className="mb-4 text-primary opacity-40" />
                            <p className="text-lg font-bold text-primary">
                               {t('star_reaudit_in_progress_title', 'Re-Audit in Progress')}
                            </p>
                            <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                                {t('star_reaudit_va_desc', 'Awaiting lab’s Self-Audit submission before Audit Verification can proceed.')}
                            </p>
                            {data?.verification_audit?.return_reason && (
                               <div className="mt-3 p-3.5 bg-light-red/30 border border-red/20 rounded-xl text-xs text-primary max-w-2xl text-left">
                                  <span className="font-bold text-red mr-1">Auditor Reason for Re-Audit:</span>
                                  {data.verification_audit.return_reason}
                               </div>
                            )}
                            {historySnapshots.length > 0 && (
                               <button
                                  type="button"
                                  onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                               >
                                  <span>{t('star_view_archived_attempt', 'View Archived Attempt')}</span>
                               </button>
                            )}
                         </div>
                      );
                   }

                  return (
                     <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                        <Lock size={44} className="mb-4 text-secondary opacity-40" />
                        <p className="text-lg font-bold text-primary">
                           {t('star_av_empty_title', 'Verification Not Started')}
                        </p>
                        <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                            {t('star_av_empty_desc', 'Awaiting lab’s Self-Audit submission before audit verification can proceed.')}
                        </p>
                     </div>
                  );
               }

               if (hasUnverifiedRtps) {
                  return (
                     <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                        <ShieldAlert size={44} className="mb-4 text-secondary opacity-40" />
                        <p className="text-lg font-bold text-primary">
                           {t('star_rtp_verification_required', 'RTP Verification Required')}
                        </p>
                        <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                            {t(
                               'star_rtp_verification_required_desc',
                              'Corrective Action Plan (RTP) from Safety Compliance and Self-Audit must be verified before an auditor can be assigned for Audit Verification.'
                           )}
                        </p>
                        <button
                           type="button"
                           onClick={() => setActiveTab('RTP')}
                           className="mt-4 inline-flex items-center justify-center rounded-xl bg-primary hover:bg-selected px-4 py-2 text-sm font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                        >
                           <span>{t('star_review_open_rtps', 'Review & Verify Open RTPs')}</span>
                        </button>
                     </div>
                  );
               }

               const verificationAudit = data?.verification_audit || selfAuditData?.verification_audit || null;
               const assignedAuditor = verificationAudit?.assigned_auditor || null;
               const isAuditorAssigned = Boolean(verificationAudit?.assigned_auditor_id || assignedAuditor);

               if (isAuditorAssigned) {
                  const isVerified = Boolean(
                     cycle.current_stage === 'COMMITTEE_ENDORSEMENT' ||
                     (verificationAudit?.status === 'SUBMITTED' && verificationAudit?.outcome === 'VERIFIED')
                  );
                  const isFailed = Boolean(
                     (cycle.current_stage === 'SAFETY_COMPLIANCE' || cycle.current_stage === 'SELF_AUDIT') &&
                     verificationAudit?.return_reason
                  );
                  const isPending = !isVerified && !isFailed;

                  const assignedAtDate = verificationAudit?.assigned_auditor_at
                     ? `${new Date(verificationAudit.assigned_auditor_at).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                       })}, ${new Date(verificationAudit.assigned_auditor_at).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                       })}`
                     : '—';

                  const failedAtDate = verificationAudit?.submitted_at
                     ? `${new Date(verificationAudit.submitted_at).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                       })}, ${new Date(verificationAudit.submitted_at).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                       })}`
                     : assignedAtDate;

                  const verifiedAtDate = verificationAudit?.submitted_at
                     ? `${new Date(verificationAudit.submitted_at).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                       })}, ${new Date(verificationAudit.submitted_at).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                       })}`
                     : (verificationAudit?.assigned_auditor_at
                        ? `${new Date(verificationAudit.assigned_auditor_at).toLocaleDateString('en-GB', {
                             day: 'numeric',
                             month: 'short',
                             year: 'numeric',
                          })}, ${new Date(verificationAudit.assigned_auditor_at).toLocaleTimeString('en-US', {
                             hour: '2-digit',
                             minute: '2-digit',
                             hour12: true,
                          })}`
                        : '—');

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
                                          {t('star_verification_pending', 'Verification Pending')}
                                       </span>
                                    </div>
                                    <p className="text-[11px] text-secondary font-medium">
                                       {t('star_auditor_assigned_at', 'Auditor assigned at')} {assignedAtDate}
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
                                          {t('star_audit_verification_failed', 'Audit Verification Failed')}
                                       </span>
                                       <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-light-red text-red border border-red/20">
                                          {t('star_re_audit_required_badge', 'Re-Audit Required')}
                                       </span>
                                    </div>
                                    <p className="text-[11px] text-secondary font-medium">
                                       {t('star_failed_at', 'Failed at')} {failedAtDate}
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
                                          {t('star_audit_verified', 'Audit Verified')}
                                       </span>
                                    </div>
                                    <p className="text-[11px] text-secondary font-medium">
                                       {verifiedAtDate}
                                    </p>
                                 </div>
                              </div>
                           )}

                           {/* Zone 2: Appointed Auditor Details or Compliance Metrics */}
                           {!isPending ? (
                              <div className="flex flex-nowrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60 shrink-0">
                                 {/* Total Items */}
                                 <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                    <span className="text-secondary font-medium">{t('total', 'Total')}:</span>
                                    <span className="font-bold text-primary">{verificationAuditData?.summary?.total_items || 158} Items</span>
                                 </div>

                                 <div className="h-3.5 w-px bg-light-gray/80" />

                                 {/* YES Compliant */}
                                 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-green text-green text-xs font-bold border border-green/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-green" />
                                    <span className="font-medium text-secondary">Yes:</span>
                                    <span>{verificationAuditData?.summary?.yes_count ?? 0}</span>
                                 </div>

                                 {/* NO */}
                                 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-red text-red text-xs font-bold border border-red/20">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red" />
                                    <span className="font-medium text-secondary">No:</span>
                                    <span>{verificationAuditData?.summary?.no_count ?? 0}</span>
                                 </div>

                                 {/* N/A */}
                                 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white text-secondary text-xs font-bold border border-light-gray">
                                    <span className="w-1.5 h-1.5 rounded-full bg-secondary/60" />
                                    <span className="font-medium text-secondary">N/A:</span>
                                    <span className="text-primary">{verificationAuditData?.summary?.na_count ?? 0}</span>
                                 </div>

                                 {/* Revised if any */}
                                 {(verificationAuditData?.summary?.discrepancy_count ?? 0) > 0 && (
                                    <>
                                       <div className="h-3.5 w-px bg-light-gray/80" />
                                       <div
                                          className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-light-orange text-orange text-xs font-bold border border-orange/20"
                                          title={t('star_revised_tooltip', "Auditor's answer differs from the lab's self-audit answer")}
                                       >
                                          <span className="w-1.5 h-1.5 rounded-full bg-orange" />
                                          <span className="font-medium text-secondary">{t('star_revised_title', 'Revised')}:</span>
                                          <span>{verificationAuditData?.summary?.discrepancy_count}</span>
                                       </div>
                                    </>
                                 )}
                              </div>
                           ) : (
                              <div className="flex flex-wrap items-center h-9 gap-2 px-3 bg-field rounded-xl border border-light-gray/60">
                                 {/* Appointed Auditor */}
                                 <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                    <span className="text-secondary font-medium">{t('star_appointed_auditor_label', 'Appointed Auditor')}:</span>
                                    <span className="font-bold text-primary">{assignedAuditor?.full_name || '—'}</span>
                                 </div>

                                 <div className="h-3.5 w-px bg-light-gray/80" />

                                 {/* Faculty (no border, no bg color) */}
                                 <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                    <span className="text-secondary font-medium">{t('faculty', 'Faculty')}:</span>
                                    <span className="font-semibold text-primary">{assignedAuditor?.faculty_name || '—'}</span>
                                 </div>

                                 {assignedAuditor?.email && (
                                    <>
                                       <div className="h-3.5 w-px bg-light-gray/80" />
                                       <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
                                          <span className="text-secondary font-medium">{t('email', 'Email')}:</span>
                                          <span className="font-semibold text-primary">{assignedAuditor.email}</span>
                                       </div>
                                    </>
                                 )}
                              </div>
                           )}

                           {/* Zone 3: Conditional Action Buttons */}
                           <div className="flex items-center gap-2 shrink-0">
                              {(isPending || isFailed) && (
                                 <button
                                    type="button"
                                    onClick={() => setIsAssignModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                 >
                                    <RotateCcw size={13} />
                                    <span>{t('star_reassign_auditor', 'Reassign Auditor')}</span>
                                 </button>
                              )}

                              {isVerified && (
                                 <>
                                    <div className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-amber-50 to-yellow/10 border border-yellow/40 text-xs font-bold shrink-0">
                                       <span className="text-secondary font-medium text-[11px]">{t('star_auditor_verified_rating', 'Auditor-Verified Rating')}:</span>
                                       <Star size={13} className="text-yellow fill-yellow shrink-0" />
                                       <span className="text-amber-950 font-extrabold text-xs">
                                          {Number(verificationAuditData?.summary?.star_rating ?? (data?.verification_audit as any)?.star_rating ?? 0).toFixed(2)}
                                       </span>
                                    </div>

                                    <button
                                       type="button"
                                       onClick={() => setIsScoreModalOpen(true)}
                                       className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary hover:bg-selected text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                                    >
                                       <Calculator size={13} />
                                       <span>{t('star_rating_breakdown', 'Rating Breakdown')}</span>
                                    </button>
                                 </>
                              )}
                           </div>
                        </div>

                        {isPending ? (
                           <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                              <Clock size={44} className="mb-4 text-primary opacity-40" />
                              <p className="text-lg font-bold text-primary">
                                 {t('star_awaiting_verification_findings_title', 'Awaiting Auditor Verification Findings')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                                  {t(
                                     'star_awaiting_verification_findings_desc',
                                    'Cross-faculty auditor has been appointed and is currently conducting the evaluation across the 158 checklist items. Findings, score breakdown, and verification outcome will appear here once submitted.'
                                 )}
                              </p>
                              {historySnapshots.length > 0 && (
                                 <button
                                    type="button"
                                    onClick={() => setSelectedAttempt(historySnapshots[0].attempt)}
                                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-selected text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                                 >
                                    <span>{t('star_view_archived_findings', 'View Archived Findings')}</span>
                                 </button>
                              )}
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
                                 placeholder="Search checklist items, clauses, findings..."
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
                                 <option value="ALL">All 10 Elements</option>
                                 {(verificationAuditData?.elements || selfAuditData?.elements || []).map((el) => (
                                    <option key={el.element_id} value={el.element_id}>
                                       {el.element_code}: {el.element_name} ({Number(el.weightage) * 100}%)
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
                                 <option value="ALL">All Responses</option>
                                 <option value="DISCREPANCIES">
                                    {t('star_revised_title', 'Revised')} ({verificationAuditData?.summary?.discrepancy_count ?? 0})
                                 </option>
                                 <option value="NO">No ({verificationAuditData?.summary?.no_count ?? 0})</option>
                                 <option value="YES">Yes ({verificationAuditData?.summary?.yes_count ?? 0})</option>
                                 <option value="N/A">N/A ({verificationAuditData?.summary?.na_count ?? 0})</option>
                              </select>
                              <span className="absolute inset-y-0 right-3 flex items-center text-secondary pointer-events-none">
                                 <ChevronDown size={14} />
                              </span>
                           </div>

                           {/* Clear Filter */}
                           {(selfAuditSelectedElement !== 'ALL' || selfAuditResponseFilter !== 'ALL' || selfAuditSearchQuery !== '') && (
                              <button
                                 type="button"
                                 onClick={() => {
                                    setSelfAuditSelectedElement('ALL');
                                    setSelfAuditResponseFilter('ALL');
                                    setSelfAuditSearchQuery('');
                                 }}
                                 className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0">
                                 {t('reset', 'Reset')}
                              </button>
                           )}
                        </div>

                        {/* 158-Item Side-by-Side Verification Findings Table (Read-Only) or Empty State */}
                        {filteredCurrentVerificationItems.length === 0 ? (
                           <div className="flex h-64 flex-col items-center justify-center text-secondary p-6 rounded-2xl bg-white shadow-xs border border-light-gray">
                              <Inbox size={48} className="mb-4 opacity-40 text-primary" />
                              <p className="text-lg font-bold text-primary">
                                 {t('no_checklist_items_match', 'No checklist items match the filter criteria.')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1 text-center max-w-sm">
                                 {t('try_clearing_filters', 'Try clearing filters or changing your search term.')}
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
                  <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
                     <UserCheck size={44} className="mb-4 text-secondary opacity-40" />
                     <p className="text-lg font-bold text-primary">
                        {t('star_ready_for_assignment_title', 'Ready for Auditor Assignment')}
                     </p>
                     <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                         {t(
                            'star_ready_for_assignment_desc',
                           'All prerequisite Safety Compliance, Self-Audit, and associated RTP submissions have been completed and submitted. A cross-faculty auditor may now be assigned for verification.'
                        )}
                     </p>
                     <button
                        type="button"
                        onClick={() => setIsAssignModalOpen(true)}
                        className="mt-4 inline-flex items-center justify-center rounded-xl bg-primary hover:bg-selected px-4 py-2 text-sm font-bold text-white shadow-xs transition active:scale-95 cursor-pointer"
                     >
                        <span>{t('star_assign_auditor', 'Assign Auditor')}</span>
                     </button>
                  </div>
               );
            })()
         )}

         {/* TAB 5: COMMITTEE DECISION (EMPTY STATE) */}
         {activeTab === 'COMMITTEE_ENDORSEMENT' && (
            <div className="rounded-2xl border border-light-gray bg-white p-12 py-16 text-center shadow-xs flex flex-col items-center justify-center">
               <Lock size={44} className="mb-4 text-secondary opacity-40" />
               <p className="text-lg font-bold text-primary">
                  {t('star_cd_empty_title', 'Review Not Started')}
               </p>
               <p className="text-sm font-medium text-secondary mt-1 max-w-2xl">
                   {t('star_cd_empty_desc', 'Awaiting completion of Audit Verification before committee action.')}
               </p>
            </div>
         )}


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
               isRfacReviewer={!activeSnapshot}
               readOnly={Boolean(activeSnapshot)}
               onRtpUpdated={() => {
                  setRtpModalOpen(false);
                  setSelectedRtp(null);
                  void reloadData();
               }}
            />
         )}

         {/* 10-Element Score Breakdown Modal */}
         {isScoreModalOpen && (() => {
            const isVerificationTab = activeTab === 'VERIFICATION_AUDIT';
            if (isVerificationTab) {
               const verifiedScores = activeSnapshot
                  ? (Array.isArray(activeSnapshot.scores_snapshot)
                     ? activeSnapshot.scores_snapshot
                     : activeSnapshot.scores_snapshot?.element_scores || [])
                  : ((data?.verification_audit as any)?.scores || []);
               const verifiedRating = activeSnapshot
                  ? (activeSnapshot.star_rating !== undefined && activeSnapshot.star_rating !== null
                     ? Number(activeSnapshot.star_rating)
                     : 0)
                  : ((data?.verification_audit as any)?.star_rating !== undefined && (data?.verification_audit as any)?.star_rating !== null
                     ? Number((data?.verification_audit as any)?.star_rating)
                     : 0);

               return (
                  <SelfAuditScoreModal
                     isOpen={isScoreModalOpen}
                     onClose={() => setIsScoreModalOpen(false)}
                     elementScores={verifiedScores}
                     totalContribution={verifiedRating}
                     starRating={verifiedRating}
                     starTier={`${verifiedRating.toFixed(2)} ★`}
                     title={t('star_auditor_verified_breakdown_title', 'Auditor-Verified Rating Breakdown')}
                     ratingLabel={t('star_auditor_verified_rating', 'Auditor-Verified Rating')}
                     ratingHint={t(
                        'star_auditor_verified_rating_hint',
                        "Calculated from the auditor's verification findings, submitted for final STAR Committee endorsement."
                     )}
                  />
               );
            }

            // Self-Audit Tab (Tab 2)
            const saScores = activeSnapshot
               ? snapshotSelfAuditScores.scores
               : (selfAuditData?.element_scores || []);
            const saTotal = activeSnapshot
               ? snapshotSelfAuditScores.total_contribution
               : Number(selfAuditData?.summary?.total_contribution || 0);
            const saRating = activeSnapshot
               ? snapshotSelfAuditScores.star_rating
               : Number(selfAuditData?.summary?.star_rating || 0);
            const saTier = activeSnapshot
               ? snapshotSelfAuditScores.star_tier
               : (selfAuditData?.summary?.star_tier || '0.00 ★');

            return (
               <SelfAuditScoreModal
                  isOpen={isScoreModalOpen}
                  onClose={() => setIsScoreModalOpen(false)}
                  elementScores={saScores}
                  totalContribution={saTotal}
                  starRating={saRating}
                  starTier={saTier}
                  title={t('star_self_audit_breakdown_title', 'Self-Audit Rating Breakdown')}
                  ratingLabel={t('star_self_audit_rating', 'Self-Audit Rating')}
                  ratingHint={t(
                     'star_self_audit_rating_hint',
                     'Calculated based on the self-audit responses and subject to audit verification and committee approval.'
                  )}
               />
            );
         })()}

         {/* Flag as Violation Confirmation Modal */}
         <ConfirmModal
            open={Boolean(itemToFlag)}
            variant="warning"
            title={t('star_confirm_flag_violation_title', 'Flag Item as Violation?')}
            message={
               itemToFlag ? (
                  <p className="text-sm text-secondary leading-relaxed px-1">
                     This will mark the <span className="font-bold text-primary">{itemToFlag.sc_code}</span> as <span className="font-bold text-primary">Violation Observed</span> and mandate a Corrective Action Plan (RTP).
                  </p>
               ) : null
            }
            confirmLabel={t('star_confirm_flag_btn', 'Yes, Flag as Violation')}
            cancelLabel={t('cancel', 'Cancel')}
            loading={Boolean(flaggingId && itemToFlag && flaggingId === itemToFlag.sc_id)}
            onConfirm={executeFlagViolation}
            onCancel={() => setItemToFlag(null)}
         />

         {/* Restore Compliance / Clear Flag Confirmation Modal */}
         <ConfirmModal
            open={Boolean(itemToClear)}
            variant="warning"
            title={t('star_confirm_clear_flag_title', 'Remove Violation Flag?')}
            message={
               itemToClear ? (
                  <p className="text-sm text-secondary leading-relaxed px-1">
                     {t(
                        'star_confirm_clear_flag_desc',
                        'This will remove the violation flag for {{code}} and remove its associated Corrective Action Plan (RTP). Do you want to proceed?',
                        { code: itemToClear.sc_code }
                     )}
                  </p>
               ) : null
            }
            confirmLabel={t('star_confirm_clear_flag_btn', 'Yes, Remove Flag')}
            cancelLabel={t('cancel', 'Cancel')}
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
            onAssigned={handleAuditorAssigned}
         />
      </div>
   );
}