import { useEffect, useState, useRef, Fragment } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
   UserCheck,
   AlertCircle,
   Inbox,
   Search,
   ChevronDown,
   ClipboardList,
   ArrowLeftRight,
   CheckCircle2,
   XCircle,
   Clock,
   Circle,
   MinusCircle,
   Maximize2,
   Minimize2,
   ChevronLeft,
   Coins,
   CalendarClock,
   MessageSquare,
} from 'lucide-react';
import { getUser } from '../services/auth.storage';
import { getCreditRules, getAcademicPeriods, type CreditRule, type AcademicPeriod } from '../services/creditConfig';
import { getProfile, type ProfileResponse } from '../services/profile.api';
import {
   getMyCreditApplications,
   createCreditApplication,
   getMyCreditTransactions,
   type CreditApplication,
   type CreditTransactionItem,
} from '../services/credit-application.api';
import { formatDate, formatDatetime, formatTime } from '../utils/dateUtils';
import StatusModal from '../components/StatusModal';
import { getCredits, getBookingDetails, type BookingRow } from '../services/booking';
import BookingDetailsModal from '../components/BookingDetailsModal';
import { getMockUmStaffList, type MockUmStaff } from '../services/mockUm';
import { getApiErrorMessage, getApiErrorText, isServerUnavailable, type ErrorText, getApiErrorTitle } from '../utils/apiMessage';
import LoadError from '../components/LoadError';
import InlineError from '../components/InlineError';

type TabType = 'eligibility' | 'history';
type EligibilityFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
type HistoryFilter = 'ALL' | 'TOP_UP' | 'DEDUCTION' | 'EXPIRED';

export default function CreditOverview() {
   const { t } = useTranslation();
   const currentUser = getUser();
   const navigate = useNavigate();

   // Navigation & Filter States
   const [searchParams, setSearchParams] = useSearchParams();
   const isApplyPage = searchParams.get('apply') === 'true' || searchParams.get('action') === 'apply' || searchParams.get('view') === 'apply';
   const [activeTab, setActiveTab] = useState<TabType>('eligibility');
   const [eligibilityFilter, setEligibilityFilter] = useState<EligibilityFilter>('ALL');
   const [appSearchQuery, setAppSearchQuery] = useState('');
   const [appStartDate, setAppStartDate] = useState('');
   const [appEndDate, setAppEndDate] = useState('');
   const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('ALL');
   const [expandedAppId, setExpandedAppId] = useState<string | null>(null);
   const [txSearchQuery, setTxSearchQuery] = useState('');
   const [startDate, setStartDate] = useState('');
   const [endDate, setEndDate] = useState('');

   // Booking Details Modal State
   const [selectedBooking, setSelectedBooking] = useState<BookingRow | null>(null);
   const [loadingBookingDetails, setLoadingBookingDetails] = useState(false);
   const [bookingDetailsError, setBookingDetailsError] = useState<string | null>(null);
   const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

   const handleOpenBookingDetails = async (bookingId: string) => {
      setIsBookingModalOpen(true);
      setLoadingBookingDetails(true);
      setBookingDetailsError(null);
      setSelectedBooking(null);
      try {
         const res = await getBookingDetails(bookingId);
         setSelectedBooking(res.data);
      } catch (err: any) {
         setBookingDetailsError(getApiErrorMessage(t, err, 'booking.common.failed_load_booking_details'));
      } finally {
         setLoadingBookingDetails(false);
      }
   };

   // Credit Rules & User Category States
   const [rules, setRules] = useState<CreditRule[]>([]);
   const [loadingRules, setLoadingRules] = useState(true);
   const [rulesError, setRulesError] = useState<ErrorText | null>(null);
   const [userRule, setUserRule] = useState<CreditRule | null>(null);
   const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriod[]>([]);

   // Applications State
   const [applications, setApplications] = useState<CreditApplication[]>([]);
   const [applicationsError, setApplicationsError] = useState<ErrorText | null>(null);
   const [transactionsError, setTransactionsError] = useState<ErrorText | null>(null);
   const [creditError, setCreditError] = useState<ErrorText | null>(null);
   const [totalUsed, setTotalUsed] = useState(0.0);
   const [pendingHold, setPendingHold] = useState(0.0);
   const [isExpired, setIsExpired] = useState(false);
   const [expiredAmount, setExpiredAmount] = useState(0.0);
   const [transactions, setTransactions] = useState<CreditTransactionItem[]>([]);

   // Apply Page Form States
   const [applyingCredit, setApplyingCredit] = useState(false);
   const [projectTitle, setProjectTitle] = useState('');
   const [supervisorName, setSupervisorName] = useState('');
   const [supervisorEmail, setSupervisorEmail] = useState('');
   const [selectedSupervisor, setSelectedSupervisor] = useState<MockUmStaff | null>(null);
   const [supervisorSearchQuery, setSupervisorSearchQuery] = useState('');
   const [supervisorSearchResults, setSupervisorSearchResults] = useState<MockUmStaff[]>([]);
   const [isSearchingSupervisor] = useState(false);
   const [supervisorError, setSupervisorError] = useState('');
   const [isSupervisorDropdownOpen, setIsSupervisorDropdownOpen] = useState(false);
   const supervisorDropdownRef = useRef<HTMLDivElement>(null);
   const [requestedAmount, setRequestedAmount] = useState('');
   const [justification, setJustification] = useState('');
   const [declarationConfirmed, setDeclarationConfirmed] = useState(false);
   const [amountError, setAmountError] = useState('');
   const [profile, setProfile] = useState<ProfileResponse | null>(null);
   const [profileError, setProfileError] = useState<ErrorText | null>(null);
   const [profileReloadKey, setProfileReloadKey] = useState(0);

   // Status Modal State
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

   const fetchCreditDetails = async () => {
      try {
         const res = await getCredits();
         if (res.data) {
            const used = Math.max(Number(res.data.credit_balance) - Number(res.data.remaining_credit), 0);
            setTotalUsed(used);
            setPendingHold(Number(res.data.pending_hold || 0));
            setIsExpired(!!res.data.is_expired);
            setExpiredAmount(Number(res.data.expired_amount || 0));
         }
         setCreditError(null);
      } catch (e) {
         setCreditError(getApiErrorText(e, 'credit.overview.load_credit_failed'));
      }
   };

   // Fetch applications, credit balance and transactions; each can fail on its own
   const fetchApplications = async () => {
      await Promise.all([
         getMyCreditApplications()
            .then((res) => {
               setApplications(res.data || []);
               setApplicationsError(null);
            })
            .catch((e) => setApplicationsError(getApiErrorText(e, 'credit.applications.load_failed'))),
         fetchCreditDetails(),
         getMyCreditTransactions()
            .then((res) => {
               setTransactions(res.data || []);
               setTransactionsError(null);
            })
            .catch((e) => setTransactionsError(getApiErrorText(e, 'credit.overview.load_transactions_failed'))),
      ]);
   };

   useEffect(() => {
      if (currentUser?.user_id) {
         fetchApplications();
      }
   }, [currentUser?.user_id]);

   // Fetch user profile on mount
   useEffect(() => {
      const fetchProfile = async () => {
         try {
            setProfileError(null);
            const res = await getProfile();
            setProfile(res.data);
         } catch (e) {
            console.error('Failed to fetch user profile:', e);
            setProfileError(getApiErrorText(e, 'credit.overview.load_profile_failed'));
         }
      };
      fetchProfile();
   }, [profileReloadKey]);

   // Fetch Credit Rules
   const fetchRules = async () => {
      try {
         setLoadingRules(true);
         setRulesError(null);
         const response = await getCreditRules();
         setRules(response.data || []);
      } catch (error) {
         setRulesError(getApiErrorText(error, 'credit.overview.load_rules_failed'));
      } finally {
         setLoadingRules(false);
      }
   };

   useEffect(() => {
      fetchRules();
   }, []);

   // Fetch Academic Periods
   useEffect(() => {
      const fetchPeriods = async () => {
         try {
            const response = await getAcademicPeriods();
            setAcademicPeriods(response.data || []);
         } catch (error) {
            console.error('Failed to fetch academic periods:', error);
         }
      };
      fetchPeriods();
   }, []);

   // Resolve user's active credit rule
   useEffect(() => {
      if (currentUser?.role && rules.length > 0) {
         const matched = rules.find((r) => r.user_category === currentUser.role);
         setUserRule(matched || null);
      } else {
         setUserRule(null);
      }
   }, [rules, currentUser?.role]);

   // Validate amount on input change
   useEffect(() => {
      if (requestedAmount && userRule) {
         const amount = parseFloat(requestedAmount);
         const maxLimit = parseFloat(String(userRule.max_credit_limit));
         if (isNaN(amount) || amount <= 0) {
            setAmountError(t('credit.overview.invalid_amount', 'Please enter a valid amount'));
         } else if (amount > maxLimit) {
            setAmountError(
               t('credit.overview.amount_exceeds_limit', 'Requested amount exceeds your maximum limit of RM {{limit}}', {
                  limit: maxLimit.toFixed(2),
               })
            );
         } else {
            setAmountError('');
         }
      } else {
         setAmountError('');
      }
   }, [requestedAmount, userRule, t]);

   // Preload staff list when apply page opens
   const [allStaffList, setAllStaffList] = useState<MockUmStaff[]>([]);
   const [staffError, setStaffError] = useState<ErrorText | null>(null);
   const [staffReloadKey, setStaffReloadKey] = useState(0);
   const [filterOwnFacultyOnly, setFilterOwnFacultyOnly] = useState<boolean>(true);

   const getStaffPriority = (staff: MockUmStaff, userFaculty?: string, userDepartment?: string) => {
      const uFac = (userFaculty || '').trim().toLowerCase();
      const uDept = (userDepartment || '').trim().toLowerCase();
      const sFac = (staff.faculty_name || '').trim().toLowerCase();
      const sDept = (staff.department_name || '').trim().toLowerCase();

      if (uDept && sDept && uDept === sDept) {
         return { tier: 1, label: 'my_department' };
      }
      if (uFac && sFac && uFac === sFac) {
         return { tier: 2, label: 'my_faculty' };
      }
      return { tier: 3, label: 'other_faculty' };
   };

   const sortAndFilterStaff = (
      rawList: MockUmStaff[],
      query: string,
      filterOwnFac: boolean,
      userFaculty?: string,
      userDepartment?: string
   ) => {
      const q = query.trim().toLowerCase();
      const uFac = (userFaculty || '').trim().toLowerCase();

      let list = rawList;

      if (q) {
         list = list.filter(
            (s) =>
               s.full_name.toLowerCase().includes(q) ||
               s.email.toLowerCase().includes(q) ||
               s.faculty_name.toLowerCase().includes(q) ||
               (s.department_name && s.department_name.toLowerCase().includes(q))
         );
      }

      if (filterOwnFac && uFac) {
         list = list.filter((s) => (s.faculty_name || '').trim().toLowerCase() === uFac);
      }

      return [...list].sort((a, b) => {
         const pA = getStaffPriority(a, userFaculty, userDepartment);
         const pB = getStaffPriority(b, userFaculty, userDepartment);
         if (pA.tier !== pB.tier) {
            return pA.tier - pB.tier;
         }
         return a.full_name.localeCompare(b.full_name);
      });
   };

   useEffect(() => {
      if (!isApplyPage) return;
      let isMounted = true;
      getMockUmStaffList()
         .then((res) => {
            if (isMounted) {
               const staff = res.data || [];
               setAllStaffList(staff);
            }
         })
         .catch((err) => {
            console.error('Failed to preload UM staff directory:', err);
            if (isMounted) setStaffError(getApiErrorText(err, 'common.load_staff_directory_failed'));
         });
      return () => {
         isMounted = false;
      };
   }, [isApplyPage, staffReloadKey]);

   // Supervisor search from UM directory effect
   useEffect(() => {
      if (!isApplyPage) return;
      const filtered = sortAndFilterStaff(
         allStaffList,
         supervisorSearchQuery,
         filterOwnFacultyOnly,
         profile?.faculty ?? undefined,
         profile?.department ?? undefined
      );
      setSupervisorSearchResults(filtered);
   }, [
      supervisorSearchQuery,
      filterOwnFacultyOnly,
      allStaffList,
      profile?.faculty,
      profile?.department,
      isApplyPage,
   ]);

   // Close supervisor dropdown when clicking outside
   useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
         if (
            supervisorDropdownRef.current &&
            !supervisorDropdownRef.current.contains(event.target as Node)
         ) {
            setIsSupervisorDropdownOpen(false);
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
   }, []);

   const handleSelectSupervisor = (staff: MockUmStaff) => {
      setSelectedSupervisor(staff);
      setSupervisorName(staff.full_name);
      setSupervisorEmail(staff.email);
      setSupervisorSearchQuery('');
      setSupervisorSearchResults([]);
      setIsSupervisorDropdownOpen(false);
      setSupervisorError('');
   };

   const handleClearSupervisor = () => {
      setSelectedSupervisor(null);
      setSupervisorName('');
      setSupervisorEmail('');
      setSupervisorSearchQuery('');
      setSupervisorSearchResults(allStaffList);
      setIsSupervisorDropdownOpen(false);
   };

   // Render Donut Chart metrics & Credit Eligibility
   const approvedApplications = applications.filter((app) => app.status === 'APPROVED');
   const totalApproved = approvedApplications
      .reduce((sum, app) => sum + (Number(app.approvedAmount) || Number(app.requestedAmount) || 0), 0);
   const displayTotalUsed = totalApproved > 0 ? totalUsed : 0.0;

   // Calculate Expired At from approved applications
   const latestExpiryDate = approvedApplications.reduce<string | null>((latest, app) => {
      let endDate = app.academic_period?.end_date;
      if (!endDate && app.academic_period_id) {
         const found = academicPeriods.find((p) => p.period_id === app.academic_period_id);
         if (found) endDate = found.end_date;
      }
      if (!endDate && userRule) {
         const matchingActive = academicPeriods.find(
            (p) => p.status === 'ACTIVE' && (
               (userRule.validity_type === 'SEMESTER' && p.period_type === 'SEMESTER') ||
               (userRule.validity_type === 'ACADEMIC_YEAR' && p.period_type === 'ACADEMIC_YEAR')
            )
         );
         if (matchingActive) endDate = matchingActive.end_date;
      }
      if (!endDate) return latest;
      if (!latest || new Date(endDate) > new Date(latest)) {
         return endDate;
      }
      return latest;
   }, null);

   const isCreditPeriodExpired = isExpired || (latestExpiryDate ? (() => {
      const d = new Date(latestExpiryDate);
      d.setHours(23, 59, 59, 999);
      return new Date().getTime() > d.getTime();
   })() : false);

   const unexpiredRemaining = Math.max(totalApproved - displayTotalUsed, 0);
   const remainingBalance = isCreditPeriodExpired ? 0 : unexpiredRemaining;
   const availableCredit = isCreditPeriodExpired ? 0 : Math.max(remainingBalance - pendingHold, 0);
   const displayExpiredAmount = expiredAmount > 0 ? expiredAmount : unexpiredRemaining;

   const maxApps = userRule ? userRule.max_application : 0;
   const activeAppsCount = applications.filter(
      (app) => app.status !== 'REJECTED'
   ).length;
   const remainingApps = userRule ? Math.max(maxApps - activeAppsCount, 0) : 0;
   const hasPendingApp = applications.some((app) => app.status === 'PENDING');
   const hasRemainingBalance = remainingBalance > 0;

   const handleOpenApplyPage = () => {
      if (!userRule || remainingApps <= 0 || hasRemainingBalance || hasPendingApp) {
         return;
      }
      setProjectTitle('');
      setSupervisorName('');
      setSupervisorEmail('');
      setSelectedSupervisor(null);
      setSupervisorSearchQuery('');
      setSupervisorSearchResults(allStaffList);
      setSupervisorError('');
      setIsSupervisorDropdownOpen(false);
      setRequestedAmount('');
      setJustification('');
      setDeclarationConfirmed(false);
      setAmountError('');
      setSearchParams({ apply: 'true' });
      window.scrollTo(0, 0);
      const mainContainer = document.querySelector('.overflow-y-auto');
      if (mainContainer) {
         mainContainer.scrollTo({ top: 0, behavior: 'instant' });
      }
   };

   const handleCloseApplyPage = () => {
      setSelectedSupervisor(null);
      setSupervisorSearchQuery('');
      setSupervisorSearchResults([]);
      setSupervisorError('');
      setIsSupervisorDropdownOpen(false);
      setSearchParams({});
      window.scrollTo(0, 0);
      const mainContainer = document.querySelector('.overflow-y-auto');
      if (mainContainer) {
         mainContainer.scrollTo({ top: 0, behavior: 'instant' });
      }
   };

   const isStudent = currentUser?.role
      ? ['UG_STUDENT', 'PG_COURSEWORK_STUDENT', 'PG_RESEARCH_STUDENT'].includes(currentUser.role)
      : false;

   const handleApplySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!userRule) return;

      if (hasPendingApp) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('common.error', 'Error'),
            message: t('credit.overview.pending_app_exists_err', 'You already have a credit application pending review.'),
         });
         return;
      }

      if (remainingApps <= 0) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('common.error', 'Error'),
            message: t('credit.overview.max_applications_reached', 'Application limit reached for the active period'),
         });
         return;
      }

      if (hasRemainingBalance) {
         setStatusModal({
            open: true,
            type: 'error',
            title: t('common.error', 'Error'),
            message: t('credit.overview.remaining_balance_blocked_banner',
               'You have an active balance of RM {{balance}}. New credit applications are only permitted once your remaining balance is exhausted.',
               { balance: remainingBalance.toFixed(2) }
            ),
         });
         return;
      }

      if (isStudent && !selectedSupervisor) {
         setSupervisorError(t('credit.overview.supervisor_required', 'Please search and select your supervisor from the UM directory.'));
         return;
      }

      const amount = parseFloat(requestedAmount);
      const maxLimit = parseFloat(String(userRule.max_credit_limit));

      if (isNaN(amount) || amount <= 0 || amount > maxLimit) {
         return; // Don't submit if validation fails
      }

      setApplyingCredit(true);
      try {
         await createCreditApplication({
            project_title: projectTitle,
            requested_amount: amount,
            justification,
            supervisor_name: selectedSupervisor?.full_name || supervisorName || undefined,
            supervisor_email: selectedSupervisor?.email || supervisorEmail || undefined,
         });

         await fetchApplications();

         handleCloseApplyPage();
         setStatusModal({
            open: true,
            type: 'success',
            title: t('credit.overview.application_submitted', 'Application Submitted'),
            message: t('credit.overview.credit_app_success', 'Your credit application submitted successfully for review!'),
         });
      } catch (err: any) {
         const errorMsg = getApiErrorMessage(t, err, 'credit.overview.credit_app_error');

         setStatusModal({
            open: true,
            type: 'error',
            title: getApiErrorTitle(t, err, t('common.error', 'Error')),
            message: errorMsg,
         });
      } finally {
         setApplyingCredit(false);
      }
   };

   // Calculate Last Updated from approved applications
   const latestUpdatedDate = applications.reduce<string | null>((latest, app) => {
      const dateVal = app.finalized_at || app.dateTime || app.submitted_at;
      if (!dateVal) return latest;
      if (!latest || new Date(dateVal) > new Date(latest)) {
         return dateVal;
      }
      return latest;
   }, null);

   // Donut geometry helper
   const percent = totalApproved > 0 && !isCreditPeriodExpired ? Math.round((remainingBalance / totalApproved) * 100) : 0;
   const center = 60;
   const viewBoxSize = 120;
   const radius = 50;
   const stroke = 10;
   const circumference = radius * 2 * Math.PI;

   const availableFrac = totalApproved > 0 ? Math.min(Math.max(availableCredit / totalApproved, 0), 1) : 0;
   const heldFrac = totalApproved > 0 ? Math.min(Math.max(pendingHold / totalApproved, 0), (remainingBalance / totalApproved) - availableFrac) : 0;
   const availableStrokeLength = availableFrac * circumference;
   const heldStrokeLength = heldFrac * circumference;

   // Translate validity cycle
   const getValidityLabel = (type: string) => {
      switch (String(type).toUpperCase()) {
         case 'SEMESTER':
            return t('credit.common.semester', 'Semester');
         case 'ACADEMIC_YEAR':
            return t('common.academic_year', 'Academic Year');
         case 'STUDY_PERIOD':
            return t('credit.common.study_period', 'Study Period');
         default:
            return type;
      }
   };

   const getRenewalPeriodLabel = (type: string) => {
      switch (String(type).toUpperCase()) {
         case 'SEMESTER':
            return t('credit.common.semester', 'Semester');
         case 'ACADEMIC_YEAR':
            return t('common.academic_year', 'Academic Year');
         case 'STUDY_PERIOD':
            return t('credit.common.study_period', 'Study Period');
         default:
            return type;
      }
   };

   const getApplicationsAllowedLabel = (rule: CreditRule) => {
      const limit = rule.max_application;
      switch (String(rule.validity_type).toUpperCase()) {
         case 'SEMESTER':
            return t('credit.overview.applications_per_semester', '{{limit}} per semester', { limit });
         case 'ACADEMIC_YEAR':
            return t('credit.overview.applications_per_academic_year', '{{limit}} per academic year', { limit });
         case 'STUDY_PERIOD':
            return t('credit.overview.applications_per_study_period', '{{limit}} per study period', { limit });
         default:
            return `${limit} per ${rule.validity_type}`;
      }
   };

   const hasActiveAppFilters = Boolean(
      appSearchQuery.trim() || eligibilityFilter !== 'ALL' || appStartDate || appEndDate
   );

   const resetAppFilters = () => {
      setAppSearchQuery('');
      setEligibilityFilter('ALL');
      setAppStartDate('');
      setAppEndDate('');
   };

   const filteredApplications = applications.filter((app) => {
      if (eligibilityFilter !== 'ALL' && app.status !== eligibilityFilter) {
         return false;
      }
      if (appStartDate || appEndDate) {
         const appDateStr = new Date(app.dateTime || app.submitted_at).toISOString().slice(0, 10);
         if (appStartDate && appDateStr < appStartDate) {
            return false;
         }
         if (appEndDate && appDateStr > appEndDate) {
            return false;
         }
      }
      if (appSearchQuery.trim()) {
         const q = appSearchQuery.toLowerCase().trim();
         const matchId = (app.id || '').toLowerCase().includes(q);
         const matchTitle = (app.projectTitle || '').toLowerCase().includes(q);
         const matchSupervisor = (app.supervisorName || app.supervisor || '').toLowerCase().includes(q);
         const matchJustification = (app.justification || '').toLowerCase().includes(q);
         if (!matchId && !matchTitle && !matchSupervisor && !matchJustification) {
            return false;
         }
      }
      return true;
   });

   interface ApprovalStep {
      order: number;
      approverName: string;
      status: 'APPROVED' | 'REJECTED' | 'PENDING' | 'WAITING' | 'SKIPPED';
      decidedAt?: string | null;
      remarks?: string | null;
   }

   const formatSubmittedDate = (dateStr?: string) => formatDate(dateStr);

   const formatDecisionDate = (dateStr?: string) => formatDatetime(dateStr);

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
            return t('credit.overview.not_assigned', 'Not assigned');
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
            return `${cleaned} (${t('credit.overview.head_of_department', 'Head of Department')})`;
         }

         if (isStaff) {
            return `${cleaned} (${t('credit.overview.head_of_department', 'Head of Department')})`;
         }

         return `${cleaned} (${t('common.supervisor', 'Supervisor')})`;
      }

      if (stageOrder === 2) {
         if (!rawName || rawName === 'Not assigned') {
            return t('credit.overview.not_assigned', 'Not assigned');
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
            return `${name} (${t('credit.overview.deputy_dean', 'Deputy Dean')})`;
         }
         if (lower.includes('executive director')) {
            return `${name} (${t('credit.overview.executive_director', 'Executive Director')})`;
         }
         if (lower.includes('director')) {
            return `${name} (${t('credit.overview.director', 'Director')})`;
         }
         if (lower.includes('dean')) {
            return `${name} (${t('credit.overview.dean', 'Dean')})`;
         }
         if (lower.includes('hod') || lower.includes('head of department')) {
            return `${name} (${t('credit.overview.head_of_department', 'Head of Department')})`;
         }
         return `${name} (${t('credit.overview.dean', 'Dean')})`;
      }

      return rawName || t('credit.overview.not_assigned', 'Not assigned');
   };

   const getAppStages = (app: any): ApprovalStep[] => {
      const reviews = app.stage_reviews || app.stageReviews;
      if (Array.isArray(reviews) && reviews.length > 0) {
         return [...reviews]
            .sort((a, b) => a.stage_order - b.stage_order)
            .map((r, idx) => {
               const order = r.stage_order || idx + 1;
               let approverName =
                  r.assigned_approver?.full_name ||
                  r.approver_name ||
                  r.approverUser?.full_name;



               const formattedApprover = formatApproverDisplay(order, approverName, app, r.status);
               return {
                  order,
                  approverName: formattedApprover,
                  status: String(r.status || 'WAITING').toUpperCase() as ApprovalStep['status'],
                  decidedAt: r.decided_at || r.decidedAt,
                  remarks: r.remarks,
               };
            });
      }

      const supervisor = app.supervisorName || app.supervisor || 'Not assigned';
      const appStatus = String(app.status || 'PENDING').toUpperCase();

      if (appStatus === 'APPROVED') {
         return [
            {
               order: 1,
               approverName: formatApproverDisplay(1, supervisor, app),
               status: 'APPROVED',
               decidedAt: app.dateTime || app.submitted_at,
            },
            {
               order: 2,
               approverName: formatApproverDisplay(2, 'Deputy Dean (Research)', app),
               status: 'APPROVED',
               decidedAt: app.dateTime || app.submitted_at,
            },
            {
               order: 3,
               approverName: 'Research Facility Centre (RFaC)',
               status: 'APPROVED',
               decidedAt: app.dateTime || app.submitted_at,
            },
         ];
      }

      if (appStatus === 'REJECTED') {
         return [
            {
               order: 1,
               approverName: formatApproverDisplay(1, supervisor, app),
               status: 'REJECTED',
               decidedAt: app.dateTime || app.submitted_at,
               remarks: app.remarks || app.rejectionRemark || app.rejectionReason || t('credit.overview.criteria_not_met', 'Application criteria not met.'),
            },
            {
               order: 2,
               approverName: formatApproverDisplay(2, 'Deputy Dean (Research)', app),
               status: 'SKIPPED',
            },
            {
               order: 3,
               approverName: 'Research Facility Centre (RFaC)',
               status: 'SKIPPED',
            },
         ];
      }

      return [
         {
            order: 1,
            approverName: formatApproverDisplay(1, supervisor, app),
            status: 'PENDING',
         },
         {
            order: 2,
            approverName: formatApproverDisplay(2, 'Deputy Dean (Research)', app),
            status: 'WAITING',
         },
         {
            order: 3,
            approverName: 'Research Facility Centre (RFaC)',
            status: 'WAITING',
         },
      ];
   };

   const renderStepStatus = (step: ApprovalStep) => {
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

   const allTransactions = transactions.length > 0
      ? transactions
      : [
         ...applications
            .filter((app) => app.status === 'APPROVED')
            .map((app) => {
               const appId = app.credit_application_id || app.id;
               const desc = t('credit.overview.approved_credit_app', 'Approved credit application');
               return {
                  transaction_id: appId,
                  id: appId,
                  applicationId: appId,
                  dateTime: app.finalized_at || app.dateTime,
                  description: desc,
                  details: desc,
                  type: 'TOP_UP' as const,
                  amount: Number(app.approvedAmount) || Number(app.requestedAmount),
                  balance: Number(app.approvedAmount) || Number(app.requestedAmount),
                  balance_before: 0,
                  balance_after: Number(app.approvedAmount) || Number(app.requestedAmount),
               };
            }),
      ];

   const hasActiveTxFilters = Boolean(txSearchQuery.trim() || historyFilter !== 'ALL' || startDate || endDate);

   const resetTxFilters = () => {
      setTxSearchQuery('');
      setHistoryFilter('ALL');
      setStartDate('');
      setEndDate('');
   };

   const filteredHistory = allTransactions.filter((tx) => {
      if (historyFilter !== 'ALL' && tx.type !== historyFilter) {
         return false;
      }
      if (startDate || endDate) {
         const txDateStr = new Date(tx.dateTime).toISOString().slice(0, 10);
         if (startDate && txDateStr < startDate) {
            return false;
         }
         if (endDate && txDateStr > endDate) {
            return false;
         }
      }
      if (txSearchQuery.trim()) {
         const q = txSearchQuery.toLowerCase().trim();
         const matchId = tx.id.toLowerCase().includes(q);
         const matchDesc = (tx.description || '').toLowerCase().includes(q);
         const matchDetails = (tx.details || '').toLowerCase().includes(q);
         const matchAppId = ((tx as any).applicationId || '').toLowerCase().includes(q);
         const matchBookingId = ((tx as any).bookingId || (tx as any).booking_id || '').toLowerCase().includes(q);
         const matchEquipment = ((tx as any).equipmentName || '').toLowerCase().includes(q);
         if (!matchId && !matchDesc && !matchDetails && !matchAppId && !matchBookingId && !matchEquipment) {
            return false;
         }
      }
      return true;
   });

   const roleNameKey = currentUser?.role ? `roles.${currentUser.role.toLowerCase()}` : '';
   const userCategoryLabel = roleNameKey && t(roleNameKey) !== roleNameKey
      ? t(roleNameKey)
      : (currentUser?.role
         ? currentUser.role.replace(/_/g, ' ').toLowerCase().split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
         : '-');

   // Full Page View: Apply for Credit (matching Customer Survey Form page layout)
   if (isApplyPage) {
      if (loadingRules) {
         return (
            <div className="flex h-64 items-center justify-center bg-white rounded-2xl border border-light-gray shadow-sm">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         );
      }

      if (rulesError) {
         return (
            <div className="space-y-6">
               <div className="flex items-center gap-3">
                  <button
                     type="button"
                     onClick={handleCloseApplyPage}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={t('credit.overview.back_to_credit_overview', 'Back to Credit Overview')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <h1 className="text-3xl font-bold text-primary">{t('credit.overview.credit_application_form', 'Credit Application Form')}</h1>
               </div>
               <LoadError message={rulesError} onRetry={fetchRules} />
            </div>
         );
      }

      if (!userRule) {
         return (
            <div className="space-y-6">
               <div className="flex items-center gap-3">
                  <button
                     type="button"
                     onClick={handleCloseApplyPage}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={t('credit.overview.back_to_credit_overview', 'Back to Credit Overview')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <h1 className="text-3xl font-bold text-primary">{t('credit.overview.credit_application_form', 'Credit Application Form')}</h1>
               </div>
               <div className="p-4 bg-light-red border border-red/10 rounded-2xl text-sm text-red font-semibold flex items-center gap-2">
                  <AlertCircle size={18} />
                  <span>{t('credit.overview.no_rules_configured', 'No credit rules configured for your category. Please contact administration.')}</span>
               </div>
            </div>
         );
      }

      if (remainingApps <= 0) {
         return (
            <div className="space-y-6 animate-in fade-in duration-200">
               <div className="flex items-center gap-3">
                  <button
                     type="button"
                     onClick={handleCloseApplyPage}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={t('credit.overview.back_to_credit_overview', 'Back to Credit Overview')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <h1 className="text-3xl font-bold text-primary">{t('credit.overview.credit_application_form', 'Credit Application Form')}</h1>
               </div>
               <div className="p-4 bg-light-red border border-red/10 rounded-2xl text-sm text-red font-semibold flex items-center gap-2">
                  <AlertCircle size={18} className="text-red shrink-0" />
                  <span>
                     {t('credit.overview.max_applications_reached', 'Application limit reached for the active period')}
                  </span>
               </div>
            </div>
         );
      }

      if (hasRemainingBalance) {
         return (
            <div className="space-y-6 animate-in fade-in duration-200">
               <div className="flex items-center gap-3">
                  <button
                     type="button"
                     onClick={handleCloseApplyPage}
                     className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                     title={t('credit.overview.back_to_credit_overview', 'Back to Credit Overview')}
                  >
                     <ChevronLeft size={20} />
                  </button>
                  <h1 className="text-3xl font-bold text-primary">{t('credit.overview.credit_application_form', 'Credit Application Form')}</h1>
               </div>
               <div className="p-4 bg-amber-50 border border-amber-200/60 rounded-2xl text-sm text-amber-800 font-semibold flex items-center gap-2">
                  <AlertCircle size={18} className="text-amber-600 shrink-0" />
                  <span>
                     {t('credit.overview.remaining_balance_blocked_banner',
                        'You have an active balance of RM {{balance}}. New credit applications are only permitted once your remaining balance is exhausted.',
                        { balance: remainingBalance.toFixed(2) }
                     )}
                  </span>
               </div>
            </div>
         );
      }

      return (
         <div className="space-y-6 animate-in fade-in duration-200">
            {/* Status Modal Notification */}
            {statusModal && (
               <StatusModal
                  open={statusModal.open}
                  type={statusModal.type}
                  title={statusModal.title}
                  message={statusModal.message}
                  onClose={() => setStatusModal(null)}
               />
            )}

            {/* Page Header */}
            <div className="flex items-center gap-3">
               <button
                  type="button"
                  onClick={handleCloseApplyPage}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-secondary hover:text-white active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
                  title={t('credit.overview.back_to_credit_overview', 'Back to Credit Overview')}
               >
                  <ChevronLeft size={20} />
               </button>
               <div>
                  <h1 className="text-3xl font-bold text-primary">
                     {t('credit.overview.credit_application_form', 'Credit Application Form')}
                  </h1>
               </div>
            </div>

            {/* Main Form Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-light-gray space-y-6">
               {/* Meta Details Summary Cards */}
               <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Card 1: User Category */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <UserCheck size={20} />
                     </div>
                     <div className="min-w-0">
                        <span className="text-xs font-semibold text-secondary block">{t('common.user_category', 'User Category')}</span>
                        <span className="text-sm font-bold text-primary truncate block">{userCategoryLabel}</span>
                     </div>
                  </div>

                  {/* Card 2: Max Credit / Application */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Coins size={20} />
                     </div>
                     <div className="min-w-0">
                        <span className="text-xs font-semibold text-secondary block">{t('credit.overview.max_credit_per_application', 'Max Credit / Application')}</span>
                        <span className="text-sm font-bold text-primary block">RM {parseFloat(String(userRule.max_credit_limit)).toFixed(2)}</span>
                     </div>
                  </div>

                  {/* Card 3: Renewal Period */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-light-gray flex items-center gap-3.5">
                     <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <CalendarClock size={20} />
                     </div>
                     <div className="min-w-0">
                        <span className="text-xs font-semibold text-secondary block">{t('credit.common.renewal_period', 'Renewal Period')}</span>
                        <span className="text-sm font-bold text-primary block">{getValidityLabel(userRule.validity_type)}</span>
                     </div>
                  </div>
               </div>

               {/* Form Content */}
               <form onSubmit={handleApplySubmit} className="space-y-6">
                  {/* Section A - Applicant Information */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_a_applicant_info', 'Section A - Applicant Information')}
                     </h4>
                     {profileError && (
                        <InlineError message={profileError} onRetry={() => setProfileReloadKey((k) => k + 1)} />
                     )}
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.full_name', 'Full Name')}</label>
                           <input
                              type="text"
                              disabled
                              value={profile?.full_name || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.faculty', 'Faculty')}</label>
                           <input
                              type="text"
                              disabled
                              value={profile?.faculty || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        {!isStudent && (
                           <div className="flex flex-col gap-2">
                              <label className="text-sm font-semibold text-secondary">{t('credit.common.position', 'Position')}</label>
                              <input
                                 type="text"
                                 disabled
                                 value={profile?.position || 'Staff'}
                                 className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                              />
                           </div>
                        )}
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">
                              {isStudent ? t('credit.common.matric_number', 'Matric Number') : t('credit.common.staff_id', 'Staff ID')}
                           </label>
                           <input
                              type="text"
                              disabled
                              value={profile?.matric_or_staff_id || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('common.contact_number', 'Contact Number')}</label>
                           <input
                              type="text"
                              disabled
                              value={profile?.contact_number || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary">{t('credit.common.official_email', 'Official UM Email')}</label>
                           <input
                              type="text"
                              disabled
                              value={profile?.email || '-'}
                              className="w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm focus:outline-none font-medium cursor-not-allowed"
                           />
                        </div>
                     </div>
                  </div>

                  {/* Section B - Research Information */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_b_research_info', 'Section B - Research Information')}
                     </h4>
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2 sm:col-span-2">
                           <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                              <span>{t('common.research_project_title', 'Research / Project Title')}</span>
                              <span className="text-red">*</span>
                           </label>
                           <input
                              type="text"
                              required
                              value={projectTitle}
                              onChange={(e) => setProjectTitle(e.target.value)}
                              placeholder={t('credit.overview.research_title_placeholder', 'e.g. Synthesis of Nanomaterials for Energy Storage')}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium"
                           />
                        </div>
                        {/* Supervisor Search / Selection */}
                        <div className="flex flex-col gap-2 sm:col-span-2">
                           <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                              <span>{t('credit.overview.supervisor_selection_label', 'Academic Supervisor / Principal Investigator (PI)')}</span>
                              {isStudent && <span className="text-red">*</span>}
                           </label>

                           {selectedSupervisor ? (
                              /* Confirmed Supervisor Card */
                              <div className="p-4 rounded-xl border border-light-green bg-light-green/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-150">
                                 <div className="flex items-center gap-3 min-w-0">
                                    <div className="h-10 w-10 rounded-full bg-light-green text-green flex items-center justify-center shrink-0 border border-green/20">
                                       <CheckCircle2 size={20} className="text-green" />
                                    </div>
                                    <div className="min-w-0">
                                       <div className="text-sm font-bold text-primary truncate">
                                          {selectedSupervisor.full_name}
                                       </div>
                                       <div className="text-xs text-secondary truncate mt-0.5 font-medium">
                                          {selectedSupervisor.faculty_name}
                                          {selectedSupervisor.department_name ? ` (${selectedSupervisor.department_name})` : ''}
                                       </div>
                                       <div className="text-xs font-mono text-primary/80 mt-0.5">
                                          {selectedSupervisor.email}
                                       </div>
                                    </div>
                                 </div>
                                 <button
                                    type="button"
                                    onClick={handleClearSupervisor}
                                    className="text-xs font-bold text-secondary hover:text-red hover:bg-light-red/30 px-3 py-1.5 rounded-lg border border-light-gray transition cursor-pointer shrink-0"
                                 >
                                    {t('common.change', 'Change')}
                                 </button>
                              </div>
                           ) : (
                              /* Search Input & Dropdown */
                              <div ref={supervisorDropdownRef} className="relative">
                                 <div className="relative">
                                    <Search
                                       size={18}
                                       className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                                    />
                                    <input
                                       type="text"
                                       value={supervisorSearchQuery}
                                       onChange={(e) => {
                                          setSupervisorSearchQuery(e.target.value);
                                          if (supervisorError) setSupervisorError('');
                                       }}
                                       onFocus={() => {
                                          if (supervisorSearchResults.length === 0 && allStaffList.length > 0) {
                                             setSupervisorSearchResults(allStaffList);
                                          }
                                          setIsSupervisorDropdownOpen(true);
                                       }}
                                       placeholder={t(
                                          'common.search_supervisor_placeholder',
                                          'Search supervisor by name or email (e.g. Ahmad or ahmad@um.edu.my)...'
                                       )}
                                       className={`w-full rounded-xl border bg-white pl-10 pr-10 py-3 text-primary text-sm focus:outline-none transition font-medium ${supervisorError
                                          ? 'border-red focus:border-red'
                                          : 'border-light-gray focus:border-primary'
                                          }`}
                                    />
                                    {isSearchingSupervisor && (
                                       <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                                          <div className="h-4 w-4 animate-spin rounded-full border-2 border-light-gray border-t-primary" />
                                       </div>
                                    )}
                                 </div>

                                 {/* Filter to own faculty toggle checkbox */}
                                 <div className="flex items-center justify-between text-xs mt-1.5 px-0.5">
                                    <label className="flex items-center gap-2 cursor-pointer select-none text-secondary hover:text-primary transition-colors">
                                       <input
                                          type="checkbox"
                                          checked={filterOwnFacultyOnly}
                                          onChange={(e) => setFilterOwnFacultyOnly(e.target.checked)}
                                          className="h-3.5 w-3.5 rounded border-light-gray text-primary focus:ring-primary cursor-pointer"
                                       />
                                       <span className="font-medium">
                                          {t('credit.overview.filter_my_faculty', 'Filter to my faculty only')}
                                          {profile?.faculty ? ` (${profile.faculty})` : ''}
                                       </span>
                                    </label>
                                 </div>

                                 {supervisorError && (
                                    <span className="text-xs text-red font-semibold flex items-center gap-1 mt-1.5">
                                       <AlertCircle size={14} />
                                       {supervisorError}
                                    </span>
                                 )}

                                 {staffError && (
                                    <InlineError
                                       message={staffError}
                                       onRetry={() => {
                                          setStaffError(null);
                                          setStaffReloadKey((k) => k + 1);
                                       }}
                                       className="mt-2"
                                    />
                                 )}

                                 {/* Dropdown Results */}
                                 {isSupervisorDropdownOpen && !staffError && (
                                    <div className="absolute z-20 mt-1.5 w-full bg-white rounded-xl border border-light-gray shadow-xl max-h-64 overflow-y-auto divide-y divide-light-gray">
                                       {supervisorSearchResults.length > 0 ? (
                                          supervisorSearchResults.map((staff, idx) => (
                                             <button
                                                key={`${staff.email}-${idx}`}
                                                type="button"
                                                onClick={() => handleSelectSupervisor(staff)}
                                                className="w-full text-left p-3 hover:bg-slate-50 transition flex items-center justify-between gap-3 group cursor-pointer"
                                             >
                                                <div className="min-w-0 flex-1">
                                                   <div className="text-sm font-bold text-primary group-hover:text-selected transition-colors">
                                                      {staff.full_name}
                                                   </div>
                                                   <div className="text-xs text-secondary mt-0.5">
                                                      {staff.faculty_name}
                                                      {staff.department_name ? ` • ${staff.department_name}` : ''}
                                                   </div>
                                                   <div className="text-xs font-mono text-primary/70 mt-0.5">
                                                      {staff.email}
                                                   </div>
                                                </div>
                                                <span className="text-xs font-semibold text-primary group-hover:text-selected opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                   {t('common.select', 'Select')} &rarr;
                                                </span>
                                             </button>
                                          ))
                                       ) : !isSearchingSupervisor ? (
                                          <div className="p-4 text-center text-xs text-secondary font-medium">
                                             {t('common.no_matching_people_found', 'No matching people found')}
                                          </div>
                                       ) : null}
                                    </div>
                                 )}
                              </div>
                           )}
                        </div>
                     </div>
                  </div>

                  {/* Section C - Credit Request Information */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_c_credit_info', 'Section C - Credit Request Information')}
                     </h4>
                     <div className="space-y-4">
                        <div className="flex flex-col gap-2">
                           <div className="flex justify-between items-center">
                              <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                                 <span>{t('credit.common.requested_amount_rm', 'Requested Amount (RM)')}</span>
                                 <span className="text-red">*</span>
                              </label>
                              <span className="text-xs text-secondary font-medium">
                                 {t('credit.overview.max_limit', 'Max Limit')}: RM {parseFloat(String(userRule.max_credit_limit)).toFixed(2)}
                              </span>
                           </div>
                           <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              value={requestedAmount}
                              onChange={(e) => setRequestedAmount(e.target.value)}
                              placeholder={t('credit.overview.amount_placeholder', 'e.g. 500.00')}
                              className={`w-full rounded-xl border bg-white px-4 py-3 text-primary text-sm focus:outline-none transition font-medium ${amountError ? 'border-red focus:border-red' : 'border-light-gray focus:border-primary'
                                 }`}
                           />
                           {amountError && (
                              <span className="text-xs text-red font-semibold flex items-center gap-1.5 mt-0.5">
                                 <AlertCircle size={14} className="shrink-0" />
                                 <span>{amountError}</span>
                              </span>
                           )}
                        </div>
                        <div className="flex flex-col gap-2">
                           <label className="text-sm font-semibold text-secondary flex items-center gap-1">
                              <span>{t('credit.common.justification', 'Justification of Application')}</span>
                              <span className="text-red">*</span>
                           </label>
                           <textarea
                              required
                              rows={4}
                              value={justification}
                              onChange={(e) => setJustification(e.target.value)}
                              placeholder={t('credit.overview.justification_placeholder', 'Please provide the details and purpose of this credit application...')}
                              className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary text-sm focus:border-primary focus:outline-none transition font-medium resize-none"
                           />
                        </div>
                     </div>
                  </div>

                  {/* Section D - Declaration */}
                  <div className="p-5 sm:p-6 bg-slate-50 border border-light-gray rounded-2xl space-y-4">
                     <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2.5">
                        {t('credit.overview.section_d_declaration', 'Section D - Declaration')}
                     </h4>
                     <label className="flex items-start gap-3 cursor-pointer select-none">
                        <input
                           type="checkbox"
                           required
                           checked={declarationConfirmed}
                           onChange={(e) => setDeclarationConfirmed(e.target.checked)}
                           className="mt-0.5 h-4 w-4 rounded border-light-gray text-primary focus:ring-primary cursor-pointer"
                        />
                        <span className="text-xs text-secondary font-medium leading-relaxed">
                           {t('common.declaration_confirm_text', 'I hereby confirm that all information provided is true and correct.')} <span className="text-red font-bold">*</span>
                        </span>
                     </label>
                  </div>

                  {/* Footer Buttons */}
                  <div className="border-t border-light-gray pt-6 flex gap-3">
                     <button
                        type="button"
                        onClick={handleCloseApplyPage}
                        disabled={applyingCredit}
                        className="flex-1 py-2.5 border border-light-gray text-secondary hover:text-primary hover:bg-slate-50 font-bold rounded-xl text-sm transition cursor-pointer"
                     >
                        {t('common.cancel', 'Cancel')}
                     </button>
                     <button
                        type="submit"
                        disabled={applyingCredit}
                        className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition cursor-pointer text-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
                     >
                        {applyingCredit ? (
                           <>
                              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                              <span>{t('common.submitting', 'Submitting...')}</span>
                           </>
                        ) : (
                           t('credit.overview.submit_application', 'Submit Application')
                        )}
                     </button>
                  </div>
               </form>
            </div>
         </div>
      );
   }

   // server down or offline: one message for the page, however the page was reached,
   // instead of one per section (a section still shows its own error for other failures)
   const pageError = [applicationsError, creditError, transactionsError, rulesError].find(isServerUnavailable);
   if (pageError) {
      return (
         <div className="space-y-4">
            <div className="shrink-0">
               <h1 className="text-3xl font-bold text-primary">{t('nav.credit_overview', 'Credit Overview')}</h1>
            </div>
            <LoadError
               message={pageError}
               onRetry={() => {
                  void fetchApplications();
                  void fetchRules();
               }}
            />
         </div>
      );
   }

   return (
      <div className="space-y-4 flex flex-col h-auto min-h-full lg:h-full lg:min-h-0 lg:overflow-hidden">
         {/* Status Modal Notification */}
         {statusModal && (
            <StatusModal
               open={statusModal.open}
               type={statusModal.type}
               title={statusModal.title}
               message={statusModal.message}
               onClose={() => setStatusModal(null)}
            />
         )}

         {/* Page Header */}
         <div className="shrink-0">
            <h1 className="text-3xl font-bold text-primary">{t('nav.credit_overview', 'Credit Overview')}</h1>
         </div>

         {/* the balance figures in the widget below could not be loaded
             (a failed applications list shows its own error in the table) */}
         {creditError && <InlineError message={creditError} onRetry={fetchApplications} className="shrink-0" />}

         {/* Dashboard Top Widget */}
         <div className="rounded-2xl bg-primary p-2.5 md:px-10 text-white shadow-lg border border-primary/20 w-full flex flex-col sm:flex-row items-center gap-4 sm:gap-8 md:gap-12 shrink-0">
            {/* SVG Donut Chart */}
            <div className="flex items-center justify-center shrink-0">
               <div className="relative flex items-center justify-center h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32">
                  <svg
                     viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
                     className="w-full h-full rotate-[-90deg] overflow-visible"
                  >
                     <circle
                        stroke="#002244"
                        fill="transparent"
                        strokeWidth={stroke}
                        r={radius}
                        cx={center}
                        cy={center}
                     />
                     {/* Segment 1: Available Credit (Green) */}
                     {availableStrokeLength > 0 && (
                        <circle
                           stroke="#2e7d32"
                           fill="transparent"
                           strokeWidth={stroke}
                           strokeDasharray={`${availableStrokeLength} ${circumference}`}
                           strokeDashoffset={0}
                           strokeLinecap={heldStrokeLength > 0 ? "butt" : "round"}
                           r={radius}
                           cx={center}
                           cy={center}
                        />
                     )}
                     {/* Segment 2: Held in Pending Bookings (Amber) */}
                     {heldStrokeLength > 0 && (
                        <circle
                           stroke="#f59e0b"
                           fill="transparent"
                           strokeWidth={stroke}
                           strokeDasharray={`${heldStrokeLength} ${circumference}`}
                           strokeDashoffset={-availableStrokeLength}
                           strokeLinecap="round"
                           r={radius}
                           cx={center}
                           cy={center}
                        />
                     )}
                  </svg>
                  <span className="absolute text-xl sm:text-2xl font-black text-yellow">
                     {percent}%
                  </span>
               </div>
            </div>

            {/* Balances details */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4 flex-1 w-full border-t sm:border-t-0 sm:border-l border-white/20 sm:border-yellow pt-3.5 sm:pt-0 sm:px-6 md:px-8 divide-x divide-white/20 sm:divide-yellow">
               {/* Available Credit */}
               <div className="flex flex-col gap-0.5 sm:gap-1 items-center justify-center text-center px-1">
                  <span className="text-xs sm:text-sm font-semibold text-slate-300 truncate w-full">
                     {t('credit.common.available_credit', 'Available Credit')}
                  </span>
                  <span className="text-sm sm:text-xl md:text-3xl font-bold text-yellow">
                     RM {availableCredit.toFixed(2)}
                  </span>
                  <span className="text-[10px] sm:text-xs text-slate-400 leading-tight">
                     {isCreditPeriodExpired ? (
                        <span>
                           {t('credit.common.amount_expired', 'RM {{amount}} expired', { amount: displayExpiredAmount.toFixed(2) })}
                        </span>
                     ) : pendingHold > 0 ? (
                        t('credit.common.amount_on_hold', 'RM {{amount}} on hold', { amount: pendingHold.toFixed(2) })
                     ) : (
                        t('credit.overview.percent_remaining_of_total', '{{percent}}% remaining of RM {{total}}', {
                           percent,
                           total: totalApproved.toFixed(2),
                        })
                     )}
                  </span>
               </div>

               {/* Total Approved */}
               <div className="flex flex-col gap-0.5 sm:gap-1 items-center justify-center text-center px-1">
                  <span className="text-xs sm:text-sm font-semibold text-slate-300 truncate w-full">
                     {t('credit.overview.total_approved', 'Total Approved')}
                  </span>
                  <span className="text-sm sm:text-xl md:text-3xl font-bold text-light-green">
                     RM {totalApproved.toFixed(2)}
                  </span>
                  <span className="text-[10px] sm:text-xs text-slate-400 leading-tight flex items-center justify-center gap-1 flex-wrap">
                     <span>{t('booking.common.expired_at', 'Expired At')}: {latestExpiryDate ? formatDate(latestExpiryDate) : '-'}</span>
                     {isCreditPeriodExpired && latestExpiryDate && (
                        <span className="text-red font-bold">({t('common.status_expired', 'Expired')})</span>
                     )}
                  </span>
               </div>

               {/* Total Used */}
               <div className="flex flex-col gap-0.5 sm:gap-1 items-center justify-center text-center px-1">
                  <span className="text-xs sm:text-sm font-semibold text-slate-300 truncate w-full">
                     {t('credit.overview.total_used', 'Total Used')}
                  </span>
                  <span className="text-sm sm:text-xl md:text-3xl font-bold text-red-400">
                     RM {displayTotalUsed.toFixed(2)}
                  </span>
                  <span className="text-[10px] sm:text-xs text-slate-400 leading-tight">
                     {t('credit.overview.last_updated', 'Last Updated')}: {latestUpdatedDate ? formatDate(latestUpdatedDate) : '-'}
                  </span>
               </div>
            </div>
         </div>

         {/* Two-Column Layout */}
         <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:flex-1 lg:min-h-0 items-stretch">
            {/* Left Column: Tables & Filters */}
            <div className="lg:col-span-2 space-y-4 flex flex-col lg:flex-1 lg:min-h-0">
               {/* Navigation Tabs Bar */}
               <div className="flex items-center justify-between gap-3 border-b border-light-gray pb-1 flex-wrap sm:flex-nowrap shrink-0">
                  <div className="flex items-center gap-2 overflow-x-auto min-w-0">
                     {/* Tab 1: Credit Applications */}
                     <button
                        type="button"
                        onClick={() => setActiveTab('eligibility')}
                        className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'eligibility'
                           ? 'border-primary text-primary bg-white shadow-2xs'
                           : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                           }`}
                     >
                        <ClipboardList size={15} className={activeTab === 'eligibility' ? 'text-primary' : 'text-secondary'} />
                        <span>{t('credit.common.credit_applications', 'Credit Applications')}</span>
                     </button>

                     {/* Tab 2: Credit Transactions */}
                     <button
                        type="button"
                        onClick={() => setActiveTab('history')}
                        className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition cursor-pointer whitespace-nowrap ${activeTab === 'history'
                           ? 'border-primary text-primary bg-white shadow-2xs'
                           : 'border-transparent text-secondary hover:text-primary hover:bg-slate-50'
                           }`}
                     >
                        <ArrowLeftRight size={15} className={activeTab === 'history' ? 'text-primary' : 'text-secondary'} />
                        <span>{t('credit.overview.credit_transactions', 'Credit Transactions')}</span>
                     </button>
                  </div>
               </div>

               {/* Tab 1 Content: Credit Applications */}
               {activeTab === 'eligibility' && (
                  <div className="space-y-4 animate-in fade-in duration-200 flex-1 flex flex-col min-h-0">
                     {/* Filter Bar */}
                     <div className="bg-white p-4 rounded-2xl border border-light-gray shadow-xs flex flex-wrap items-center gap-3 shrink-0">
                        {/* Search Input */}
                        <div className="relative flex-1 min-w-[240px]">
                           <input
                              type="text"
                              value={appSearchQuery}
                              onChange={(e) => setAppSearchQuery(e.target.value)}
                              placeholder={t('credit.common.search_applications_placeholder',
                                 'Search by application ID, title, supervisor...'
                              )}
                              className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                           />
                           <Search
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                           />
                        </div>

                        {/* Status Dropdown Filter */}
                        <div className="relative shrink-0">
                           <select
                              value={eligibilityFilter}
                              onChange={(e) => setEligibilityFilter(e.target.value as EligibilityFilter)}
                              aria-label={t('common.filter_by_status', 'Filter by status')}
                              className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                           >
                              <option value="ALL">{t('common.all_statuses', 'All Statuses')}</option>
                              <option value="PENDING">{t('common.status_pending', 'Pending')}</option>
                              <option value="APPROVED">{t('common.status_approved', 'Approved')}</option>
                              <option value="REJECTED">{t('common.status_rejected', 'Rejected')}</option>
                           </select>
                           <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                              <ChevronDown size={14} />
                           </span>
                        </div>

                        {/* Date Range Filter */}
                        <div className="flex items-center justify-center gap-2 rounded-xl border border-light-gray bg-white px-3 py-2 text-xs text-secondary shadow-2xs font-semibold shrink-0">
                           <input
                              type="date"
                              value={appStartDate}
                              onChange={(e) => setAppStartDate(e.target.value)}
                              className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                           />
                           <span className="text-secondary font-bold">-</span>
                           <input
                              type="date"
                              value={appEndDate}
                              onChange={(e) => setAppEndDate(e.target.value)}
                              className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                           />
                           {(appStartDate || appEndDate) && (
                              <button
                                 type="button"
                                 onClick={() => {
                                    setAppStartDate('');
                                    setAppEndDate('');
                                 }}
                                 className="ml-1 font-bold text-red hover:text-red-max cursor-pointer text-xs shrink-0"
                              >
                                 {t('common.clear', 'Clear')}
                              </button>
                           )}
                        </div>

                        {/* Reset Filters Button */}
                        {hasActiveAppFilters && (
                           <button
                              type="button"
                              onClick={resetAppFilters}
                              className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition cursor-pointer shrink-0 active:scale-95"
                              title={t('common.reset_all_filters', 'Reset all filters')}
                           >
                              <span>{t('common.reset', 'Reset')}</span>
                           </button>
                        )}
                     </div>

                     {/* Applications Table Card */}
                     <div className="rounded-2xl bg-white border border-light-gray shadow-sm overflow-hidden flex flex-col lg:flex-1 lg:min-h-0">
                        {applicationsError ? (
                           <LoadError message={applicationsError} onRetry={fetchApplications} bare />
                        ) : filteredApplications.length > 0 ? (
                           <div className="overflow-x-auto lg:overflow-y-auto lg:flex-1 lg:min-h-0">
                              <table className="w-full text-left border-collapse">
                                 <thead className="bg-field sticky top-0 z-10 shadow-2xs">
                                    <tr className="border-b border-light-gray text-xs font-extrabold text-secondary">
                                       <th className="px-6 py-3.5">{t('credit.common.credit_application_id', 'Credit Application ID')}</th>
                                       <th className="px-6 py-3.5">{t('credit.common.submitted_date', 'Submitted Date')}</th>
                                       <th className="px-6 py-3.5 whitespace-nowrap">{t('credit.common.requested_amount_rm', 'Requested Amount (RM)')}</th>
                                       <th className="px-6 py-3.5 whitespace-nowrap">{t('credit.common.approved_amount_rm', 'Approved Amount (RM)')}</th>
                                       <th className="px-6 py-3.5 text-center">{t('common.status', 'Status')}</th>
                                       <th className="px-6 py-3.5 text-right w-12"></th>
                                    </tr>
                                 </thead>
                                 <tbody className="divide-y divide-light-gray bg-white text-xs">
                                    {filteredApplications.map((app) => {
                                       const isExpanded = expandedAppId === app.id;
                                       const stages = getAppStages(app);

                                       return (
                                          <Fragment key={app.id}>
                                             {/* Main Row */}
                                             <tr
                                                onClick={() => setExpandedAppId(isExpanded ? null : app.id)}
                                                className={`cursor-pointer transition-colors group border-b border-light-gray ${isExpanded ? 'bg-slate-50/70' : 'hover:bg-slate-50/50'
                                                   }`}
                                             >
                                                {/* Credit Application ID (MyBookings style) */}
                                                <td className={`px-6 py-4 font-mono whitespace-nowrap border-b border-light-gray ${isExpanded ? 'shadow-[inset_4px_0_0_0_#003366]' : ''
                                                   }`}>
                                                   <span
                                                      className="text-primary border-b border-dashed border-primary/40 group-hover:border-indigo group-hover:text-indigo transition-all duration-150 font-semibold cursor-pointer pb-0.5"
                                                      title={app.id}
                                                   >
                                                      {app.id && app.id.length > 8 ? `${app.id.slice(0, 8)}...` : app.id}
                                                   </span>
                                                </td>

                                                {/* Submitted Date */}
                                                <td className="px-6 py-4 text-primary font-semibold border-b border-light-gray">
                                                   {formatSubmittedDate(app.dateTime || app.submitted_at)}
                                                </td>

                                                {/* Requested Amount */}
                                                <td className="px-6 py-4 text-primary font-bold border-b border-light-gray whitespace-nowrap">
                                                   RM {Number(app.requestedAmount ?? 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>

                                                {/* Approved Amount */}
                                                <td className="px-6 py-4 border-b border-light-gray whitespace-nowrap">
                                                   {app.status === 'APPROVED' && app.approvedAmount !== undefined && app.approvedAmount !== null ? (
                                                      <span className="font-bold text-green">
                                                         RM {Number(app.approvedAmount).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                      </span>
                                                   ) : (
                                                      <span className="text-secondary/60 font-medium">—</span>
                                                   )}
                                                </td>

                                                {/* Status Badge */}
                                                <td className="px-6 py-4 text-center border-b border-light-gray">
                                                   {renderAppStatusBadge(app.status)}
                                                </td>

                                                {/* Action Toggle */}
                                                <td className="px-6 py-4 text-right border-b border-light-gray">
                                                   <div className="flex items-center justify-end">
                                                      {isExpanded ? (
                                                         <Minimize2
                                                            size={16}
                                                            className="text-primary transition-transform duration-200 group-hover:scale-110"
                                                         />
                                                      ) : (
                                                         <Maximize2
                                                            size={16}
                                                            className="text-secondary transition-transform duration-200 group-hover:text-primary group-hover:scale-110"
                                                         />
                                                      )}
                                                   </div>
                                                </td>
                                             </tr>

                                             {/* Expanded Details Row */}
                                             {isExpanded && (
                                                <tr className="bg-white">
                                                   <td colSpan={6} className="px-6 p-3 bg-white border-t border-light-gray/40 shadow-[inset_4px_0_0_0_#003366]">
                                                      <div className="space-y-2">
                                                         {/* Justification, Research Title & Supervisor */}
                                                         <div className="space-y-1.5">
                                                            <div className="text-xs leading-relaxed">
                                                               <span className="font-bold text-primary mr-1.5">{t('credit.common.justification', 'Justification')}:</span>
                                                               <span className="text-secondary font-medium whitespace-pre-wrap">{app.justification || '—'}</span>
                                                            </div>

                                                            <div className="text-xs leading-relaxed">
                                                               <span className="font-bold text-primary mr-1.5">{t('common.research_project_title', 'Research / Project Title')}:</span>
                                                               <span className="text-secondary font-medium">{app.projectTitle || '—'}</span>
                                                            </div>

                                                            <div className="text-xs leading-relaxed">
                                                               <span className="font-bold text-primary mr-1.5">{t('common.supervisor_pi', 'Supervisor / Principal Investigator (PI)')}:</span>
                                                               <span className="text-secondary font-medium">
                                                                  {(app.supervisorName || app.supervisor) ? (
                                                                     <>
                                                                        {app.supervisorName || app.supervisor}
                                                                        {app.supervisorEmail && <span className="font-normal ml-1">({app.supervisorEmail})</span>}
                                                                     </>
                                                                  ) : (
                                                                     '—'
                                                                  )}
                                                               </span>
                                                            </div>

                                                         </div>

                                                         {/* Approval Stages Timeline */}
                                                         <div className="pt-3 border-t border-light-gray/50">
                                                            <div className="text-xs font-bold text-primary mb-3.5">
                                                               {t('credit.overview.approval_stages', 'Approval Stages')}
                                                            </div>

                                                            <div className="space-y-0 pl-1">
                                                               {stages.map((stage, idx) => {
                                                                  const isLast = idx === stages.length - 1;
                                                                  const statusConfig = renderStepStatus(stage);

                                                                  return (
                                                                     <div key={stage.order} className="relative flex items-start gap-3.5 pb-5 last:pb-1">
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
                                                                              <span className="text-xs font-bold text-primary">
                                                                                 {t('credit.overview.stage_num', 'Stage {{num}}', { num: stage.order })}
                                                                              </span>
                                                                              <span className="text-secondary/70 font-medium select-none">•</span>
                                                                              <span className={statusConfig.badgeClass}>
                                                                                 {statusConfig.label}
                                                                              </span>
                                                                              {stage.decidedAt && (stage.status === 'APPROVED' || stage.status === 'REJECTED') && (
                                                                                 <>
                                                                                    <span className="text-secondary/70 font-medium select-none">•</span>
                                                                                    <span className="text-[11px] font-medium text-slate-400">
                                                                                       {formatDecisionDate(stage.decidedAt)}
                                                                                    </span>
                                                                                 </>
                                                                              )}
                                                                           </div>

                                                                           <div className="text-xs text-secondary mt-1">
                                                                              <span className="font-normal">{t('credit.common.approver', 'Approver')}: </span>
                                                                              <span className="font-semibold text-primary">{stage.approverName || t('credit.overview.not_assigned', 'Not assigned')}</span>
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
                                                      </div>
                                                   </td>
                                                </tr>
                                             )}
                                          </Fragment>
                                       );
                                    })}
                                 </tbody>
                              </table>
                           </div>
                        ) : (
                           <div className="flex-1 flex flex-col items-center justify-center text-secondary p-8 text-center min-h-0">
                              <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                              <p className="text-lg font-bold text-secondary">
                                 {hasActiveAppFilters
                                    ? t('credit.common.no_applications_match_filter', 'No credit applications match the filter criteria.')
                                    : t('credit.overview.no_credit_applications', 'No credit applications found.')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1">
                                 {hasActiveAppFilters
                                    ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                                    : undefined}
                              </p>
                           </div>
                        )}
                     </div>
                  </div>
               )}

               {/* Tab 2 Content: Credit Transactions */}
               {activeTab === 'history' && (
                  <div className="space-y-4 animate-in fade-in duration-200 flex-1 flex flex-col min-h-0">
                     {/* Filter Bar */}
                     <div className="bg-white p-4 rounded-2xl border border-light-gray shadow-xs flex flex-wrap items-center gap-3 shrink-0">
                        {/* Search Input */}
                        <div className="relative flex-1 min-w-[240px]">
                           <input
                              type="text"
                              value={txSearchQuery}
                              onChange={(e) => setTxSearchQuery(e.target.value)}
                              placeholder={t('credit.overview.search_transactions_placeholder',
                                 'Search by description...'
                              )}
                              className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                           />
                           <Search
                              size={16}
                              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                           />
                        </div>

                        {/* Type Dropdown Filter */}
                        <div className="relative shrink-0">
                           <select
                              value={historyFilter}
                              onChange={(e) => setHistoryFilter(e.target.value as HistoryFilter)}
                              aria-label={t('credit.overview.filter_by_type', 'Filter by type')}
                              className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold rounded-xl border border-light-gray bg-white text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer"
                           >
                              <option value="ALL">{t('credit.overview.all_types', 'All Types')}</option>
                              <option value="TOP_UP">{t('credit.overview.top_up', 'Top Up')}</option>
                              <option value="DEDUCTION">{t('credit.overview.deduction', 'Deduction')}</option>
                              <option value="EXPIRED">{t('common.status_expired', 'Expired')}</option>
                           </select>
                           <span className="absolute inset-y-0 right-2.5 flex items-center text-secondary pointer-events-none">
                              <ChevronDown size={14} />
                           </span>
                        </div>

                        {/* Date Range Filter */}
                        <div className="flex items-center justify-center gap-2 rounded-xl border border-light-gray bg-white px-3 py-2 text-xs text-secondary shadow-2xs font-semibold shrink-0">
                           <input
                              type="date"
                              value={startDate}
                              onChange={(e) => setStartDate(e.target.value)}
                              className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                           />
                           <span className="text-secondary font-bold">-</span>
                           <input
                              type="date"
                              value={endDate}
                              onChange={(e) => setEndDate(e.target.value)}
                              className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                           />
                           {(startDate || endDate) && (
                              <button
                                 type="button"
                                 onClick={() => {
                                    setStartDate('');
                                    setEndDate('');
                                 }}
                                 className="ml-1 font-bold text-red hover:text-red-max cursor-pointer text-xs shrink-0"
                              >
                                 {t('common.clear', 'Clear')}
                              </button>
                           )}
                        </div>

                        {/* Reset Filters Button */}
                        {hasActiveTxFilters && (
                           <button
                              type="button"
                              onClick={resetTxFilters}
                              className="bg-primary text-white hover:bg-selected px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition cursor-pointer shrink-0 active:scale-95"
                              title={t('common.reset_all_filters', 'Reset all filters')}
                           >
                              <span>{t('common.reset', 'Reset')}</span>
                           </button>
                        )}
                     </div>

                     {/* Table Content Container */}
                     <div className="rounded-2xl bg-white shadow-sm border border-light-gray overflow-hidden flex flex-col lg:flex-1 lg:min-h-0">
                        {transactionsError ? (
                           <LoadError message={transactionsError} onRetry={fetchApplications} bare />
                        ) : filteredHistory.length > 0 ? (
                           <div className="overflow-x-auto lg:overflow-y-auto lg:flex-1 lg:min-h-0">
                              <table className="w-full text-left border-collapse">
                                 <thead className="bg-field sticky top-0 z-10 shadow-2xs">
                                    <tr className="border-b border-light-gray text-xs font-extrabold text-secondary">
                                       <th className="px-6 py-3.5 whitespace-nowrap w-48">{t('credit.overview.transaction_date_time', 'Transaction Date & Time')}</th>
                                       <th className="px-6 py-3.5 whitespace-nowrap w-28">{t('credit.overview.type', 'Type')}</th>
                                       <th className="px-6 py-3.5">{t('common.description', 'Description')}</th>
                                       <th className="px-6 py-3.5 whitespace-nowrap w-36">{t('credit.overview.amount', 'Amount')}</th>
                                       <th className="px-6 py-3.5 whitespace-nowrap w-36">{t('credit.overview.balance', 'Balance')}</th>
                                    </tr>
                                 </thead>
                                 <tbody className="divide-y divide-light-gray bg-white text-xs">
                                    {filteredHistory.map((tx) => (
                                       <tr key={tx.id} className="hover:bg-slate-50/50 transition border-b border-light-gray">
                                          <td className="px-6 py-4 border-b border-light-gray whitespace-nowrap">
                                             <div className="font-semibold text-primary">{formatDate(tx.dateTime)}</div>
                                             <div className="text-xs text-secondary mt-0.5">
                                                {formatTime(tx.dateTime)}
                                             </div>
                                          </td>

                                          {/* Type */}
                                          <td className="px-6 py-4 border-b border-light-gray whitespace-nowrap">
                                             <span
                                                className={`px-2.5 py-1 rounded-md text-xs font-bold inline-block whitespace-nowrap ${tx.type === 'TOP_UP'
                                                   ? 'bg-light-green text-green'
                                                   : tx.type === 'EXPIRED'
                                                      ? 'bg-light-red/80 text-red border border-red/20'
                                                      : 'bg-light-red text-red'
                                                   }`}
                                             >
                                                {tx.type === 'TOP_UP' ? t('credit.overview.top_up', 'Top Up') : tx.type === 'EXPIRED' ? t('common.status_expired', 'Expired') : tx.type === 'DEDUCTION' ? t('credit.overview.deduction', 'Deduction') : tx.type}
                                             </span>
                                          </td>

                                          {/* Description */}
                                          <td className="px-6 py-4 border-b border-light-gray">
                                             <div className="font-semibold text-primary">
                                                {tx.type === 'TOP_UP'
                                                   ? t('credit.overview.approved_credit_app', 'Approved credit application')
                                                   : tx.type === 'EXPIRED'
                                                      ? (tx.description || t('credit.overview.credit_balance_expired', 'Credit balance expired'))
                                                      : (tx as any).equipmentName
                                                         ? t('credit.overview.booking_equipment_desc', 'Booking - {{equipment}}', { equipment: (tx as any).equipmentName })
                                                         : (tx.description || tx.details || '').replace(/^Booking(\s*#[a-f0-9-]+)?\s*-\s*/i, 'Booking - ')}
                                             </div>
                                             {(tx as any).applicationId && (
                                                <div className="text-xs text-secondary mt-1 flex items-center gap-1.5 flex-wrap">
                                                   <span>{t('credit.common.credit_application_id', 'Credit Application ID')}:</span>
                                                   <span
                                                      onClick={(e) => {
                                                         e.stopPropagation();
                                                         setActiveTab('eligibility');
                                                         setExpandedAppId((tx as any).applicationId);
                                                      }}
                                                      className="font-mono text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer pb-0.5"
                                                      title={(tx as any).applicationId}
                                                   >
                                                      {(tx as any).applicationId && (tx as any).applicationId.length > 8
                                                         ? `${(tx as any).applicationId.slice(0, 8)}...`
                                                         : (tx as any).applicationId}
                                                   </span>
                                                </div>
                                             )}
                                             {(tx as any).bookingId && (
                                                <div className="text-xs text-secondary mt-1 flex items-center gap-1.5 flex-wrap">
                                                   <span>{t('booking.common.booking_id', 'Booking ID')}:</span>
                                                   <span
                                                      onClick={(e) => {
                                                         e.stopPropagation();
                                                         handleOpenBookingDetails((tx as any).bookingId);
                                                      }}
                                                      className="font-mono text-primary border-b border-dashed border-primary/40 hover:border-indigo hover:text-indigo transition-all duration-150 font-semibold cursor-pointer pb-0.5"
                                                      title={(tx as any).bookingId}
                                                   >
                                                      {(tx as any).bookingId && (tx as any).bookingId.length > 8
                                                         ? `${(tx as any).bookingId.slice(0, 8)}...`
                                                         : (tx as any).bookingId}
                                                   </span>
                                                </div>
                                             )}
                                          </td>

                                          {/* Amount */}
                                          <td className="px-6 py-4 border-b border-light-gray whitespace-nowrap">
                                             <span className={`font-bold ${tx.type === 'TOP_UP' ? 'text-green' : 'text-red'}`}>
                                                {tx.type === 'TOP_UP' ? '+' : '-'} RM {Number(tx.amount).toFixed(2)}
                                             </span>
                                          </td>

                                          {/* Balance */}
                                          <td className="px-6 py-4 font-bold text-primary border-b border-light-gray whitespace-nowrap">
                                             RM {tx.balance !== undefined ? Number(tx.balance).toFixed(2) : '-'}
                                          </td>
                                       </tr>
                                    ))}
                                 </tbody>
                              </table>
                           </div>
                        ) : (
                           <div className="flex-1 flex flex-col items-center justify-center text-secondary p-8 text-center min-h-0">
                              <Inbox size={48} className="mb-2 opacity-40 text-primary" />
                              <p className="text-lg font-bold text-secondary">
                                 {hasActiveTxFilters
                                    ? t('credit.overview.no_transactions_match_filter', 'No transactions match the filter criteria.')
                                    : t('credit.overview.no_transactions_found', 'No credit transactions found.')}
                              </p>
                              <p className="text-sm font-medium text-secondary mt-1">
                                 {hasActiveTxFilters
                                    ? t('common.try_clearing_filters', 'Try clearing filters or changing your search term.')
                                    : undefined}
                              </p>
                           </div>
                        )}
                     </div>
                  </div>
               )}
            </div>

            {/* Right Column: Your Eligibility Card */}
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm p-5 flex flex-col justify-between h-fit lg:h-full lg:max-h-full lg:overflow-y-auto space-y-4 w-full self-start">
               <div className="space-y-4">
                  {/* Card Title & User Category Badge */}
                  <div className="flex items-center justify-between gap-2">
                     <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-primary border border-light-gray shrink-0">
                           <UserCheck size={16} />
                        </div>
                        <h2 className="text-base font-bold text-primary truncate">
                           {t('credit.overview.your_eligibility', 'Your Eligibility')}
                        </h2>
                     </div>
                     {!loadingRules && userCategoryLabel && (
                        <span className="px-2.5 py-1 rounded-md text-xs font-semibold inline-block bg-primary/10 text-primary border border-primary/20 shrink-0">
                           {userCategoryLabel}
                        </span>
                     )}
                  </div>

                  {loadingRules ? (
                     <div className="space-y-4 animate-pulse">
                        <div className="space-y-1.5">
                           <div className="h-3 w-32 bg-slate-200 rounded" />
                           <div className="h-2 w-full bg-slate-200 rounded-full" />
                        </div>
                        <div className="space-y-2">
                           <div className="h-6 w-full bg-slate-100 rounded" />
                           <div className="h-6 w-full bg-slate-100 rounded" />
                           <div className="h-6 w-full bg-slate-100 rounded" />
                        </div>
                        <div className="h-9 w-full bg-slate-200 rounded-xl" />
                     </div>
                  ) : rulesError ? (
                     <InlineError message={rulesError} onRetry={fetchRules} />
                  ) : (
                     <>
                        {/* Remaining Application slots */}
                        <div className="space-y-2">
                           <div className="flex justify-between items-center text-xs font-bold">
                              <span className="text-secondary">
                                 {t('credit.overview.remaining_application', 'Remaining Application')}:
                              </span>
                              <span className={!userRule ? 'text-slate-400' : remainingApps === 0 ? 'text-red font-bold' : 'text-green font-extrabold'}>
                                 {userRule ? t('credit.overview.remaining_application_format', '{{remaining}} of {{total}}', { remaining: remainingApps, total: maxApps }) : '-'}
                              </span>
                           </div>
                           {/* Progress bar visual */}
                           <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div
                                 className={`h-full rounded-full transition-all duration-500 ${userRule && remainingApps > 0 ? 'bg-light-green' : 'bg-slate-300'
                                    }`}
                                 style={{ width: userRule && maxApps > 0 ? `${(remainingApps / maxApps) * 100}%` : '0%' }}
                              />
                           </div>
                        </div>

                        {/* Eligibility Details Parameters list */}
                        <div className="divide-y divide-light-gray/60 border-y border-light-gray/60 text-xs">
                           {/* Max Credit Limit */}
                           <div className="flex justify-between items-center py-3.5">
                              <span className="text-secondary font-medium">
                                 {t('credit.common.max_credit_limit', 'Max Credit Limit')}
                              </span>
                              <span className="text-primary font-bold">
                                 {userRule ? `RM ${parseFloat(String(userRule.max_credit_limit)).toFixed(2)}` : '-'}
                              </span>
                           </div>

                           {/* Renewal Period */}
                           <div className="flex justify-between items-center py-3.5">
                              <span className="text-secondary font-medium">
                                 {t('credit.common.renewal_period', 'Renewal Period')}
                              </span>
                              <span className="text-primary font-bold">
                                 {userRule ? getRenewalPeriodLabel(userRule.validity_type) : '-'}
                              </span>
                           </div>

                           {/* Applications Allowed */}
                           <div className="flex justify-between items-center py-3.5">
                              <span className="text-secondary font-medium">
                                 {t('credit.overview.applications_allowed', 'Applications Allowed')}
                              </span>
                              <span className="text-primary font-bold">
                                 {userRule ? getApplicationsAllowedLabel(userRule) : '-'}
                              </span>
                           </div>

                           {/* Maximum Total Applications */}
                           {userRule && String(userRule.validity_type).toUpperCase() !== 'STUDY_PERIOD' && (
                              <div className="flex justify-between items-center py-3.5">
                                 <span className="text-secondary font-medium">
                                    {t('credit.overview.maximum_total_applications', 'Maximum Total Applications')}
                                 </span>
                                 <span className="text-primary font-bold">
                                    {userRule.max_lifetime_grants !== null
                                       ? t('credit.overview.lifetime_grants_wording', '{{limit}} throughout your study period', { limit: userRule.max_lifetime_grants })
                                       : t('credit.common.no_overall_limit', 'No overall limit')
                                    }
                                 </span>
                              </div>
                           )}
                        </div>

                        {/* Status Alert or General Note */}
                        {!userRule ? (
                           <div className="p-2.5 bg-light-red border border-red/10 rounded-xl text-xs text-red font-semibold leading-relaxed flex gap-2">
                              <AlertCircle size={14} className="shrink-0 text-red" />
                              <span>
                                 {t('credit.overview.no_rules_configured', 'No credit rules configured for your category. Please contact administration.')}
                              </span>
                           </div>
                        ) : (hasRemainingBalance && remainingApps > 0) ? (
                           <div className="p-3 bg-amber-50 border border-amber-200/60 rounded-xl text-xs text-amber-800 leading-relaxed font-medium flex gap-2">
                              <AlertCircle size={14} className="shrink-0 text-amber-600 mt-0.5" />
                              <span>
                                 {t('credit.overview.remaining_balance_blocked_banner',
                                    'You have an active balance of RM {{balance}}. New credit applications are only permitted once your remaining balance is exhausted.',
                                    { balance: remainingBalance.toFixed(2) }
                                 )}
                              </span>
                           </div>
                        ) : (
                           <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl text-xs text-secondary leading-relaxed font-medium">
                              {t('credit.overview.credit_eligibility_note',
                                 'Note: The university reserves the right to limit or reject your credit applications.'
                              )}
                           </div>
                        )}
                     </>
                  )}
               </div>

               {/* Apply CTA Button (pinned to bottom) */}
               {!loadingRules && (
                  <div className="pt-2 mt-auto">
                     <button
                        type="button"
                        disabled={!userRule || remainingApps <= 0 || hasRemainingBalance || hasPendingApp}
                        onClick={handleOpenApplyPage}
                        className="w-full py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer flex items-center justify-center gap-2 text-sm"
                     >
                        {t('credit.overview.apply_for_credit', 'Apply for Credit')}
                     </button>
                  </div>
               )}
            </div>
         </div>

         {/* Booking Details Modal */}
         <BookingDetailsModal
            isOpen={isBookingModalOpen}
            onClose={() => setIsBookingModalOpen(false)}
            booking={selectedBooking}
            loading={loadingBookingDetails}
            error={bookingDetailsError}
         >
            {selectedBooking && (
               <button
                  type="button"
                  onClick={() => {
                     setIsBookingModalOpen(false);
                     navigate('/my-bookings', { state: { bookingId: selectedBooking.booking_id } });
                  }}
                  className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer active:scale-95 transition"
               >
                  {t('nav.my_bookings', 'View in My Bookings')}
               </button>
            )}
         </BookingDetailsModal>
      </div>
   );
}
