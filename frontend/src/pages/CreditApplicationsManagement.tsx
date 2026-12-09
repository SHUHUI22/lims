import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   Search,
   ChevronDown,
   Circle,
   MinusCircle,
   AlertCircle,
   Inbox,
   Clock,
   ClipboardCheck,
   CheckCircle2,
   XCircle,
   Eye,
   ChevronLeft,
   UserCheck,
   Calendar,
   CalendarClock,
   Hash,
   MessageSquare,
   X,
} from 'lucide-react';
import { getUser } from '../services/auth.storage';
import {
   getMyCreditDecisions,
   getPendingCreditApprovals,
   reviewCreditApplication,
   type CreditApplication,
   type StageReview,
} from '../services/credit-application.api';
import TablePagination from '../components/equipment/tabs/shared/TablePagination';
import StatusModal from '../components/StatusModal';
import { getApiErrorText, type ErrorText } from '../utils/apiMessage';
import LoadError from '../components/LoadError';
import { useErrorPopup } from '../hooks/useErrorPopup';

const PAGE_SIZE = 10;

type FilterStatus = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
type DecisionFilter = 'ALL' | 'APPROVED' | 'REJECTED';
type TabType = 'pending' | 'all';

const getAppStages = (app?: CreditApplication | null): StageReview[] => {
   if (app?.stageReviews && app.stageReviews.length > 0) {
      return [...app.stageReviews].sort((a, b) => a.stage_order - b.stage_order);
   }
   return [];
};

export default function CreditApplicationsManagement() {
   const { t, i18n } = useTranslation();
   const { showActionError, errorPopup } = useErrorPopup();
   const currentUser = getUser();
   const [searchParams, setSearchParams] = useSearchParams();

   // URL query param routing for in-page Review / View
   const reviewAppId = searchParams.get('review');
   const viewAppId = searchParams.get('view');
   const activeAppId = reviewAppId || viewAppId;
   const isReviewMode = Boolean(reviewAppId);

   // Tabs & Filter States
   const [activeTab, setActiveTab] = useState<TabType>('pending');
   const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL');
   const [decisionFilter, setDecisionFilter] = useState<DecisionFilter>('ALL');
   const [searchQuery, setSearchQuery] = useState('');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');
   const [page, setPage] = useState(1);

   // Data States
   const [myDecisions, setMyDecisions] = useState<CreditApplication[]>([]);
   const [pendingApprovals, setPendingApprovals] = useState<CreditApplication[]>([]);
   const [loading, setLoading] = useState(true);
   const [pendingError, setPendingError] = useState<ErrorText | null>(null);
   const [decisionsError, setDecisionsError] = useState<ErrorText | null>(null);

   // Review Form State (for In-Page Review)
   const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
   const [approvedAmountInput, setApprovedAmountInput] = useState<string>('');
   const [approvedAmountError, setApprovedAmountError] = useState<string>('');
   const [remarks, setRemarks] = useState('');
   const [submittingReview, setSubmittingReview] = useState(false);

   // Status Notification Modal
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   const loadData = async () => {
      setLoading(true);
      try {
         const [decisionsRes, pendingRes] = await Promise.allSettled([
            getMyCreditDecisions(),
            getPendingCreditApprovals(),
         ]);

         if (decisionsRes.status === 'fulfilled') {
            setMyDecisions(decisionsRes.value.data || []);
            setDecisionsError(null);
         } else {
            setDecisionsError(getApiErrorText(decisionsRes.reason, 'credit.applications.load_failed'));
         }
         if (pendingRes.status === 'fulfilled') {
            const pendingList = (pendingRes.value.data || []).map((item) => item.application);
            setPendingApprovals(pendingList);
            setPendingError(null);
         } else {
            setPendingError(getApiErrorText(pendingRes.reason, 'credit.applications.load_failed'));
         }
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      loadData();
   }, []);

   // Find currently active application for In-Page View / Review
   const currentActiveApp = activeAppId
      ? [...pendingApprovals, ...myDecisions].find(
         (a) => (a.credit_application_id || a.id) === activeAppId
      ) || null
      : null;

   const activeAppStages = currentActiveApp ? getAppStages(currentActiveApp) : [];
   const currentPendingStage = activeAppStages.find((s) => s.status === 'PENDING');
   const isFinalRfacStage = currentPendingStage
      ? currentPendingStage.stage_order === 3 || currentPendingStage.stage_order === activeAppStages.length
      : false;

   // Synchronize initial approved amount when active app changes
   useEffect(() => {
      if (currentActiveApp && isReviewMode) {
         setDecision('APPROVED');
         const requested = Number(currentActiveApp.requestedAmount ?? 0);
         const currentRuleLimit = currentActiveApp.credit_rule?.max_credit_limit
            ? Number(currentActiveApp.credit_rule.max_credit_limit)
            : Infinity;
         const prefillAmount = currentRuleLimit !== Infinity ? Math.min(requested, currentRuleLimit) : requested;
         setApprovedAmountInput(
            currentActiveApp.approvedAmount !== null && currentActiveApp.approvedAmount !== undefined
               ? String(currentActiveApp.approvedAmount)
               : String(prefillAmount)
         );
         setApprovedAmountError('');
         setRemarks('');
      }
   }, [currentActiveApp?.id, currentActiveApp?.credit_application_id, isReviewMode]);

   // Validate approved amount on input change for RFaC
   useEffect(() => {
      if (decision === 'APPROVED' && isFinalRfacStage && currentActiveApp) {
         if (approvedAmountInput) {
            const amount = parseFloat(approvedAmountInput);
            const currentRuleLimit = currentActiveApp.credit_rule?.max_credit_limit
               ? Number(currentActiveApp.credit_rule.max_credit_limit)
               : Infinity;
            const submissionLimit = currentActiveApp.ruleLimitAtSubmission != null
               ? Number(currentActiveApp.ruleLimitAtSubmission)
               : (currentActiveApp.rule_limit_at_submission != null
                  ? Number(currentActiveApp.rule_limit_at_submission)
                  : null);
            const maxRuleLimit = submissionLimit != null
               ? Math.max(submissionLimit, currentRuleLimit === Infinity ? 0 : currentRuleLimit)
               : currentRuleLimit;

            if (!isNaN(amount) && amount > maxRuleLimit) {
               setApprovedAmountError(
                  t('credit.applications.amount_cannot_exceed_requested', 'Approved amount cannot exceed maximum limit of RM {{amt}}', {
                     amt: maxRuleLimit.toFixed(2),
                  })
               );
            } else {
               setApprovedAmountError('');
            }
         } else {
            setApprovedAmountError('');
         }
      } else {
         setApprovedAmountError('');
      }
   }, [approvedAmountInput, decision, isFinalRfacStage, currentActiveApp, t]);

   const getMyReview = (app: CreditApplication) => {
      const stages = getAppStages(app);
      // 1. Direct match on assigned_approver user_id
      let rev = stages.find(
         (s) => (s.status === 'APPROVED' || s.status === 'REJECTED') && s.assigned_approver?.user_id === currentUser?.user_id
      );
      if (rev) return rev;

      // 2. If Stage 1 matched by email (supervisor)
      if (
         app.supervisorEmail &&
         currentUser?.email &&
         app.supervisorEmail.toLowerCase() === currentUser.email.toLowerCase()
      ) {
         const s1 = stages.find((s) => s.stage_order === 1 && (s.status === 'APPROVED' || s.status === 'REJECTED'));
         if (s1) return s1;
      }

      // 3. If Super Admin (RFaC Stage 3)
      if (currentUser?.role === 'SUPER_ADMIN') {
         const s3 = stages.find((s) => s.stage_order === 3 && (s.status === 'APPROVED' || s.status === 'REJECTED'));
         if (s3) return s3;
      }

      // Fallback: any decided review
      return stages.find((s) => s.status === 'APPROVED' || s.status === 'REJECTED');
   };

   // Filter Logic for Table
   const currentSourceList = activeTab === 'pending' ? pendingApprovals : myDecisions;
   const currentLoadError = activeTab === 'pending' ? pendingError : decisionsError;

   const filteredApplications = currentSourceList.filter((app) => {
      if (activeTab === 'all') {
         if (statusFilter !== 'ALL' && app.status !== statusFilter) {
            return false;
         }
         if (decisionFilter !== 'ALL') {
            const myRev = getMyReview(app);
            if (!myRev || myRev.status !== decisionFilter) {
               return false;
            }
         }
      }
      if (startDate || endDate) {
         const dateStr = new Date(app.submitted_at || app.dateTime).toISOString().slice(0, 10);
         if (startDate && dateStr < startDate) return false;
         if (endDate && dateStr > endDate) return false;
      }
      if (searchQuery.trim()) {
         const q = searchQuery.toLowerCase().trim();
         const matchId = (app.credit_application_id || app.id || '').toLowerCase().includes(q);
         const matchTitle = (app.projectTitle || '').toLowerCase().includes(q);
         const matchApplicant = (app.user?.full_name || '').toLowerCase().includes(q);
         const matchEmail = (app.user?.email || '').toLowerCase().includes(q);
         const matchMatric = (app.user?.internal_user?.matric_or_staff_id || '').toLowerCase().includes(q);
         const matchSupervisor = (app.supervisorName || app.supervisor || '').toLowerCase().includes(q);
         if (!matchId && !matchTitle && !matchApplicant && !matchEmail && !matchMatric && !matchSupervisor) {
            return false;
         }
      }
      return true;
   });

   // Pagination
   const paginatedApplications = filteredApplications.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

   // Navigation Handlers
   const handleOpenReview = (app: CreditApplication) => {
      setSearchParams({ review: app.credit_application_id || app.id });
      setDecision('APPROVED');
      setApprovedAmountInput(
         app.approvedAmount !== null && app.approvedAmount !== undefined
            ? String(app.approvedAmount)
            : String(app.requestedAmount)
      );
      setApprovedAmountError('');
      setRemarks('');
   };

   const handleOpenView = (app: CreditApplication) => {
      setSearchParams({ view: app.credit_application_id || app.id });
   };

   const handleBackToList = () => {
      setSearchParams({});
   };



   // Submit Review
   const handleSubmitReview = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!currentActiveApp) return;

      const numAmount = parseFloat(approvedAmountInput);
      if (decision === 'APPROVED' && isFinalRfacStage) {
         if (isNaN(numAmount) || numAmount <= 0) {
            return;
         }
         const currentRuleLimit = currentActiveApp.credit_rule?.max_credit_limit
            ? Number(currentActiveApp.credit_rule.max_credit_limit)
            : Infinity;
         const submissionLimit = currentActiveApp.ruleLimitAtSubmission != null
            ? Number(currentActiveApp.ruleLimitAtSubmission)
            : (currentActiveApp.rule_limit_at_submission != null
               ? Number(currentActiveApp.rule_limit_at_submission)
               : null);
         const maxRuleLimit = submissionLimit != null
            ? Math.max(submissionLimit, currentRuleLimit === Infinity ? 0 : currentRuleLimit)
            : currentRuleLimit;

         if (numAmount > maxRuleLimit) {
            setApprovedAmountError(
               t('credit.applications.amount_cannot_exceed_requested', 'Approved amount cannot exceed maximum limit of RM {{amt}}', {
                  amt: maxRuleLimit.toFixed(2),
               })
            );
            return;
         }
      }

      setSubmittingReview(true);

      try {
         await reviewCreditApplication(currentActiveApp.credit_application_id || currentActiveApp.id, {
            decision,
            approved_amount: decision === 'APPROVED' && isFinalRfacStage ? numAmount : undefined,
            remarks: remarks.trim() || undefined,
         });

         handleBackToList();
         setStatusModal({
            open: true,
            type: 'success',
            title: t('credit.applications.review_submitted', 'Review Submitted'),
            message: t('credit.applications.review_submitted_msg', 'Your decision has been submitted successfully.'),
         });
         await loadData();
      } catch (err: any) {
         showActionError(err, 'common.submit_failed', 'credit.applications.review_failed');
      } finally {
         setSubmittingReview(false);
      }
   };

   const getDateLocale = () => {
      const lang = i18n.language || 'en';
      return lang === 'bm' || lang === 'ms' || lang.startsWith('ms') ? 'ms-MY' : 'en-GB';
   };

   const formatSubmittedDate = (dateStr?: string) => {
      if (!dateStr) return '-';
      try {
         const d = new Date(dateStr);
         if (isNaN(d.getTime())) return dateStr;
         return d.toLocaleDateString(getDateLocale(), {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
         });
      } catch {
         return dateStr;
      }
   };

   const formatDecisionDate = (dateStr?: string) => {
      if (!dateStr) return '';
      try {
         const d = new Date(dateStr);
         if (isNaN(d.getTime())) return dateStr;
         const datePart = d.toLocaleDateString(getDateLocale(), {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
         });
         const timePart = d.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
         });
         return `${datePart}, ${timePart}`;
      } catch {
         return dateStr;
      }
   };

   const formatUserCategory = (cat?: string | null): string => {
      if (!cat) return '-';
      const key = `roles.${cat.toLowerCase()}`;
      const translated = t(key);
      if (translated && translated !== key) {
         return translated;
      }
      return cat
         .replace(/_/g, ' ')
         .toLowerCase()
         .split(' ')
         .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
         .join(' ');
   };

   const formatApproverDisplay = (
      stageOrder: number,
      rawName?: string | null,
      appContext?: any,
      stageStatus?: string
   ): string => {
      if (stageStatus === 'SKIPPED') {
         return rawName || '-';
      }

      if (stageOrder === 3) {
         return 'Research Facility Centre (RFaC)';
      }

      if (stageOrder === 1) {
         if (!rawName || rawName === 'Not assigned') {
            return t('credit.overview.not_assigned');
         }

         const applicantRole =
            appContext?.user?.role?.role_name ||
            appContext?.user?.role ||
            appContext?.credit_rule?.user_category ||
            '';
         const isStaff = String(applicantRole).toUpperCase() === 'STAFF';

         const name = rawName;
         const cleaned = name.replace(/\s*\(SV\s*-[^)]+\)/i, '').trim();
         const lower = cleaned.toLowerCase();

         if (
            lower.includes('(supervisor)') ||
            lower.includes('(head of department)') ||
            lower.includes('(dean)') ||
            lower.includes('(deputy dean)')
         ) {
            return cleaned;
         }

         if (lower.includes('hod') || lower.includes('head of department')) {
            return `${cleaned} (Head of Department)`;
         }

         if (isStaff) {
            return `${cleaned} (Head of Department)`;
         }

         return `${cleaned} (Supervisor)`;
      }

      if (stageOrder === 2) {
         if (!rawName || rawName === 'Not assigned') {
            return t('credit.overview.not_assigned');
         }
         const name = rawName;
         const lower = name.toLowerCase();
         if (
            lower.includes('(deputy dean)') ||
            lower.includes('(dean)') ||
            lower.includes('(director)') ||
            lower.includes('(head of department)') ||
            lower.includes('(executive director)')
         ) {
            return name;
         }

         if (lower.includes('deputy dean')) {
            return `${name} (Deputy Dean)`;
         }
         if (lower.includes('executive director')) {
            return `${name} (Executive Director)`;
         }
         if (lower.includes('director')) {
            return `${name} (Director)`;
         }
         if (lower.includes('dean')) {
            return `${name} (Dean)`;
         }
         if (lower.includes('hod') || lower.includes('head of department')) {
            return `${name} (Head of Department)`;
         }
         return `${name} (Dean)`;
      }

      return rawName || 'Not assigned';
   };



   // Check if the current logged-in user is an active pending approver for this application
   const canUserReview = (app: CreditApplication) => {
      if (app.status !== 'PENDING') return false;
      const applicantUserId = app.user?.user_id || (app as any).user_id;
      if (applicantUserId && currentUser?.user_id && applicantUserId === currentUser.user_id) {
         return false;
      }
      const stages = getAppStages(app);
      const pendingStage = stages.find((s) => s.status === 'PENDING');
      if (!pendingStage) return false;

      // 1. If assigned specifically to this user for the current pending stage
      if (pendingStage.assigned_approver?.user_id === currentUser?.user_id) {
         return true;
      }

      // 2. If current user is SUPER_ADMIN: can ONLY review Stage 3 (Final Stage RFaC).
      // Intermediate stages (Stage 1 or Stage 2) cannot be reviewed by Central Administrator.
      if (
         currentUser?.role === 'SUPER_ADMIN' &&
         (pendingStage.stage_order === 3 || pendingStage.stage_order === stages.length)
      ) {
         return true;
      }

      // 3. If student supervisor matched by email (ONLY for Stage 1 if unassigned to a specific user)
      if (
         pendingStage.stage_order === 1 &&
         !pendingStage.assigned_approver?.user_id &&
         app.supervisorEmail &&
         currentUser?.email &&
         app.supervisorEmail.toLowerCase() === currentUser.email.toLowerCase()
      ) {
         return true;
      }

      return false;
   };

   const renderStepStatus = (step: StageReview) => {
      switch (step.status) {
         case 'APPROVED':
            return {
               label: t('common.status_approved', 'Approved'),
               icon: <CheckCircle2 size={20} className="text-green fill-light-green shrink-0 z-10 bg-white" />,
               badgeClass: 'text-green font-bold text-xs',
            };
         case 'REJECTED':
            return {
               label: t('common.status_rejected', 'Rejected'),
               icon: <XCircle size={20} className="text-red fill-light-red shrink-0 z-10 bg-white" />,
               badgeClass: 'text-red font-bold text-xs',
            };
         case 'PENDING':
            return {
               label: t('credit.common.awaiting_decision', 'Awaiting decision'),
               icon: <Clock size={20} className="text-yellow fill-light-yellow shrink-0 z-10 bg-white" />,
               badgeClass: 'text-yellow font-bold text-xs',
            };
         case 'SKIPPED':
            return {
               label: t('credit.common.skipped', 'Skipped'),
               icon: <MinusCircle size={20} className="text-slate-400 fill-slate-100 shrink-0 z-10 bg-white" />,
               badgeClass: 'text-slate-400 font-medium text-xs',
            };
         case 'WAITING':
         default:
            return {
               label: t('common.not_started', 'Not started'),
               icon: <Circle size={20} className="text-slate-300 fill-white stroke-[2.5] shrink-0 z-10 bg-white" />,
               badgeClass: 'text-secondary font-medium text-xs',
            };
      }
   };

   const renderAppStatusBadge = (status: string) => {
      const s = String(status || 'PENDING').toUpperCase();
      switch (s) {
         case 'APPROVED':
            return (
               <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-28 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
                  {t('common.status_approved', 'Approved')}
               </span>
            );
         case 'REJECTED':
            return (
               <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-28 py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
                  {t('common.status_rejected', 'Rejected')}
               </span>
            );
         case 'PENDING':
         default:
            return (
               <span className="inline-flex items-center justify-center font-bold text-yellow bg-light-yellow w-28 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
                  {t('common.status_pending', 'Pending')}
               </span>
            );
      }
   };

   const renderMyDecisionBadge = (app: CreditApplication) => {
      const myReview = getMyReview(app);
      if (!myReview) return <span className="text-secondary font-medium text-xs">—</span>;

      if (myReview.status === 'APPROVED') {
         return (
            <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-28 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
               {t('common.status_approved', 'Approved')}
            </span>
         );
      }
      if (myReview.status === 'REJECTED') {
         return (
            <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-28 py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
               {t('common.status_rejected', 'Rejected')}
            </span>
         );
      }

      return <span className="text-secondary font-medium text-xs">—</span>;
   };

   const renderCurrentStatusBadge = (app: CreditApplication) => {
      const s = String(app.status || 'PENDING').toUpperCase();
      if (s === 'APPROVED') {
         return (
            <span className="inline-flex items-center justify-center font-bold text-green bg-light-green w-28 py-1.5 leading-none rounded-full text-xs border border-green/20 whitespace-nowrap">
               {t('common.status_approved', 'Approved')}
            </span>
         );
      }
      if (s === 'REJECTED') {
         return (
            <span className="inline-flex items-center justify-center font-bold text-red bg-light-red w-28 py-1.5 leading-none rounded-full text-xs border border-red/20 whitespace-nowrap">
               {t('common.status_rejected', 'Rejected')}
            </span>
         );
      }

      return (
         <span className="inline-flex items-center justify-center font-bold text-yellow bg-light-yellow w-28 py-1.5 leading-none rounded-full text-xs border border-yellow/20 whitespace-nowrap">
            {t('common.status_pending', 'Pending')}
         </span>
      );
   };

   const pendingCount = pendingApprovals.length;
   const totalDecisionsCount = myDecisions.length;

   const hasActiveFilters = Boolean(
      searchQuery.trim() ||
      (activeTab === 'all' && (statusFilter !== 'ALL' || decisionFilter !== 'ALL')) ||
      startDate ||
      endDate
   );

   const resetFilters = () => {
      setSearchQuery('');
      setStatusFilter('ALL');
      setDecisionFilter('ALL');
      setStartDate('');
      setEndDate('');
      setPage(1);
   };

   // ==========================================
   // RENDER: In-Page Review / Details View
   // ==========================================
   if (activeAppId) {
      if (loading) {
         return (
            <div className="flex-1 flex flex-col items-center justify-center py-20">
               <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
               <p className="mt-4 text-sm text-secondary font-medium">{t('credit.applications.loading_application_details')}</p>
            </div>
         );
      }

      if (!currentActiveApp) {
         // the application is looked up in the loaded lists: if one failed to load,
         // it is unknown whether the application exists, so show the load error, not "not found"
         const listLoadError = pendingError ?? decisionsError;
         return (
            <div className="space-y-6 flex flex-col min-h-[calc(100vh-140px)] pb-6">
               <div className="flex items-center gap-3">
                  <button
                     type="button"
                     onClick={handleBackToList}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={t('credit.applications.back_to_credit_applications', 'Back to Credit Applications')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <h1 className="text-3xl font-bold text-primary">
                     {t('credit.common.credit_applications', 'Credit Applications')}
                  </h1>
               </div>
               {listLoadError ? (
                  <LoadError message={listLoadError} onRetry={loadData} />
               ) : (
               <div className="bg-white rounded-2xl border border-light-gray p-12 text-center shadow-xs">
                  <Inbox size={48} className="mx-auto mb-3 text-secondary opacity-40" />
                  <h3 className="text-xl font-bold text-primary">{t('credit.applications.application_not_found', 'Application Not Found')}</h3>
                  <p className="text-sm text-secondary mt-1 max-w-md mx-auto">
                     {t('credit.applications.application_not_found_desc', 'The requested credit application could not be found or you do not have permission to view it.')}
                  </p>
                  <button
                     type="button"
                     onClick={handleBackToList}
                     className="mt-6 px-5 py-2.5 bg-primary text-white font-bold text-xs rounded-xl shadow-xs hover:bg-selected transition cursor-pointer"
                  >
                     {t('credit.applications.return_to_applications', 'Return to Applications List')}
                  </button>
               </div>
               )}
            </div>
         );
      }

      const userCanDoReview = canUserReview(currentActiveApp);
      const isReviewing = isReviewMode && userCanDoReview;

      return (
         <div className="space-y-6 flex flex-col min-h-[calc(100vh-140px)] pb-6">
            {/* Page Header */}
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={handleBackToList}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('credit.applications.back_to_credit_applications', 'Back to Credit Applications')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">
                     {isReviewing
                        ? t('credit.applications.review_credit_application', 'Review Credit Application')
                        : t('credit.applications.credit_application_details', 'Credit Application Details')}
                  </h1>
               </div>
            </div>

            {/* Main Form Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray space-y-6">
               {/* Meta Details Summary Cards */}
               <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Card 1: Credit Application ID */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Hash size={20} />
                     </div>
                     <div className="min-w-0 flex-1">
                        <span className="text-xs font-semibold text-secondary block">{t('credit.common.credit_application_id', 'Credit Application ID')}</span>
                        <code className="text-sm font-mono text-primary font-bold select-all block pt-0.5 break-all">
                           {currentActiveApp.credit_application_id || currentActiveApp.id}
                        </code>
                     </div>
                  </div>

                  {/* Card 2: User Category */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <UserCheck size={20} />
                     </div>
                     <div className="min-w-0">
                        <span className="text-xs font-semibold text-secondary block">{t('common.user_category', 'User Category')}</span>
                        <span className="text-sm font-bold text-primary truncate block">
                           {formatUserCategory(
                              (currentActiveApp as any).credit_rule?.user_category ||
                              currentActiveApp.user?.role?.role_name ||
                              currentActiveApp.user?.role
                           )}
                        </span>
                     </div>
                  </div>

                  {/* Card 3: Submitted Date */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Calendar size={20} />
                     </div>
                     <div className="min-w-0">
                        <span className="text-xs font-semibold text-secondary block">{t('credit.common.submitted_date', 'Submitted Date')}</span>
                        <span className="text-sm font-bold text-primary truncate block">
                           {formatSubmittedDate(currentActiveApp.submitted_at || currentActiveApp.dateTime)}
                        </span>
                     </div>
                  </div>

                  {/* Card 4: Academic Period */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <CalendarClock size={20} />
                     </div>
                     <div className="min-w-0">
                        <span className="text-xs font-semibold text-secondary block">{t('credit.applications.academic_period', 'Academic Period')}</span>
                        <span className="text-sm font-bold text-primary truncate block">
                           {currentActiveApp.academic_period?.period_name || t('credit.applications.not_specified', 'Standard')}
                        </span>
                     </div>
                  </div>
               </div>

               {/* Form Content */}
               <form onSubmit={handleSubmitReview} className="space-y-6">
                  {/* Section A - Applicant Information */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_a_applicant_info')}
                     </h4>
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.full_name', 'Full Name')}</label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.user?.full_name || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.faculty', 'Faculty')}</label>
                           <input
                              type="text"
                              disabled
                              value={
                                 currentActiveApp.user?.internal_user?.faculty?.faculty_name ||
                                 (currentActiveApp.user?.internal_user?.department as any)?.department_name ||
                                 (currentActiveApp.user?.internal_user?.department as any)?.faculty_name ||
                                 '-'
                              }
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        {!currentActiveApp.user?.role?.role_name?.includes('STUDENT') && (
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">{t('credit.common.position', 'Position')}</label>
                              <input
                                 type="text"
                                 disabled
                                 value={currentActiveApp.user?.internal_user?.position || 'Staff'}
                                 className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                              />
                           </div>
                        )}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {currentActiveApp.user?.role?.role_name?.includes('STUDENT')
                                 ? t('credit.common.matric_number', 'Matric Number')
                                 : t('credit.common.staff_id', 'Staff ID')}
                           </label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.user?.internal_user?.matric_or_staff_id || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.contact_number', 'Contact Number')}</label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.user?.contact_number || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.common.official_email', 'Official UM Email')}</label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.user?.email || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                     </div>
                  </div>

                  {/* Section B - Research Information */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_b_research_info')}
                     </h4>
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2 sm:col-span-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.research_project_title', 'Research / Project Title')}
                           </label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.projectTitle || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('common.supervisor_pi', 'Supervisor / Principal Investigator (PI) Full Name')}
                           </label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.supervisorName || currentActiveApp.supervisor || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('credit.applications.supervisor_email_req', 'Supervisor / Principal Investigator (PI) Email')}
                           </label>
                           <input
                              type="text"
                              disabled
                              value={currentActiveApp.supervisorEmail || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                     </div>
                  </div>

                  {/* Section C - Credit Request Information */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_c_credit_info')}
                     </h4>
                     <div className="space-y-4">
                        <div className={`grid gap-4 ${currentActiveApp.status === 'APPROVED' && currentActiveApp.approvedAmount !== undefined && currentActiveApp.approvedAmount !== null ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">
                                 {t('credit.common.requested_amount_rm', 'Requested Amount (RM)')}
                              </label>
                              <input
                                 type="text"
                                 disabled
                                 value={`RM ${Number(currentActiveApp.requestedAmount ?? 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                 className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-bold cursor-not-allowed"
                              />
                           </div>
                           {currentActiveApp.status === 'APPROVED' && currentActiveApp.approvedAmount !== undefined && currentActiveApp.approvedAmount !== null && (
                              <div className="flex flex-col gap-2">
                                 <label className="text-sm font-semibold text-green">
                                    {t('credit.common.approved_amount_rm', 'Approved Amount (RM)')}
                                 </label>
                                 <input
                                    type="text"
                                    disabled
                                    value={`RM ${Number(currentActiveApp.approvedAmount).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                    className="w-full rounded-xl border border-green/30 bg-light-green/20 px-4 py-3 text-green text-sm focus:outline-none font-bold cursor-not-allowed"
                                 />
                              </div>
                           )}
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {t('credit.common.justification', 'Justification of Application')}
                           </label>
                           <div className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed whitespace-pre-wrap leading-relaxed min-h-[90px]">
                              {currentActiveApp.justification || '-'}
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Section D - Approval Stages */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <div className="flex items-center justify-between border-b border-light-gray pb-2.5">
                        <h4 className="text-sm font-bold text-primary">
                           {t('credit.applications.section_d_approval_workflow', 'Section D - Approval Stages')}
                        </h4>
                        {renderAppStatusBadge(currentActiveApp.status)}
                     </div>

                     <div className="space-y-0 pl-1 pt-2">
                        {getAppStages(currentActiveApp).map((stage, idx, arr) => {
                           const isLast = idx === arr.length - 1;
                           const statusConfig = renderStepStatus(stage);
                           const approverName = formatApproverDisplay(
                              stage.stage_order,
                              stage.approver_name || stage.assigned_approver?.full_name,
                              currentActiveApp,
                              stage.status
                           );

                           return (
                              <div key={stage.review_id || stage.stage_order} className="relative flex items-start gap-3.5 pb-6 last:pb-1">
                                 {!isLast && (
                                    <div
                                       className="absolute left-[9px] top-[20px] bottom-0 w-0.5 bg-slate-200"
                                       aria-hidden="true"
                                    />
                                 )}

                                 <div className="relative z-10 flex items-center justify-center mt-0.5">
                                    {statusConfig.icon}
                                 </div>

                                 <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                       <span className="text-sm font-bold text-primary">
                                          {t('credit.applications.stage_n', 'Stage {{n}}', { n: stage.stage_order })}
                                       </span>
                                       <span className="text-secondary/70 font-medium select-none">•</span>
                                       <span className={statusConfig.badgeClass}>
                                          {statusConfig.label}
                                       </span>
                                       {(stage.decided_at || stage.decidedAt) && (stage.status === 'APPROVED' || stage.status === 'REJECTED') && (
                                          <>
                                             <span className="text-secondary/70 font-medium select-none">•</span>
                                             <span className="text-xs font-medium text-slate-400">
                                                {formatDecisionDate((stage.decided_at || stage.decidedAt) ?? undefined)}
                                             </span>
                                          </>
                                       )}
                                    </div>

                                    <div className="text-xs text-secondary mt-1">
                                       <span className="font-normal">{t('credit.common.approver', 'Approver')}: </span>
                                       <span className="font-semibold text-primary">{approverName || 'Not assigned'}</span>
                                    </div>


                                    {stage.remarks && (
                                       <div
                                          className={`mt-2 text-[11px] leading-snug break-words p-2 rounded-r-lg shadow-2xs ${stage.status === 'REJECTED'
                                             ? 'text-red bg-light-red/40 border border-red/20 border-l-2 border-l-red'
                                             : 'text-secondary bg-white border border-slate-200/80 border-l-2 border-l-slate-400'
                                             }`}
                                       >
                                          <div
                                             className={`flex items-start gap-1.5 ${stage.status === 'REJECTED' ? 'text-red' : 'text-slate-700'
                                                }`}
                                          >
                                             <MessageSquare
                                                size={11}
                                                className={`shrink-0 mt-0.5 ${stage.status === 'REJECTED' ? 'text-red' : 'text-slate-600'
                                                   }`}
                                             />
                                             <div>
                                                <span className="font-semibold">
                                                   {t('common.remark', 'Remark')}:{' '}
                                                </span>
                                                <span
                                                   className={
                                                      stage.status === 'REJECTED' ? 'text-red font-medium' : 'text-secondary'
                                                   }
                                                >
                                                   {stage.remarks}
                                                </span>
                                             </div>
                                          </div>
                                       </div>
                                    )}

                                 </div>
                              </div>
                           );
                        })}
                     </div>
                  </div>

                  {/* Section E - Review Decision Form (Only in Review Mode) */}
                  {isReviewing ? (
                     <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                        <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5 flex items-center gap-1">
                           <span>{t('credit.applications.section_e_review_decision', 'Section E - Review Decision')}</span>
                           <span className="text-red">*</span>
                        </h4>

                        {/* Decision Toggle */}
                        <div className="grid grid-cols-2 gap-4">
                           <button
                              type="button"
                              onClick={() => setDecision('APPROVED')}
                              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-bold transition-all cursor-pointer ${decision === 'APPROVED'
                                 ? 'bg-light-green border-green text-green ring-2 ring-green/20 shadow-xs'
                                 : 'border-light-gray text-secondary hover:bg-slate-50 bg-white'
                                 }`}
                           >
                              <CheckCircle2 size={18} className="text-green" />
                              <span>{t('common.approve', 'Approve')}</span>
                           </button>

                           <button
                              type="button"
                              onClick={() => setDecision('REJECTED')}
                              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-bold transition-all cursor-pointer ${decision === 'REJECTED'
                                 ? 'bg-light-red border-red text-red ring-2 ring-red/20 shadow-xs'
                                 : 'border-light-gray text-secondary hover:bg-slate-50 bg-white'
                                 }`}
                           >
                              <XCircle size={18} className="text-red" />
                              <span>{t('common.reject', 'Reject')}</span>
                           </button>
                        </div>

                        {/* Approved Amount Input - Only RFaC (Final Stage) can adjust amount */}
                        {decision === 'APPROVED' && isFinalRfacStage && (() => {
                           const currentRuleLimit = currentActiveApp.credit_rule?.max_credit_limit
                              ? Number(currentActiveApp.credit_rule.max_credit_limit)
                              : Infinity;
                           const submissionLimit = currentActiveApp.ruleLimitAtSubmission != null
                              ? Number(currentActiveApp.ruleLimitAtSubmission)
                              : (currentActiveApp.rule_limit_at_submission != null
                                 ? Number(currentActiveApp.rule_limit_at_submission)
                                 : null);
                           const maxAllowed = submissionLimit != null
                              ? Math.max(submissionLimit, currentRuleLimit === Infinity ? 0 : currentRuleLimit)
                              : currentRuleLimit;
                           const isRuleLowered = currentRuleLimit !== Infinity && submissionLimit != null && submissionLimit > currentRuleLimit;

                           return (
                              <div className="flex flex-col gap-2">
                                 <div className="flex justify-between items-center">
                                    <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                                       <span>{t('credit.common.approved_amount_rm', 'Approved Amount (RM)')}</span>
                                       <span className="text-red">*</span>
                                    </label>
                                    <span className="text-xs text-secondary font-medium">
                                       Max Limit: RM {maxAllowed.toFixed(2)}
                                    </span>
                                 </div>
                                 <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    value={approvedAmountInput}
                                    onChange={(e) => setApprovedAmountInput(e.target.value)}
                                    placeholder="e.g. 500.00"
                                    required
                                    className={`w-full rounded-xl border bg-white px-4 py-3 text-primary text-sm focus:outline-none transition font-medium ${approvedAmountError ? 'border-red focus:border-red' : 'border-light-gray focus:border-primary'
                                       }`}
                                 />
                                 {isRuleLowered && (
                                    <span className="text-xs text-amber-800 font-semibold flex items-center gap-1.5 mt-0.5">
                                       <AlertCircle size={14} className="shrink-0 text-amber-600" />
                                       <span>
                                          {t('credit.applications.grandfathered_approval_rule_hint',
                                             'You can approve up to RM {{maxLimit}} (max limit at time of submission). New max limit is now RM {{currentLimit}}.',
                                             {
                                                maxLimit: submissionLimit.toFixed(2),
                                                currentLimit: currentRuleLimit.toFixed(2),
                                             }
                                          )}
                                       </span>
                                    </span>
                                 )}
                                 {approvedAmountError && (
                                    <span className="text-xs text-red font-semibold flex items-center gap-1.5 mt-0.5">
                                       <AlertCircle size={14} className="shrink-0" />
                                       <span>{approvedAmountError}</span>
                                    </span>
                                 )}
                              </div>
                           );
                        })()}

                        {/* Remarks */}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                              <span>
                                 {decision === 'REJECTED'
                                    ? t('credit.applications.rejection_reason_remarks', 'Rejection Remarks (Mandatory)')
                                    : t('credit.applications.approval_remarks_optional', 'Remarks (Optional)')}
                              </span>
                              {decision === 'REJECTED' && <span className="text-red">*</span>}
                           </label>
                           <textarea
                              rows={4}
                              value={remarks}
                              onChange={(e) => setRemarks(e.target.value)}
                              required={decision === 'REJECTED'}
                              placeholder={
                                 decision === 'REJECTED'
                                    ? t('credit.applications.rejection_reason_placeholder', 'Specify the reason for rejection...')
                                    : t('credit.applications.approval_remarks_placeholder', 'Add any instructions or remarks...')
                              }
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                           />
                        </div>

                     </div>
                  ) : null}

                  {/* Footer Buttons */}
                  {(isReviewing || userCanDoReview) && (
                     <div className="border-t border-light-gray pt-6 flex gap-3">
                        {isReviewing ? (
                           <>
                              <button
                                 type="button"
                                 onClick={handleBackToList}
                                 disabled={submittingReview}
                                 className="flex-1 py-2.5 border border-light-gray text-secondary hover:text-primary hover:bg-slate-50 font-bold rounded-xl text-sm transition cursor-pointer"
                              >
                                 {t('common.cancel', 'Cancel')}
                              </button>
                              <button
                                 type="submit"
                                 disabled={submittingReview}
                                 className={`flex-1 py-2.5 text-white font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center gap-1.5 ${decision === 'APPROVED'
                                    ? 'bg-primary hover:bg-selected'
                                    : 'bg-red hover:bg-red-max'
                                    }`}
                              >
                                 {submittingReview ? (
                                    <>
                                       <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                       <span>{t('common.submitting')}</span>
                                    </>
                                 ) : (
                                    decision === 'APPROVED'
                                       ? t('credit.applications.confirm_approval', 'Confirm Approval')
                                       : t('credit.applications.confirm_rejection', 'Confirm Rejection')
                                 )}
                              </button>
                           </>
                        ) : userCanDoReview ? (
                           <button
                              type="button"
                              onClick={() => handleOpenReview(currentActiveApp)}
                              className="w-full sm:w-auto px-6 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm flex items-center justify-center gap-1.5 ml-auto"
                           >
                              <Eye size={16} />
                              <span>{t('credit.applications.review_this_application', 'Review This Application')}</span>
                           </button>
                        ) : null}
                     </div>
                  )}
               </form>
            </div>

            {/* Status Modal Notification */}
            {errorPopup}
            {statusModal && (
               <StatusModal
                  open={statusModal.open}
                  type={statusModal.type}
                  title={statusModal.title}
                  message={statusModal.message}
                  onClose={() => setStatusModal(null)}
               />
            )}
         </div>
      );
   }

   // ==========================================
   // RENDER: Applications Table View
   // ==========================================
   return (
      <div className="space-y-4 flex-1 flex flex-col">
         {/* Page Header */}
         <div>
            <h1 className="text-3xl font-bold text-primary">
               {t('credit.common.credit_applications', 'Credit Applications')}
            </h1>
         </div>

         {/* Navigation Tabs Bar */}
         <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
               {/* Tab 1: Pending My Review */}
               <button
                  type="button"
                  onClick={() => {
                     setActiveTab('pending');
                     setPage(1);
                  }}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'pending'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <Clock size={15} className={activeTab === 'pending' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('credit.applications.pending_my_review', 'Pending My Review')}</span>
                  {pendingCount > 0 && (
                     <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-semibold rounded-full bg-orange/20 text-orange leading-none">
                        {pendingCount}
                     </span>
                  )}
               </button>

               {/* Tab 2: My Decisions */}
               <button
                  type="button"
                  onClick={() => {
                     setActiveTab('all');
                     setPage(1);
                  }}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'all'
                     ? 'border-primary text-primary bg-white shadow-2xs'
                     : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                     }`}
               >
                  <ClipboardCheck size={15} className={activeTab === 'all' ? 'text-primary' : 'text-secondary'} />
                  <span>{t('credit.applications.my_decisions', 'My Decisions')}</span>
                  <span className="ml-2 inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-semibold rounded-full bg-slate-100 text-secondary leading-none">
                     {totalDecisionsCount}
                  </span>
               </button>
            </div>
         </div>

         {/* Tab Subtitle */}
         <p className="text-sm text-secondary">
            {activeTab === 'pending'
               ? t('credit.applications.pending_reviews_subtitle', 'Applications waiting for your review and decision.')
               : t('credit.applications.my_decisions_subtitle', 'Applications you have already approved or rejected.')}
         </p>

         {/* Filter Bar */}
         <div className="bg-white p-4 rounded-2xl border border-light-gray shadow-xs flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
               <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                     setSearchQuery(e.target.value);
                     setPage(1);
                  }}
                  placeholder={t('credit.common.search_applications_placeholder', 'Search by application ID, applicant name, applicant email...')}
                  className="w-full pl-10 pr-9 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
               />
               <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
               />
               {searchQuery && (
                  <button
                     type="button"
                     onClick={() => {
                        setSearchQuery('');
                        setPage(1);
                     }}
                     className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary p-0.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
                     title={t('common.clear', 'Clear')}
                  >
                     <X size={14} />
                  </button>
               )}
            </div>

            {/* My Decision Dropdown (only on My Decisions tab) */}
            {activeTab === 'all' && (
               <div className="relative shrink-0">
                  <select
                     value={decisionFilter}
                     onChange={(e) => {
                        setDecisionFilter(e.target.value as DecisionFilter);
                        setPage(1);
                     }}
                     aria-label={t('credit.applications.filter_by_my_decision')}
                     className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer hover:border-slate-300 transition"
                  >
                     <option value="ALL">{t('credit.applications.my_decision_all', 'My Decision: All')}</option>
                     <option value="APPROVED">{t('credit.applications.my_decision_approved', 'My Decision: Approved')}</option>
                     <option value="REJECTED">{t('credit.applications.my_decision_rejected', 'My Decision: Rejected')}</option>
                  </select>
                  <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                     <ChevronDown size={14} />
                  </span>
               </div>
            )}

            {/* Overall Application Status Dropdown (only on My Decisions tab) */}
            {activeTab === 'all' && (
               <div className="relative shrink-0">
                  <select
                     value={statusFilter}
                     onChange={(e) => {
                        setStatusFilter(e.target.value as FilterStatus);
                        setPage(1);
                     }}
                     aria-label={t('credit.applications.filter_by_overall_status')}
                     className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer hover:border-slate-300 transition"
                  >
                     <option value="ALL">{t('credit.applications.current_status_all', 'Overall Application Status: All')}</option>
                     <option value="PENDING">{t('credit.applications.current_status_pending', 'Overall Application Status: Pending')}</option>
                     <option value="APPROVED">{t('credit.applications.current_status_approved', 'Overall Application Status: Approved')}</option>
                     <option value="REJECTED">{t('credit.applications.current_status_rejected', 'Overall Application Status: Rejected')}</option>
                  </select>
                  <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                     <ChevronDown size={14} />
                  </span>
               </div>
            )}

            {/* Date Range Filter */}
            <div className="flex items-center justify-center gap-2 rounded-xl border border-light-gray bg-white px-3 py-2 text-xs text-secondary shadow-2xs font-semibold shrink-0">
               <Calendar size={14} className="text-secondary shrink-0" />
               <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                     setStartDate(e.target.value);
                     setPage(1);
                  }}
                  aria-label={t('common.start_date')}
                  className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer"
               />
               <span className="text-secondary font-bold">-</span>
               <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                     setEndDate(e.target.value);
                     setPage(1);
                  }}
                  aria-label={t('common.end_date')}
                  className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer"
               />
               {(startDate || endDate) && (
                  <button
                     type="button"
                     onClick={() => {
                        setStartDate('');
                        setEndDate('');
                        setPage(1);
                     }}
                     className="ml-1 p-0.5 text-secondary hover:text-red rounded-full hover:bg-light-red transition cursor-pointer shrink-0"
                     title={t('common.clear', 'Clear')}
                  >
                     <X size={13} />
                  </button>
               )}
            </div>

            {/* Reset Filters Button */}
            {hasActiveFilters && (
               <button
                  type="button"
                  onClick={resetFilters}
                  className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition cursor-pointer shrink-0 active:scale-95"
                  title={t('common.reset_all_filters')}
               >
                  <span>{t('common.reset', 'Reset')}</span>
               </button>
            )}
         </div>

         {/* Applications Table Card */}
         {loading ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center py-16 min-h-[360px]">
               <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
               <p className="mt-3 text-xs text-secondary font-medium">{t('credit.applications.loading_applications')}</p>
            </div>
         ) : currentLoadError ? (
            <LoadError message={currentLoadError} onRetry={loadData} />
         ) : filteredApplications.length === 0 ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center text-secondary p-8 text-center min-h-[360px]">
               <Inbox size={48} className="mb-2 opacity-40 text-primary" />
               <p className="text-lg font-bold text-secondary">
                  {hasActiveFilters
                     ? t('credit.common.no_applications_match_filter', 'No credit applications match the filter criteria.')
                     : (activeTab === 'pending'
                        ? t('credit.applications.no_pending_reviews', 'No applications awaiting your review.')
                        : t('credit.applications.no_reviewed_applications_yet', 'No reviewed applications yet'))}
               </p>
               <p className="text-sm font-medium text-secondary mt-1">
                  {hasActiveFilters
                     ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                     : (activeTab === 'pending'
                        ? t('credit.applications.all_caught_up', 'You are all caught up! New applications assigned to you will appear here.')
                        : t('credit.applications.no_reviewed_applications_desc', 'Applications you have approved or rejected will appear here.'))}
               </p>
            </div>
         ) : (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm overflow-hidden">
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead className="bg-field sticky top-0 z-10 shadow-2xs">
                        <tr className="border-b border-light-gray text-xs font-extrabold text-secondary bg-field">
                           <th className="px-6 py-3.5 bg-field">{t('credit.common.credit_application_id', 'Credit Application ID')}</th>
                           <th className="px-6 py-3.5 bg-field">{t('credit.applications.applicant', 'Applicant')}</th>
                           <th className="px-6 py-3.5 bg-field">{t('credit.common.submitted_date', 'Submitted Date')}</th>
                           <th className="px-6 py-3.5 bg-field whitespace-nowrap">{t('credit.common.requested_amount_rm', 'Requested Amount (RM)')}</th>
                           <th className="px-6 py-3.5 bg-field whitespace-nowrap">{t('credit.common.approved_amount_rm', 'Approved Amount (RM)')}</th>
                           {activeTab === 'all' ? (
                              <>
                                 <th className="px-6 py-3.5 bg-field text-center">{t('credit.applications.my_decision', 'My Decision')}</th>
                                 <th className="px-6 py-3.5 bg-field text-center">{t('credit.applications.current_status', 'Overall Application Status')}</th>
                              </>
                           ) : (
                              <th className="px-6 py-3.5 bg-field text-center">{t('common.status', 'Status')}</th>
                           )}
                           <th className="px-6 py-3.5 bg-field text-center w-32">{t('common.actions', 'Actions')}</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-light-gray bg-white text-xs">
                        {paginatedApplications.map((app) => {
                           const userCanReview = canUserReview(app);

                           return (
                              <tr
                                 key={app.id}
                                 onClick={() => {
                                    if (userCanReview) {
                                       handleOpenReview(app);
                                    } else {
                                       handleOpenView(app);
                                    }
                                 }}
                                 className="cursor-pointer transition-colors hover:bg-slate-50/70 group"
                              >
                                 {/* Credit Application ID */}
                                 <td className="px-6 py-4 font-mono whitespace-nowrap">
                                    <span
                                       className="text-primary border-b border-dashed border-primary/40 group-hover:border-indigo group-hover:text-indigo transition-all duration-150 font-semibold cursor-pointer pb-0.5"
                                       title={app.credit_application_id || app.id}
                                    >
                                       {(app.credit_application_id || app.id)?.length > 8
                                          ? `${(app.credit_application_id || app.id).slice(0, 8)}...`
                                          : (app.credit_application_id || app.id)}
                                    </span>
                                 </td>

                                 {/* Applicant */}
                                 <td className="px-6 py-4 text-primary font-semibold whitespace-nowrap">
                                    {app.user?.full_name || '—'}
                                 </td>

                                 {/* Submitted Date */}
                                 <td className="px-6 py-4 text-primary font-semibold whitespace-nowrap">
                                    {formatSubmittedDate(app.submitted_at || app.dateTime)}
                                 </td>

                                 {/* Requested Amount */}
                                 <td className="px-6 py-4 text-primary font-bold whitespace-nowrap">
                                    RM {Number(app.requestedAmount ?? 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                 </td>

                                 {/* Approved Amount */}
                                 <td className="px-6 py-4 whitespace-nowrap">
                                    {app.status === 'APPROVED' && app.approvedAmount !== undefined && app.approvedAmount !== null ? (
                                       <span className="font-bold text-green">
                                          RM {Number(app.approvedAmount).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                       </span>
                                    ) : (
                                       <span className="text-secondary/60 font-medium">—</span>
                                    )}
                                 </td>

                                 {/* Status Badge */}
                                 {activeTab === 'all' ? (
                                    <>
                                       <td className="px-6 py-4 text-center whitespace-nowrap">
                                          {renderMyDecisionBadge(app)}
                                       </td>
                                       <td className="px-6 py-4 text-center whitespace-nowrap">
                                          {renderCurrentStatusBadge(app)}
                                       </td>
                                    </>
                                 ) : (
                                    <td className="px-6 py-4 text-center">
                                       {renderAppStatusBadge(app.status)}
                                    </td>
                                 )}

                                 {/* Action */}
                                 <td className="px-6 py-4 text-center whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>
                                       {userCanReview ? (
                                          <button
                                             type="button"
                                             onClick={() => handleOpenReview(app)}
                                             className="flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-xl text-xs bg-primary text-white hover:bg-selected transition cursor-pointer shadow-xs active:scale-95 shrink-0"
                                          >
                                             <Eye size={14} />
                                             <span>{t('credit.applications.review', 'Review')}</span>
                                          </button>
                                       ) : (
                                          <button
                                             type="button"
                                             onClick={() => handleOpenView(app)}
                                             className="flex items-center justify-center gap-1.5 font-bold px-4 py-2 rounded-xl text-xs bg-primary text-white hover:bg-selected transition cursor-pointer shadow-xs active:scale-95 shrink-0"
                                          >
                                             <Eye size={14} />
                                             <span>{t('common.view', 'View')}</span>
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

               {/* Pagination Bar */}
               {filteredApplications.length > PAGE_SIZE && (
                  <div className="px-6 py-3.5 border-t border-light-gray bg-field/30">
                     <TablePagination
                        page={page}
                        pageSize={PAGE_SIZE}
                        total={filteredApplications.length}
                        onPageChange={setPage}
                        className="w-full"
                     />
                  </div>
               )}
            </div>
         )}

         {/* Status Modal Notification */}
         {errorPopup}
         {statusModal && (
            <StatusModal
               open={statusModal.open}
               type={statusModal.type}
               title={statusModal.title}
               message={statusModal.message}
               onClose={() => setStatusModal(null)}
            />
         )}
      </div>
   );
}
