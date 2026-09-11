import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
   FileText,
   History,
   UserCheck,
   Coins,
   AlertCircle,
   X,
   Plus
} from 'lucide-react';
import { getUser } from '../services/auth.storage';
import { getCreditRules, type CreditRule } from '../services/creditConfig';
import { getCredits } from '../services/booking';
import { getProfile, type ProfileResponse } from '../services/profile.api';
import StatusModal from '../components/StatusModal';

type TabType = 'eligibility' | 'history';
type EligibilityFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';
type HistoryFilter = 'ALL' | 'ALLOCATION' | 'USAGE';

export default function CreditOverview() {
   const { t } = useTranslation();
   const currentUser = getUser();

   // Navigation & Filter States
   const [activeTab, setActiveTab] = useState<TabType>('eligibility');
   const [eligibilityFilter, setEligibilityFilter] = useState<EligibilityFilter>('ALL');
   const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('ALL');

   // Credit Rules & User Category States
   const [rules, setRules] = useState<CreditRule[]>([]);
   const [loadingRules, setLoadingRules] = useState(true);
   const [userRule, setUserRule] = useState<CreditRule | null>(null);

    // Applications State (persisted in localStorage)
    const [applications, setApplications] = useState<any[]>([]);
    const [totalUsed, setTotalUsed] = useState(0.0);

    // Apply Modal Form States
    const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
    const [projectTitle, setProjectTitle] = useState('');
    const [supervisor, setSupervisor] = useState('');
    const [requestedAmount, setRequestedAmount] = useState('');
    const [justification, setJustification] = useState('');
    const [declarationConfirmed, setDeclarationConfirmed] = useState(false);
    const [amountError, setAmountError] = useState('');
    const [profile, setProfile] = useState<ProfileResponse | null>(null);

   // Status Modal State
   const [statusModal, setStatusModal] = useState<{
      open: boolean;
      type: 'success' | 'error';
      title: string;
      message: string;
   } | null>(null);

    // Load applications from localStorage on mount
    useEffect(() => {
       const stored = localStorage.getItem(`credit_applications_${currentUser?.user_id}`);
       if (stored) {
          setApplications(JSON.parse(stored));
       } else {
          setApplications([]);
       }
    }, [currentUser?.user_id]);

    // Fetch total used from database credits
    useEffect(() => {
       const fetchCredits = async () => {
          try {
              const res = await getCredits();
              setTotalUsed(Math.max(res.data.credit_balance - res.data.remaining_credit, 0));
          } catch (e) {
             console.error('Failed to fetch credits used:', e);
          }
       };
       fetchCredits();
    }, []);

    // Fetch user profile on mount
    useEffect(() => {
       const fetchProfile = async () => {
          try {
             const res = await getProfile();
             setProfile(res.data);
          } catch (e) {
             console.error('Failed to fetch user profile:', e);
          }
       };
       fetchProfile();
    }, []);

   // Fetch Credit Rules
   useEffect(() => {
      const fetchRules = async () => {
         try {
            setLoadingRules(true);
            const response = await getCreditRules();
            setRules(response.data || []);
         } catch (error) {
            console.error('Failed to fetch credit rules:', error);
         } finally {
            setLoadingRules(false);
         }
      };
      fetchRules();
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
            setAmountError(t('invalid_amount', 'Please enter a valid amount'));
         } else if (amount > maxLimit) {
            setAmountError(
               t('amount_exceeds_limit', 'Requested amount exceeds your maximum limit of RM {{limit}}', {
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

    const handleOpenApplyModal = () => {
       setProjectTitle('');
       setSupervisor('');
       setRequestedAmount('');
       setJustification('');
       setDeclarationConfirmed(false);
       setAmountError('');
       setIsApplyModalOpen(true);
    };

    const handleApplySubmit = (e: React.FormEvent) => {
       e.preventDefault();
       if (!userRule) return;

       const amount = parseFloat(requestedAmount);
       const maxLimit = parseFloat(String(userRule.max_credit_limit));

       if (isNaN(amount) || amount <= 0 || amount > maxLimit) {
          return; // Don't submit if validation fails
       }

       const newApp = {
          id: `APP-${Date.now()}`,
          dateTime: new Date().toISOString(),
          projectTitle,
          supervisor,
          requestedAmount: amount,
          justification,
          status: 'PENDING',
       };

       const updated = [newApp, ...applications];
       setApplications(updated);
       localStorage.setItem(`credit_applications_${currentUser?.user_id}`, JSON.stringify(updated));

       setIsApplyModalOpen(false);
       setStatusModal({
          open: true,
          type: 'success',
          title: t('success', 'Success'),
          message: t('credit_app_success', 'Credit application submitted successfully for review!'),
       });
    };

    // Render Donut Chart metrics
    const totalApproved = applications
       .filter((app) => app.status === 'APPROVED')
       .reduce((sum, app) => sum + app.requestedAmount, 0);
    const displayTotalUsed = totalApproved > 0 ? totalUsed : 0.0;
    const availableBalance = Math.max(totalApproved - displayTotalUsed, 0);

    // Donut geometry helper
    const percent = totalApproved > 0 ? Math.round((availableBalance / totalApproved) * 100) : 0;
    const center = 60;
    const viewBoxSize = 120;
    const radius = 50;
    const stroke = 10;
    const circumference = radius * 2 * Math.PI;
    const strokeDashoffset = circumference - (percent / 100) * circumference;

   // Translate validity cycle
   const getValidityLabel = (type: string) => {
      switch (type) {
         case 'semester':
            return t('semester_based', 'Semester-based');
         case 'academic_year':
            return t('academic_year_based', 'Academic Year-based');
         case 'study_period':
            return t('study_period_based', 'Study Period');
         default:
            return type;
      }
   };

   const getRenewalPeriodLabel = (type: string) => {
      switch (type) {
         case 'semester':
            return t('semester', 'Semester');
         case 'academic_year':
            return t('academic_year_period', 'Academic Year');
         case 'study_period':
            return t('study_period_period', 'Study Period');
         default:
            return type;
      }
   };

   const getApplicationsAllowedLabel = (rule: CreditRule) => {
      const limit = rule.max_application;
      switch (rule.validity_type) {
         case 'semester':
            return t('applications_per_semester', '{{limit}} per semester', { limit });
         case 'academic_year':
            return t('applications_per_academic_year', '{{limit}} per academic year', { limit });
         case 'study_period':
            return t('applications_per_study_period', '{{limit}} per study period', { limit });
         default:
            return `${limit} per ${rule.validity_type}`;
      }
   };

    const maxApps = userRule ? userRule.max_application : 0;
    const remainingApps = userRule ? Math.max(maxApps - applications.length, 0) : 0;

    const filteredApplications = applications.filter((app) => {
       if (eligibilityFilter === 'ALL') return true;
       return app.status === eligibilityFilter;
    });

    const filteredHistory = [
       ...applications
          .filter((app) => app.status === 'APPROVED')
          .map((app) => ({
             id: `TX-${app.id.substring(4)}`,
             dateTime: app.dateTime,
             details: t('credit_allocation_for', 'Credit Allocation: {{project}}', { project: app.projectTitle }) as string,
             type: 'ALLOCATION',
             amount: app.requestedAmount,
          }))
    ].filter((tx) => {
       if (historyFilter === 'ALL') return true;
       return tx.type === historyFilter;
    });

    const roleNameKey = currentUser?.role ? `role_${currentUser.role.toLowerCase()}` : '';
    const userCategoryLabel = roleNameKey ? t(roleNameKey) : '-';

   return (
      <div className="space-y-4">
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
         <div>
            <h1 className="text-3xl font-bold text-primary">{t('menu_credit_overview', 'Credit Overview')}</h1>
         </div>

         {/* Dashboard Top Widget */}
         <div className="rounded-2xl bg-primary p-6 md:px-10 text-white shadow-lg border border-primary/20 w-full flex flex-col md:flex-row items-start md:items-center gap-6 md:gap-16">
            {/* SVG Donut Chart */}
            <div className="flex items-center gap-3 shrink-0">
               <div className="relative flex items-center justify-center h-32 w-32">
                  <svg
                     viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
                     className="w-full h-full rotate-[-90deg] overflow-visible"
                  >
                     <circle
                        stroke="rgba(255, 255, 255, 0.12)"
                        fill="transparent"
                        strokeWidth={stroke}
                        r={radius}
                        cx={center}
                        cy={center}
                     />
                     <circle
                        stroke="#2e7d32"
                        fill="transparent"
                        strokeWidth={stroke}
                        strokeDasharray={circumference + ' ' + circumference}
                        style={{ strokeDashoffset }}
                        strokeLinecap="round"
                        r={radius}
                        cx={center}
                        cy={center}
                     />
                  </svg>
                  <span className="absolute text-2xl font-black text-yellow">
                     {percent}%
                  </span>
               </div>
            </div>

            {/* Balances details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 w-full md:divide-x md:divide-yellow border-t md:border-t-0 md:border-l border-yellow pt-4 md:pt-0 md:px-8">
               {/* Available Balance */}
               <div className="flex flex-col gap-1 items-center justify-center text-center w-full">
                  <span className="text-sm font-semibold text-slate-300">
                     {t('available_balance', 'Available Balance')}
                  </span>
                  <span className="text-3xl font-bold text-yellow">
                     RM {availableBalance.toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-400">
                     {percent}% {t('out_of', 'out of')} RM {totalApproved.toFixed(2)}
                  </span>
               </div>

               {/* Total Approved */}
               <div className="flex flex-col gap-1 items-center justify-center text-center w-full">
                  <span className="text-sm font-semibold text-slate-300">
                     {t('total_approved', 'Total Approved')}
                  </span>
                  <span className="text-3xl font-bold text-light-green">
                     RM {totalApproved.toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-400">
                     {t('expired_at', 'Expired At')}: -
                  </span>
               </div>

               {/* Total Used */}
               <div className="flex flex-col gap-1 items-center justify-center text-center w-full">
                  <span className="text-sm font-semibold text-slate-300">
                     {t('total_used', 'Total Used')}
                  </span>
                  <span className="text-3xl font-bold text-red-400">
                     RM {displayTotalUsed.toFixed(2)}
                  </span>
                  <span className="text-xs text-slate-400">
                     {t('last_updated', 'Last Updated')}: -
                  </span>
               </div>
            </div>
         </div>

         {/* Two-Column Layout */}
         <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Left Column: Tables & Filters */}
            <div className="lg:col-span-2 space-y-6">
               {/* Custom Tab Selector */}
               <div className="flex bg-light-indigo p-1 rounded-xl border border-light-gray text-sm font-bold w-max">
                  <button
                     onClick={() => setActiveTab('eligibility')}
                     className={`px-5 py-2 rounded-lg transition cursor-pointer ${activeTab === 'eligibility'
                        ? 'bg-white text-primary shadow-sm'
                        : 'text-secondary hover:text-primary'
                        }`}
                  >
                     {t('eligibility_status', 'Eligibility Status')}
                  </button>
                  <button
                     onClick={() => setActiveTab('history')}
                     className={`px-5 py-2 rounded-lg transition cursor-pointer ${activeTab === 'history'
                        ? 'bg-white text-primary shadow-sm'
                        : 'text-secondary hover:text-primary'
                        }`}
                  >
                     {t('credit_history', 'Credit History')}
                  </button>
               </div>

               {/* Tab 1 Content: Eligibility Status */}
               {activeTab === 'eligibility' && (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm overflow-hidden animate-in fade-in duration-200">
                     {/* Filter and Table Header */}
                     <div className="p-6 border-b border-light-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <h2 className="text-xl font-bold text-primary">
                           {t('eligibility_status', 'Eligibility Status')}
                        </h2>
                        {/* Pill filters */}
                        <div className="flex bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold w-max">
                           {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((filter) => (
                              <button
                                 key={filter}
                                 onClick={() => setEligibilityFilter(filter)}
                                 className={`px-4 py-1.5 rounded-md transition cursor-pointer uppercase ${eligibilityFilter === filter
                                    ? 'bg-white text-primary shadow-sm'
                                    : 'text-secondary hover:text-primary'
                                    }`}
                              >
                                 {t(filter.toLowerCase(), filter)}
                              </button>
                           ))}
                        </div>
                     </div>

                     {/* Table Content */}
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-sm font-bold text-secondary">
                                 <th className="px-6 py-4">{t('credit_application_date_time', 'Credit Application Date & Time')}</th>
                                 <th className="px-6 py-4">{t('details', 'Details')}</th>
                                 <th className="px-6 py-4">{t('status', 'Status')}</th>
                              </tr>
                           </thead>
                            <tbody>
                               {filteredApplications.length > 0 ? (
                                  filteredApplications.map((app) => (
                                     <tr key={app.id} className="border-b border-light-gray hover:bg-slate-50 transition text-sm">
                                        <td className="px-6 py-4 font-semibold text-primary">
                                           <div>{app.id}</div>
                                           <div className="text-xs text-secondary font-normal mt-0.5">
                                              {new Date(app.dateTime).toLocaleString('en-GB', {
                                                 day: '2-digit',
                                                 month: '2-digit',
                                                 year: 'numeric',
                                                 hour: '2-digit',
                                                 minute: '2-digit',
                                                 second: '2-digit',
                                                 hour12: false,
                                              })}
                                           </div>
                                        </td>
                                        <td className="px-6 py-4 text-secondary">
                                           <div className="font-semibold text-primary">{app.projectTitle}</div>
                                           <div className="text-xs mt-0.5"><span className="font-medium text-slate-400">{t('supervisor', 'Supervisor')}:</span> {app.supervisor}</div>
                                           {app.justification && (
                                              <div className="text-xs text-slate-500 mt-1.5 bg-slate-50 p-2 rounded-lg border border-slate-100 leading-relaxed font-medium">
                                                 <span className="font-bold text-slate-700">{t('justification', 'Justification')}:</span> {app.justification}
                                              </div>
                                           )}
                                           <div className="text-xs font-bold text-slate-800 mt-1.5">RM {app.requestedAmount.toFixed(2)}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                           <span className={`px-2.5 py-1 rounded-full text-xs font-bold inline-block ${
                                              app.status === 'APPROVED'
                                                 ? 'bg-light-green text-green'
                                                 : app.status === 'REJECTED'
                                                    ? 'bg-light-red text-red'
                                                    : 'bg-yellow/10 text-yellow'
                                           }`}>
                                              {app.status === 'APPROVED'
                                                 ? t('approved', 'APPROVED')
                                                 : app.status === 'REJECTED'
                                                    ? t('rejected', 'REJECTED')
                                                    : t('pending', 'PENDING')}
                                           </span>
                                        </td>
                                     </tr>
                                  ))
                               ) : (
                                  <tr>
                                     <td colSpan={3} className="px-6 py-16 text-center">
                                        <div className="flex flex-col items-center justify-center text-secondary">
                                           <FileText size={48} className="mb-3 opacity-30 text-secondary" />
                                           <p className="font-semibold text-base">{t('no_eligibility_applications', 'No credit allocation applications found.')}</p>
                                        </div>
                                     </td>
                                  </tr>
                               )}
                            </tbody>
                        </table>
                     </div>
                  </div>
               )}

               {/* Tab 2 Content: Credit History */}
               {activeTab === 'history' && (
                  <div className="rounded-2xl bg-white border border-light-gray shadow-sm overflow-hidden animate-in fade-in duration-200">
                     {/* Filter and Table Header */}
                     <div className="p-6 border-b border-light-gray flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <h2 className="text-xl font-bold text-primary">
                           {t('credit_history', 'Credit History')}
                        </h2>
                        {/* Pill filters */}
                        <div className="flex bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold w-max">
                           {(['ALL', 'ALLOCATION', 'USAGE'] as const).map((filter) => (
                              <button
                                 key={filter}
                                 onClick={() => setHistoryFilter(filter)}
                                 className={`px-4 py-1.5 rounded-md transition cursor-pointer ${historyFilter === filter
                                    ? 'bg-white text-primary shadow-sm'
                                    : 'text-secondary hover:text-primary'
                                    }`}
                              >
                                 {filter === 'ALL'
                                    ? t('all', 'ALL')
                                    : filter === 'ALLOCATION'
                                       ? t('allocation_only', 'ALLOCATION ONLY')
                                       : t('usage_only', 'USAGE ONLY')}
                              </button>
                           ))}
                        </div>
                     </div>

                     {/* Table Content */}
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-sm font-bold text-secondary">
                                 <th className="px-6 py-4">{t('transaction_date_time', 'Transaction Date & Time')}</th>
                                 <th className="px-6 py-4">{t('details', 'Details')}</th>
                                 <th className="px-6 py-4 text-right">{t('amount', 'Amount')}</th>
                              </tr>
                           </thead>
                            <tbody>
                               {filteredHistory.length > 0 ? (
                                  filteredHistory.map((tx) => (
                                     <tr key={tx.id} className="border-b border-light-gray hover:bg-slate-50 transition text-sm">
                                        <td className="px-6 py-4 font-semibold text-primary">
                                           <div>{tx.id}</div>
                                           <div className="text-xs text-secondary font-normal mt-0.5">
                                              {new Date(tx.dateTime).toLocaleString('en-GB', {
                                                 day: '2-digit',
                                                 month: '2-digit',
                                                 year: 'numeric',
                                                 hour: '2-digit',
                                                 minute: '2-digit',
                                                 second: '2-digit',
                                                 hour12: false,
                                              })}
                                           </div>
                                        </td>
                                        <td className="px-6 py-4 text-secondary font-medium">
                                           {tx.details}
                                           <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                              tx.type === 'ALLOCATION' ? 'bg-light-green text-green' : 'bg-yellow/10 text-yellow'
                                           }`}>
                                              {tx.type}
                                           </span>
                                        </td>
                                        <td className={`px-6 py-4 text-right font-bold text-sm ${
                                           tx.type === 'ALLOCATION' ? 'text-green' : 'text-red'
                                        }`}>
                                           {tx.type === 'ALLOCATION' ? '+' : '-'} RM {tx.amount.toFixed(2)}
                                        </td>
                                     </tr>
                                  ))
                               ) : (
                                  <tr>
                                     <td colSpan={3} className="px-6 py-16 text-center">
                                        <div className="flex flex-col items-center justify-center text-secondary">
                                           <History size={48} className="mb-3 opacity-30 text-secondary" />
                                           <p className="font-semibold text-base">{t('no_transactions_found', 'No credit transactions found.')}</p>
                                        </div>
                                     </td>
                                  </tr>
                               )}
                            </tbody>
                        </table>
                     </div>
                  </div>
               )}
            </div>

            {/* Right Column: Your Eligibility Card */}
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm p-6 space-y-6">
               {/* Card Title */}
               <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-primary border border-light-gray">
                     <UserCheck size={20} />
                  </div>
                  <h2 className="text-xl font-bold text-primary">
                     {t('your_eligibility', 'Your Eligibility')}
                  </h2>
               </div>

               {loadingRules ? (
                  <div className="space-y-6 animate-pulse">
                     <div className="flex gap-2">
                        <div className="h-6 w-24 bg-slate-200 rounded-full" />
                        <div className="h-6 w-28 bg-slate-200 rounded-full" />
                     </div>
                     <div className="space-y-2">
                        <div className="h-4 w-32 bg-slate-200 rounded" />
                        <div className="h-2 w-full bg-slate-200 rounded-full" />
                     </div>
                     <div className="space-y-3">
                        <div className="h-8 w-full bg-slate-100 rounded" />
                        <div className="h-8 w-full bg-slate-100 rounded" />
                        <div className="h-8 w-full bg-slate-100 rounded" />
                     </div>
                     <div className="h-12 w-full bg-slate-200 rounded-xl" />
                  </div>
               ) : (
                  <>
                     {/* Role Badges */}
                     <div className="flex flex-wrap gap-2">
                        <span className="bg-light-yellow border border-yellow text-yellow font-bold px-3 py-1 rounded-full text-xs shadow-xs">
                           {userCategoryLabel}
                        </span>
                     </div>

                     {/* Remaining Application slots */}
                     <div className="space-y-2">
                        <div className="flex justify-between items-center text-xs font-bold">
                           <span className="text-secondary">
                              {t('remaining_application', 'Remaining Application')}:
                           </span>
                           <span className={userRule ? 'text-yellow' : 'text-slate-400'}>
                              {userRule ? t('remaining_application_format', '{{remaining}} of {{total}}', { remaining: remainingApps, total: maxApps }) : '-'}
                           </span>
                        </div>
                        {/* Progress bar visual */}
                        <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                           <div
                              className={`h-full rounded-full transition-all duration-500 ${userRule && remainingApps > 0 ? 'bg-yellow' : 'bg-slate-300'
                                 }`}
                              style={{ width: userRule && maxApps > 0 ? `${(remainingApps / maxApps) * 100}%` : '0%' }}
                           />
                        </div>
                     </div>

                     {/* Eligibility Details Parameters list */}
                     <div className="divide-y divide-light-gray/60 border-y border-light-gray/60 text-sm">
                        {/* Max Credit Limit */}
                        <div className="flex justify-between items-center py-3.5">
                           <span className="text-secondary font-medium">
                              {t('max_credit_limit', 'Max Credit Limit')}
                           </span>
                           <span className="text-primary font-bold">
                              {userRule ? `RM ${parseFloat(String(userRule.max_credit_limit)).toFixed(2)}` : '-'}
                           </span>
                        </div>

                        {/* Renewal Period */}
                        <div className="flex justify-between items-center py-3.5">
                           <span className="text-secondary font-medium">
                              {t('renewal_period', 'Renewal Period')}
                           </span>
                           <span className="text-primary font-bold">
                              {userRule ? getRenewalPeriodLabel(userRule.validity_type) : '-'}
                           </span>
                        </div>

                        {/* Applications Allowed */}
                        <div className="flex justify-between items-center py-3.5">
                           <span className="text-secondary font-medium">
                              {t('applications_allowed', 'Applications Allowed')}
                           </span>
                           <span className="text-primary font-bold">
                              {userRule ? getApplicationsAllowedLabel(userRule) : '-'}
                           </span>
                        </div>

                        {/* Maximum Total Applications */}
                        {userRule && userRule.validity_type !== 'study_period' && (
                           <div className="flex justify-between items-center py-3.5">
                              <span className="text-secondary font-medium">
                                 {t('maximum_total_applications', 'Maximum Total Applications')}
                              </span>
                              <span className="text-primary font-bold">
                                 {userRule.max_lifetime_grants !== null 
                                    ? t('lifetime_grants_wording', '{{limit}} throughout your study period', { limit: userRule.max_lifetime_grants })
                                    : t('no_overall_limit', 'No overall limit')
                                 }
                              </span>
                           </div>
                        )}
                     </div>

                     {/* Note */}
                     {userRule ? (
                        <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs text-secondary leading-relaxed font-medium">
                           {t(
                              'credit_eligibility_note',
                              'Note: The university reserves the right to limit or reject your credit applications.'
                           )}
                        </div>
                     ) : (
                        <div className="p-3.5 bg-light-red border border-red/10 rounded-xl text-xs text-red font-semibold leading-relaxed flex gap-2">
                           <AlertCircle size={16} className="shrink-0 text-red" />
                           <span>
                              {t('no_rules_configured', 'No credit rules configured for your category. Please contact administration.')}
                           </span>
                        </div>
                     )}

                     {/* Apply CTA Button */}
                     <button
                        type="button"
                        disabled={!userRule}
                        onClick={handleOpenApplyModal}
                        className="w-full py-3.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer flex items-center justify-center gap-2 text-sm"
                     >
                        <Plus size={18} />
                        {t('apply_for_credit', 'APPLY FOR CREDIT')}
                     </button>
                  </>
               )}
            </div>
         </div>

         {/* Credit Application Modal Drawer */}
          {isApplyModalOpen && userRule && (
             <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
                <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden border border-light-gray flex flex-col animate-in fade-in zoom-in-95 duration-200">
                   {/* Modal Header */}
                   <div className="flex items-center justify-between p-6 border-b border-light-gray bg-slate-50">
                      <h3 className="text-xl font-bold text-primary flex items-center gap-2">
                         <Coins size={22} className="text-yellow" />
                         {t('apply_for_credit', 'Apply for Credit')}
                      </h3>
                      <button
                         onClick={() => setIsApplyModalOpen(false)}
                         className="text-secondary hover:text-primary cursor-pointer p-1 rounded-lg hover:bg-slate-200 transition border-0 bg-transparent"
                      >
                         <X size={20} />
                      </button>
                   </div>

                   {/* Modal Body */}
                   <form onSubmit={handleApplySubmit} className="flex flex-col max-h-[90vh]">
                      {/* Scrollable Form Content */}
                      <div className="flex-1 overflow-y-auto p-6 space-y-6 max-h-[72vh] pr-4">
                         {/* Info box showing current limits */}
                         <div className="bg-slate-100 p-4 rounded-xl text-xs space-y-1.5 border border-light-gray text-secondary font-medium">
                            <div className="flex justify-between">
                               <span>{t('user_category', 'User Category')}:</span>
                               <span className="font-bold text-primary">{userCategoryLabel}</span>
                            </div>
                            <div className="flex justify-between">
                               <span>{t('max_credit_per_application', 'Max Limit')}:</span>
                               <span className="font-bold text-primary">RM {parseFloat(String(userRule.max_credit_limit)).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between">
                               <span>{t('credit_validity', 'Validity')}:</span>
                               <span className="font-bold text-primary">{getValidityLabel(userRule.validity_type)}</span>
                            </div>
                         </div>

                         {/* Section A - Applicant Information */}
                         <div className="space-y-4">
                            <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2 uppercase tracking-wide">
                               Section A - Applicant Information
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-secondary">Full Name</label>
                                  <input
                                     type="text"
                                     disabled
                                     value={profile?.full_name || '-'}
                                     className="w-full rounded-xl border border-light-gray bg-slate-50 px-4 py-2.5 text-secondary text-xs focus:outline-none cursor-not-allowed"
                                  />
                               </div>
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-secondary">Faculty</label>
                                  <input
                                     type="text"
                                     disabled
                                     value={profile?.faculty || '-'}
                                     className="w-full rounded-xl border border-light-gray bg-slate-50 px-4 py-2.5 text-secondary text-xs focus:outline-none cursor-not-allowed"
                                  />
                               </div>
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-secondary">Contact Number</label>
                                  <input
                                     type="text"
                                     disabled
                                     value={profile?.contact_number || '-'}
                                     className="w-full rounded-xl border border-light-gray bg-slate-50 px-4 py-2.5 text-secondary text-xs focus:outline-none cursor-not-allowed"
                                  />
                               </div>
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-secondary">Matric Number</label>
                                  <input
                                     type="text"
                                     disabled
                                     value={profile?.matric_or_staff_id || '-'}
                                     className="w-full rounded-xl border border-light-gray bg-slate-50 px-4 py-2.5 text-secondary text-xs focus:outline-none cursor-not-allowed"
                                  />
                               </div>
                               <div className="flex flex-col gap-1.5 sm:col-span-2">
                                  <label className="text-xs font-semibold text-secondary">Official UM Email</label>
                                  <input
                                     type="text"
                                     disabled
                                     value={profile?.email || '-'}
                                     className="w-full rounded-xl border border-light-gray bg-slate-50 px-4 py-2.5 text-secondary text-xs focus:outline-none cursor-not-allowed"
                                  />
                               </div>
                            </div>
                         </div>

                         {/* Section B - Research Information */}
                         <div className="space-y-4">
                            <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2 uppercase tracking-wide">
                               Section B - Research Information
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-primary">
                                     Research / Project Title <span className="text-red font-bold">*</span>
                                  </label>
                                  <input
                                     type="text"
                                     required
                                     value={projectTitle}
                                     onChange={(e) => setProjectTitle(e.target.value)}
                                     placeholder="e.g. Project ABC"
                                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition text-sm"
                                  />
                               </div>
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-primary">
                                     Supervisor <span className="text-red font-bold">*</span>
                                  </label>
                                  <input
                                     type="text"
                                     required
                                     value={supervisor}
                                     onChange={(e) => setSupervisor(e.target.value)}
                                     placeholder="e.g. Dr. Ahmad"
                                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition text-sm"
                                  />
                               </div>
                            </div>
                         </div>

                         {/* Section C - Credit Request Information */}
                         <div className="space-y-4">
                            <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2 uppercase tracking-wide">
                               Section C - Credit Request Information
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                               <div className="flex flex-col gap-1.5">
                                  <label className="text-xs font-semibold text-primary">
                                     Requested Amount (RM) <span className="text-red font-bold">*</span>
                                  </label>
                                  <input
                                     type="number"
                                     step="0.01"
                                     required
                                     value={requestedAmount}
                                     onChange={(e) => setRequestedAmount(e.target.value)}
                                     onKeyDown={(e) => {
                                        const allowedKeys = [
                                           'Backspace', 'Delete', 'Tab', 'Escape', 'Enter', '.',
                                           'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'
                                        ];
                                        if (allowedKeys.includes(e.key) || (e.ctrlKey || e.metaKey)) {
                                           if (e.key === '.' && requestedAmount.includes('.')) {
                                              e.preventDefault();
                                           }
                                           return;
                                        }
                                        if (!/^\d$/.test(e.key)) {
                                           e.preventDefault();
                                        }
                                     }}
                                     placeholder="e.g. 500"
                                     className={`w-full rounded-xl border bg-white px-4 py-3 text-primary focus:outline-none transition text-sm ${amountError ? 'border-red focus:border-red' : 'border-light-gray focus:border-primary'
                                        }`}
                                  />
                                  {amountError && (
                                     <span className="text-xs text-red font-semibold flex items-center gap-1">
                                        <AlertCircle size={14} />
                                        {amountError}
                                     </span>
                                   )}
                               </div>
                               <div className="flex flex-col gap-1.5 sm:col-span-2">
                                  <label className="text-xs font-semibold text-primary">
                                     Justification of Application <span className="text-red font-bold">*</span>
                                  </label>
                                  <textarea
                                     required
                                     rows={3}
                                     value={justification}
                                     onChange={(e) => setJustification(e.target.value)}
                                     placeholder="e.g. Require for ..."
                                     className="w-full rounded-xl border border-light-gray bg-white px-4 py-3 text-primary focus:border-primary focus:outline-none transition text-sm resize-none"
                                  />
                               </div>
                            </div>
                         </div>

                         {/* Section D - Declaration */}
                         <div className="space-y-4">
                            <h4 className="text-sm font-bold text-primary border-b border-light-gray pb-2 uppercase tracking-wide">
                               Section D - Declaration
                            </h4>
                            <label className="flex items-start gap-3 cursor-pointer select-none">
                               <input
                                  type="checkbox"
                                  required
                                  checked={declarationConfirmed}
                                  onChange={(e) => setDeclarationConfirmed(e.target.checked)}
                                  className="mt-1 h-4 w-4 rounded border-light-gray text-primary focus:ring-primary cursor-pointer"
                               />
                               <span className="text-xs text-secondary font-medium leading-relaxed">
                                  I hereby confirm that all information provided is true and correct. <span className="text-red font-bold">*</span>
                               </span>
                            </label>
                         </div>
                      </div>

                      {/* Sticky Modal Actions */}
                      <div className="flex gap-3 p-6 border-t border-light-gray bg-slate-50 w-full shrink-0">
                         <button
                            type="button"
                            onClick={() => setIsApplyModalOpen(false)}
                            className="flex-1 py-3 border border-light-gray bg-transparent text-secondary hover:text-primary hover:bg-slate-100 font-bold rounded-xl text-sm transition cursor-pointer active:scale-95 text-center"
                         >
                            {t('cancel', 'Cancel')}
                         </button>
                         <button
                            type="submit"
                            className="flex-1 py-3 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer text-sm"
                         >
                            {t('submit_application', 'Submit Application')}
                         </button>
                      </div>
                   </form>
                </div>
             </div>
          )}
      </div>
   );
}
