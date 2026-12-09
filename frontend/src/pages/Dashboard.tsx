import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveAssetUrl } from '../services/auth.api';
import { useNavigate, Link } from 'react-router-dom';
import { getUser, type AuthRole } from '../services/auth.storage';
import {
   getMyHistory,
   getEquipmentForBooking,
   getCredits,
   type BookingRow,
   type CreditDetails,
} from '../services/booking';
import { getAdminStats, type DashboardStats } from '../services/dashboard';
import { getAvailableLabs, type LaboratorySummary } from '../services/manage.labs';
import {
   ENGLISH_MONTHS_SHORT,
   MALAY_MONTHS_SHORT,
   formatDate,
   formatWeekday,
   isMalayLanguage,
} from '../utils/dateUtils';
import {
   LineChart,
   Line,
   BarChart as RechartsBarChart,
   Bar,
   Cell,
   PieChart,
   Pie,
   XAxis,
   YAxis,
   Tooltip as RechartsTooltip,
   CartesianGrid,
   ResponsiveContainer,
   Legend as RechartsLegend,
   LabelList,
} from 'recharts';
import {
   Inbox,
   Calendar,
   Clock,
   History,
   TrendingUp,
   ArrowRight,
   Sparkles,
   CircleDollarSign,
   CreditCard,
   ArrowUpRight,
   ChevronRight,
   Building2,
} from 'lucide-react';
import { getApiErrorText, type ErrorText } from '../utils/apiMessage';
import LoadError from '../components/LoadError';

const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const ADMIN_ROLES: AuthRole[] = ['LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'];

const USER_TYPE_COLORS: Record<string, string> = {
   undergraduate: '#003366', // navy / primary
   postgraduate_coursework: '#009688', // teal
   postgraduate_research: '#5c6bc0', // indigo
   staff: '#d4af37', // gold / yellow
   external_user: '#f57c00', // orange
};

const EQUIPMENT_HEALTH_COLORS: Record<string, string> = {
   active: '#c8e6c9', // light-green (current)
   maintenance: '#d4af37', // yellow (current)
   calibration: '#f57c00', // orange (current)
   breakdown: '#f44336', // red (current)
};

const Dashboard = () => {
   const { t } = useTranslation();

   // Chart period labels come from the API in English ("Jan".."Dec", "Mon".."Sun")
   const periodLabel = (label: string) => {
      const month = ENGLISH_MONTHS_SHORT.indexOf(label);
      if (month >= 0) return (isMalayLanguage() ? MALAY_MONTHS_SHORT : ENGLISH_MONTHS_SHORT)[month];
      // 1 Jan 2024 was a Monday
      const day = WEEKDAYS_SHORT.indexOf(label);
      if (day >= 0) return formatWeekday(new Date(2024, 0, 1 + day));
      return label;
   };
   const navigate = useNavigate();
   const user = getUser();
   const displayName = user?.full_name?.trim();
   const welcomeText = displayName
      ? t('dashboard.welcome_message', { name: displayName })
      : t('common.welcome_back');
   const isAdmin = user?.role ? ADMIN_ROLES.includes(user.role) : false;
   const isExternalUser = user?.role === 'EXTERNAL_USER';
   const showCredits = !isExternalUser;

   useEffect(() => {
      const pendingCheckIn = localStorage.getItem('pending_check_in_equipment_id');
      console.log('[Dashboard] pendingCheckIn on mount:', pendingCheckIn);
      if (pendingCheckIn) {
         console.log('[Dashboard] redirecting back to check-in page:', pendingCheckIn);
         localStorage.removeItem('pending_check_in_equipment_id');
         navigate(`/scan-check-in/${pendingCheckIn}`, { replace: true });
      }
   }, [navigate]);

   const [bookings, setBookings] = useState<BookingRow[]>([]);
   const [equipments, setEquipments] = useState<any[]>([]);
   const [credits, setCredits] = useState<CreditDetails | null>(null);
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState<ErrorText | null>(null);
   const [reloadKey, setReloadKey] = useState(0);
   const [currentTime, setCurrentTime] = useState(new Date());

   useEffect(() => {
      const timer = setInterval(() => {
         setCurrentTime(new Date());
      }, 10000); // update every 10 seconds
      return () => clearInterval(timer);
   }, []);

   // Admin states
   const [adminStats, setAdminStats] = useState<DashboardStats | null>(null);
   const [labs, setLabs] = useState<LaboratorySummary[]>([]);
   const [selectedLab, setSelectedLab] = useState<string>('ALL');
   const [usagePeriod, setUsagePeriod] = useState<'weekly' | 'monthly'>('monthly');
   const [revenuePeriod, setRevenuePeriod] = useState<'weekly' | 'monthly'>('monthly');
   const [userPeriod, setUserPeriod] = useState<'weekly' | 'monthly'>('monthly');

   useEffect(() => {
      const fetchData = async () => {
         setLoading(true);
         setError(null);
         try {
            if (isAdmin) {
               // Load available labs once
               let currentLabs = labs;
               if (labs.length === 0) {
                  const labsRes = await getAvailableLabs();
                  currentLabs = labsRes.data;
                  setLabs(currentLabs);
               }

               // For Lab Admin, default to their first assigned lab if selectedLab is 'ALL'
               let initialLab = selectedLab;
               if (user?.role === 'LAB_ADMIN' && selectedLab === 'ALL' && currentLabs.length > 0) {
                  initialLab = currentLabs[0].lab_id;
                  setSelectedLab(initialLab);
               }

               const statsRes = await getAdminStats(initialLab === 'ALL' ? undefined : initialLab);
               setAdminStats(statsRes.data);
            } else {
               const [historyRes, equipRes] = await Promise.all([
                  getMyHistory(),
                  getEquipmentForBooking(),
               ]);
               setBookings(historyRes.data);
               setEquipments(equipRes.data);

               if (showCredits) {
                  const creditsRes = await getCredits();
                  setCredits(creditsRes.data);
               }
            }
         } catch (err) {
            console.error('Failed to load dashboard data', err);
            setError(getApiErrorText(err, 'dashboard.load_failed'));
         } finally {
            setLoading(false);
         }
      };
      fetchData();
   }, [isAdmin, showCredits, selectedLab, reloadKey]);

   const getRelativeTimeString = (targetDateStr: string, endDateStr?: string) => {
      const targetDate = new Date(targetDateStr);
      const now = new Date();

      if (endDateStr) {
         const endDate = new Date(endDateStr);
         if (now >= targetDate && now <= endDate) {
            return t('common.ongoing');
         }
      }

      // Calculate difference in local calendar days
      const targetMidnight = new Date(
         targetDate.getFullYear(),
         targetDate.getMonth(),
         targetDate.getDate()
      );
      const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const diffDays = Math.round(
         (targetMidnight.getTime() - nowMidnight.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (diffDays > 1) {
         return t('dashboard.starts_in_days', { count: diffDays });
      } else if (diffDays === 1) {
         return t('dashboard.starts_tomorrow');
      } else {
         const diffMs = targetDate.getTime() - now.getTime();
         const diffMins = Math.floor(diffMs / (1000 * 60));
         const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

         if (diffHours >= 1) {
            return t('dashboard.starts_in_hours', { count: diffHours });
         } else if (diffMins >= 1) {
            return t('dashboard.starts_in_mins', { count: diffMins });
         } else {
            return t('dashboard.starts_today');
         }
      }
   };

   if (isAdmin) {
      const isGlobalView = selectedLab === 'ALL';
      const stats = adminStats || {
         metrics: {
            totalLabs: 0,
            pendingCreditApplications: 0,
            pendingBookings: 0,
            pendingResultUploads: 0,
            labName: '',
            location: '',
         },
         charts: {
            equipmentUsage: { weekly: { labels: [], data: [] }, monthly: { labels: [], data: [] } },
            revenueGeneration: {
               weekly: {
                  credit: { labels: [], data: [] },
                  revenue: { labels: [], data: [] },
               },
               monthly: {
                  credit: { labels: [], data: [] },
                  revenue: { labels: [], data: [] },
               },
            },
            userTypeDistribution: {
               weekly: {
                  total: 0,
                  breakdown: {
                     undergraduate: 0,
                     postgraduateCoursework: 0,
                     postgraduateResearch: 0,
                     staff: 0,
                     external: 0,
                  },
               },
               monthly: {
                  total: 0,
                  breakdown: {
                     undergraduate: 0,
                     postgraduateCoursework: 0,
                     postgraduateResearch: 0,
                     staff: 0,
                     external: 0,
                  },
               },
            },
            equipmentHealth: { active: 0, maintenance: 0, calibration: 0, breakdown: 0 },
         },
      };

      const usageData =
         usagePeriod === 'weekly'
            ? stats.charts.equipmentUsage.weekly
            : stats.charts.equipmentUsage.monthly;

      const usageTrendData = (usageData.labels || []).map((lbl, idx) => {
         const hours = Number(usageData.data?.[idx] ?? 0);
         return {
            period: periodLabel(lbl),
            hours,
         };
      });

      const rawCreditSeries =
         revenuePeriod === 'weekly'
            ? stats.charts.revenueGeneration?.weekly?.credit || { labels: [], data: [] }
            : stats.charts.revenueGeneration?.monthly?.credit || { labels: [], data: [] };

      const rawProofSeries =
         revenuePeriod === 'weekly'
            ? stats.charts.revenueGeneration?.weekly?.payment_proof || stats.charts.revenueGeneration?.weekly?.revenue || { labels: [], data: [] }
            : stats.charts.revenueGeneration?.monthly?.payment_proof || stats.charts.revenueGeneration?.monthly?.revenue || { labels: [], data: [] };

      const revenueTrendData = (rawCreditSeries.labels || []).map((lbl, idx) => {
         const credit = Number(rawCreditSeries.data?.[idx] ?? 0);
         const payment_proof = Number(rawProofSeries.data?.[idx] ?? 0);
         return {
            period: periodLabel(lbl),
            credit,
            payment_proof,
            total: credit + payment_proof,
         };
      });

      const userDistributionData =
         userPeriod === 'weekly'
            ? stats.charts.userTypeDistribution.weekly
            : stats.charts.userTypeDistribution.monthly;

      const userCategoryChartData = [
         {
            type: 'undergraduate',
            name: t('dashboard.undergraduate'),
            count: userDistributionData.breakdown?.undergraduate ?? 0,
            percentage:
               userDistributionData.total > 0
                  ? Math.round(((userDistributionData.breakdown?.undergraduate ?? 0) / userDistributionData.total) * 100)
                  : 0,
         },
         {
            type: 'postgraduate_coursework',
            name: t('dashboard.postgraduate_coursework'),
            count: userDistributionData.breakdown?.postgraduateCoursework ?? 0,
            percentage:
               userDistributionData.total > 0
                  ? Math.round(((userDistributionData.breakdown?.postgraduateCoursework ?? 0) / userDistributionData.total) * 100)
                  : 0,
         },
         {
            type: 'postgraduate_research',
            name: t('dashboard.postgraduate_research'),
            count: userDistributionData.breakdown?.postgraduateResearch ?? 0,
            percentage:
               userDistributionData.total > 0
                  ? Math.round(((userDistributionData.breakdown?.postgraduateResearch ?? 0) / userDistributionData.total) * 100)
                  : 0,
         },
         {
            type: 'staff',
            name: t('roles.staff'),
            count: userDistributionData.breakdown?.staff ?? 0,
            percentage:
               userDistributionData.total > 0
                  ? Math.round(((userDistributionData.breakdown?.staff ?? 0) / userDistributionData.total) * 100)
                  : 0,
         },
         {
            type: 'external_user',
            name: t('roles.external_user'),
            count: userDistributionData.breakdown?.external ?? 0,
            percentage:
               userDistributionData.total > 0
                  ? Math.round(((userDistributionData.breakdown?.external ?? 0) / userDistributionData.total) * 100)
                  : 0,
         },
      ];

      const equipmentHealthChartData = [
         {
            key: 'active',
            name: t('common.active'),
            count: Number(stats.charts.equipmentHealth?.active ?? 0),
            fill: EQUIPMENT_HEALTH_COLORS.active,
         },
         {
            key: 'maintenance',
            name: t('equipment.common.maintenance'),
            count: Number(stats.charts.equipmentHealth?.maintenance ?? 0),
            fill: EQUIPMENT_HEALTH_COLORS.maintenance,
         },
         {
            key: 'calibration',
            name: t('equipment.common.calibration'),
            count: Number(stats.charts.equipmentHealth?.calibration ?? 0),
            fill: EQUIPMENT_HEALTH_COLORS.calibration,
         },
         {
            key: 'breakdown',
            name: t('equipment.common.breakdown'),
            count: Number(stats.charts.equipmentHealth?.breakdown ?? 0),
            fill: EQUIPMENT_HEALTH_COLORS.breakdown,
         },
      ];

      // without data the metric cards and charts would show zeros as if they were real
      if (!loading && error) {
         return (
            <div className="flex flex-col gap-6">
               <h1 className="text-3xl font-bold text-primary">{t('nav.dashboard')}</h1>
               <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />
            </div>
         );
      }

      return (
         <div className="flex flex-col h-auto lg:h-[calc(100vh-110px)] min-h-0 gap-6">
            {/* Header / Filter Row */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 shrink-0">
               {/* Left: Lab selector or title */}
               <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-light-gray flex items-center justify-center text-primary shrink-0 border border-light-gray shadow-sm">
                     <Building2 size={20} className="text-primary" />
                  </div>
                  <div>
                     {user?.role === 'SUPER_ADMIN' || user?.role === 'PTJ_ADMIN' ? (
                        <div className="relative">
                           <select
                              value={selectedLab}
                              onChange={(e) => setSelectedLab(e.target.value)}
                              className="bg-white border border-light-gray rounded-xl px-4 py-2 pr-10 font-extrabold text-primary focus:outline-none focus:border-primary cursor-pointer shadow-sm appearance-none text-base"
                           >
                              <option value="ALL">{t('lab.all_labs')}</option>
                              {labs.map((lab) => (
                                 <option key={lab.lab_id} value={lab.lab_id}>
                                    {lab.lab_name}
                                 </option>
                              ))}
                           </select>
                           <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-primary">
                              <ChevronRight size={16} className="transform rotate-90" />
                           </div>
                        </div>
                     ) : (
                        <div>
                           <h1 className="text-xl font-extrabold text-primary leading-tight">
                              {stats.metrics.labName || t('dashboard.no_lab_assigned')}
                           </h1>
                           {stats.metrics.location && (
                              <p className="text-xs text-secondary font-bold mt-0.5">
                                 {stats.metrics.location}
                              </p>
                           )}
                        </div>
                     )}
                  </div>
               </div>

               {/* Right: Metrics */}
               <div className="flex gap-4 self-end md:self-auto w-full md:w-auto">
                  <div className="bg-white px-6 py-3 rounded-2xl border border-light-gray shadow-sm text-center flex flex-col items-center justify-center flex-1 md:flex-initial md:min-w-[180px]">
                     <span className="text-xs font-bold text-secondary mb-1">
                        {isGlobalView ? t('dashboard.total_labs') : t('dashboard.pending_booking_application')}
                     </span>
                     <span className="text-xl font-black text-primary leading-none">
                        {isGlobalView ? stats.metrics.totalLabs : stats.metrics.pendingBookings}
                     </span>
                  </div>
                  <div className="bg-white px-6 py-3 rounded-2xl border border-light-gray shadow-sm text-center flex flex-col items-center justify-center flex-1 md:flex-initial md:min-w-[180px]">
                     <span className="text-xs font-bold text-secondary mb-1">
                        {isGlobalView
                           ? t('dashboard.pending_credit_application')
                           : t('dashboard.pending_result_upload')}
                     </span>
                     <span className="text-xl font-black text-primary leading-none">
                        {isGlobalView
                           ? stats.metrics.pendingCreditApplications
                           : stats.metrics.pendingResultUploads}
                     </span>
                  </div>
               </div>
            </div>

            {loading ? (
               <div className="flex-1 flex items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
                  <div className="h-10 w-10 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
               </div>
            ) : (
               <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Column: Line Charts */}
                  <div className="lg:col-span-7 flex flex-col gap-6 lg:h-full min-h-0">
                     {/* Equipment Usage Chart */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-80 lg:flex-1 min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-75">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('dashboard.laboratory_equipment_usage')}
                           </h2>
                           <div className="flex items-center bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                              <button
                                 onClick={() => setUsagePeriod('weekly')}
                                 className={`px-2.5 py-1 inline-flex items-center justify-center leading-none rounded-md transition cursor-pointer ${usagePeriod === 'weekly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('dashboard.weekly')}
                              </button>
                              <button
                                 onClick={() => setUsagePeriod('monthly')}
                                 className={`px-2.5 py-1 inline-flex items-center justify-center leading-none rounded-md transition cursor-pointer ${usagePeriod === 'monthly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('dashboard.monthly')}
                              </button>
                           </div>
                        </div>
                        <div className="p-4 flex-1 min-h-0 w-full">
                           <ResponsiveContainer width="100%" height="100%">
                              <LineChart
                                 data={usageTrendData}
                                 margin={{ top: 10, right: 15, left: -10, bottom: 0 }}
                              >
                                 <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                 <XAxis
                                    dataKey="period"
                                    tick={{ fontSize: 10, fill: '#64748B' }}
                                    tickLine={false}
                                    axisLine={{ stroke: '#CBD5E1' }}
                                 />
                                 <YAxis
                                    tick={{ fontSize: 10, fill: '#64748B' }}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v) => `${v}h`}
                                 />
                                 <RechartsTooltip
                                    content={({ active, payload, label }) => {
                                       if (!active || !payload || !payload.length) return null;
                                       const dataItem = payload[0]?.payload;
                                       const hours = Number(dataItem?.hours ?? 0);
                                       return (
                                          <div className="bg-white rounded-xl border border-light-gray p-3 shadow-md text-xs space-y-1.5 min-w-[150px] z-50">
                                             <p className="font-bold text-primary border-b border-light-gray/60 pb-1">{label}</p>
                                             <div className="flex items-center justify-between gap-4 text-slate-600">
                                                <span className="flex items-center gap-1.5">
                                                   <span className="w-2 h-2 rounded-full bg-[#003366]" />
                                                   <span>{t('dashboard.usage_label')}:</span>
                                                </span>
                                                <span className="font-semibold text-primary">{hours.toFixed(1)} hours</span>
                                             </div>
                                          </div>
                                       );
                                    }}
                                 />
                                 <RechartsLegend
                                    wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }}
                                    formatter={() => 'Usage Hours'}
                                 />
                                 <Line
                                    type="monotone"
                                    dataKey="hours"
                                    name="Usage Hours"
                                    stroke="#003366"
                                    strokeWidth={2.5}
                                    dot={{ r: 3, fill: '#003366' }}
                                    activeDot={{ r: 4.5 }}
                                    isAnimationActive={true}
                                 />
                              </LineChart>
                           </ResponsiveContainer>
                        </div>
                     </div>

                     {/* Revenue Overview Chart */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-80 lg:flex-1 min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-150">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('dashboard.revenue_overview')}
                           </h2>
                           <div className="flex items-center bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                              <button
                                 onClick={() => setRevenuePeriod('weekly')}
                                 className={`px-2.5 py-1 inline-flex items-center justify-center leading-none rounded-md transition cursor-pointer ${revenuePeriod === 'weekly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('dashboard.weekly')}
                              </button>
                              <button
                                 onClick={() => setRevenuePeriod('monthly')}
                                 className={`px-2.5 py-1 inline-flex items-center justify-center leading-none rounded-md transition cursor-pointer ${revenuePeriod === 'monthly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('dashboard.monthly')}
                              </button>
                           </div>
                        </div>
                        <div className="p-4 flex-1 min-h-0 w-full">
                           <ResponsiveContainer width="100%" height="100%">
                              <LineChart
                                 data={revenueTrendData}
                                 margin={{ top: 10, right: 15, left: -10, bottom: 0 }}
                              >
                                 <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                 <XAxis
                                    dataKey="period"
                                    tick={{ fontSize: 10, fill: '#64748B' }}
                                    tickLine={false}
                                    axisLine={{ stroke: '#CBD5E1' }}
                                 />
                                 <YAxis
                                    tick={{ fontSize: 10, fill: '#64748B' }}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v) => `RM ${v}`}
                                 />
                                 <RechartsTooltip
                                    content={({ active, payload, label }) => {
                                       if (!active || !payload || !payload.length) return null;
                                       const dataItem = payload[0]?.payload;
                                       const credit = Number(dataItem?.credit ?? 0);
                                       const paymentProof = Number(dataItem?.payment_proof ?? 0);
                                       const total = Number(dataItem?.total ?? (credit + paymentProof));
                                       return (
                                          <div className="bg-white rounded-xl border border-light-gray p-3 shadow-md text-xs space-y-1.5 min-w-[170px] z-50">
                                             <p className="font-bold text-primary border-b border-light-gray/60 pb-1">{label}</p>
                                             <div className="flex items-center justify-between gap-4 text-slate-600">
                                                <span className="flex items-center gap-1.5">
                                                   <span className="w-2 h-2 rounded-full bg-[#003366]" />
                                                   <span>{t('common.credit')}:</span>
                                                </span>
                                                <span className="font-semibold text-primary">RM {credit.toFixed(2)}</span>
                                             </div>
                                             <div className="flex items-center justify-between gap-4 text-slate-600">
                                                <span className="flex items-center gap-1.5">
                                                   <span className="w-2 h-2 rounded-full bg-[#f57c00]" />
                                                   <span>{t('booking.common.payment_proof')}:</span>
                                                </span>
                                                <span className="font-semibold text-primary">RM {paymentProof.toFixed(2)}</span>
                                             </div>
                                             <div className="flex items-center justify-between gap-4 font-bold text-primary border-t border-light-gray/60 pt-1.5">
                                                <span>{t('reports.booking.total_revenue')}:</span>
                                                <span>RM {total.toFixed(2)}</span>
                                             </div>
                                          </div>
                                       );
                                    }}
                                 />
                                 <RechartsLegend
                                    wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }}
                                    formatter={(val) =>
                                       val === 'credit' || val === 'Credit'
                                          ? 'Credit'
                                          : val === 'payment_proof' || val === 'Payment Proof'
                                             ? 'Payment Proof'
                                             : val
                                    }
                                 />
                                 <Line
                                    type="monotone"
                                    dataKey="credit"
                                    name="Credit"
                                    stroke="#003366"
                                    strokeWidth={2.5}
                                    dot={{ r: 3, fill: '#003366' }}
                                    activeDot={{ r: 4.5 }}
                                    isAnimationActive={true}
                                 />
                                 <Line
                                    type="monotone"
                                    dataKey="payment_proof"
                                    name="Payment Proof"
                                    stroke="#f57c00"
                                    strokeWidth={2.5}
                                    dot={{ r: 3, fill: '#f57c00' }}
                                    activeDot={{ r: 4.5 }}
                                    isAnimationActive={true}
                                 />
                              </LineChart>
                           </ResponsiveContainer>
                        </div>
                     </div>
                  </div>

                  {/* Right Column: Donut & Bar Charts */}
                  <div className="lg:col-span-5 flex flex-col gap-6 lg:h-full min-h-0">
                     {/* User Type Distribution */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-96 lg:flex-[3] min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-225">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('dashboard.user_type_distribution')}
                           </h2>
                           <div className="flex items-center bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                              <button
                                 onClick={() => setUserPeriod('weekly')}
                                 className={`px-2.5 py-1 inline-flex items-center justify-center leading-none rounded-md transition cursor-pointer ${userPeriod === 'weekly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('dashboard.weekly')}
                              </button>
                              <button
                                 onClick={() => setUserPeriod('monthly')}
                                 className={`px-2.5 py-1 inline-flex items-center justify-center leading-none rounded-md transition cursor-pointer ${userPeriod === 'monthly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('dashboard.monthly')}
                              </button>
                           </div>
                        </div>
                        <div className="p-3.5 flex-1 min-h-0 w-full">
                           {userDistributionData.total === 0 || !userCategoryChartData.some((u) => u.count > 0) ? (
                              <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                                 <Inbox size={32} className="opacity-40 text-primary mb-1" />
                                 <p className="text-xs text-secondary">{t('dashboard.no_data_available')}</p>
                              </div>
                           ) : (
                              <ResponsiveContainer width="100%" height="100%">
                                 <PieChart>
                                    <Pie
                                       data={userCategoryChartData}
                                       cx="36%"
                                       cy="50%"
                                       innerRadius={32}
                                       outerRadius={56}
                                       paddingAngle={2}
                                       dataKey="count"
                                       nameKey="name"
                                       isAnimationActive={false}
                                    >
                                       {userCategoryChartData.map((entry, index) => (
                                          <Cell
                                             key={`user-type-cell-${index}`}
                                             fill={USER_TYPE_COLORS[entry.type] || '#718096'}
                                          />
                                       ))}
                                    </Pie>
                                    <RechartsTooltip
                                       formatter={(val: any, _name: any, item: any) => [
                                          `${val} (${item.payload.percentage}%)`,
                                          item.payload.name,
                                       ]}
                                       contentStyle={{
                                          fontSize: '12px',
                                          borderRadius: '12px',
                                          borderColor: '#e0e0e0',
                                          backgroundColor: '#ffffff',
                                          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                                       }}
                                    />
                                    <RechartsLegend
                                       layout="vertical"
                                       align="right"
                                       verticalAlign="middle"
                                       iconType="circle"
                                       iconSize={8}
                                       wrapperStyle={{
                                          lineHeight: '22px',
                                          overflow: 'visible',
                                          paddingLeft: '0px',
                                          right: '10px',
                                       }}
                                       formatter={(val, entry: any) => {
                                          const item =
                                             userCategoryChartData.find(
                                                (u) => u.name === val || u.type === val,
                                             ) || entry?.payload;
                                          const count = item?.count ?? 0;
                                          const pct = item?.percentage ?? 0;
                                          return (
                                             <span className="inline-flex items-center text-xs ml-1 py-0.5 leading-relaxed">
                                                <span className="w-24 sm:w-28 font-medium text-primary whitespace-nowrap truncate mr-2" title={val}>
                                                   {val}
                                                </span>
                                                <span className="font-bold text-primary tabular-nums text-right min-w-[22px] mr-1.5">
                                                   {count}
                                                </span>
                                                <span className="text-secondary font-normal tabular-nums text-right min-w-[36px]">
                                                   ({pct}%)
                                                </span>
                                             </span>
                                          );
                                       }}
                                    />
                                 </PieChart>
                              </ResponsiveContainer>
                           )}
                        </div>
                     </div>

                     {/* Equipment Health */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-64 lg:flex-[2] min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-75">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('dashboard.equipment_health')}
                           </h2>
                        </div>
                        <div className="p-3 flex-1 min-h-0 w-full">
                           <ResponsiveContainer width="100%" height="100%">
                              <RechartsBarChart
                                 data={equipmentHealthChartData}
                                 margin={{ top: 20, right: 15, left: -20, bottom: 0 }}
                              >
                                 <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                                 <XAxis
                                    dataKey="name"
                                    tick={{ fontSize: 10, fill: '#64748B' }}
                                    tickLine={false}
                                    axisLine={{ stroke: '#CBD5E1' }}
                                 />
                                 <YAxis
                                    allowDecimals={false}
                                    tick={{ fontSize: 10, fill: '#64748B' }}
                                    tickLine={false}
                                    axisLine={false}
                                 />
                                 <RechartsTooltip
                                    formatter={(value: any, _name: any, item: any) => [
                                       `${value}`,
                                       item.payload.name,
                                    ]}
                                    contentStyle={{
                                       backgroundColor: '#ffffff',
                                       borderRadius: '12px',
                                       border: '1px solid #E2E8F0',
                                       fontSize: '11px',
                                       boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                                    }}
                                 />
                                 <Bar
                                    dataKey="count"
                                    name="Equipment"
                                    isAnimationActive={false}
                                    maxBarSize={45}
                                    radius={[4, 4, 0, 0]}
                                 >
                                    {equipmentHealthChartData.map((entry, index) => (
                                       <Cell key={`health-cell-${index}`} fill={entry.fill} />
                                    ))}
                                    <LabelList
                                       position="top"
                                       offset={6}
                                       fill="#003366"
                                       fontSize={10}
                                       fontWeight={600}
                                       style={{ fontSize: '10px', fontWeight: 600, fill: '#003366' }}
                                       formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                                    />
                                 </Bar>
                              </RechartsBarChart>
                           </ResponsiveContainer>
                        </div>
                     </div>
                  </div>
               </div>
            )}
         </div>
      );
   }

   const now = currentTime;

   // 1. Upcoming session calculations
   const upcoming = bookings
      .filter((b) => b.status === 'APPROVED' && new Date(b.end_time) > now)
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
   const nextSession = upcoming[0];

   // 2. Recent Bookings calculations
   const recentTransactions = [...bookings]
      .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime())
      .slice(0, 3);

   // 3. Frequently Booked Equipment calculations
   const bookingCounts: Record<string, number> = {};
   bookings.forEach((b) => {
      if (b.equipment_id) {
         bookingCounts[b.equipment_id] = (bookingCounts[b.equipment_id] || 0) + 1;
      }
   });

   const sortedEquipments = [...equipments]
      .sort((a, b) => {
         const countA = bookingCounts[a.equipment_id] || 0;
         const countB = bookingCounts[b.equipment_id] || 0;
         if (countB !== countA) {
            return countB - countA;
         }
         return a.equipment_name.localeCompare(b.equipment_name);
      })
      .slice(0, 3);

   const getStatusBadgeStyle = (status: string) => {
      switch (status) {
         case 'APPROVED':
            return 'bg-light-green text-green border-green/20';
         case 'COMPLETED':
            return 'bg-light-teal text-teal border-teal/20';
         case 'REJECTED':
            return 'bg-light-red text-red border-red/20';
         case 'CANCELLED':
            return 'bg-light-orange text-orange border-orange/20';
         case 'NO_SHOW':
            return 'bg-light-indigo text-indigo border-indigo/20';
         case 'EXPIRED':
            return 'bg-brown/20 text-brown border-brown/20';
         case 'PENDING':
         default:
            return 'bg-light-yellow text-yellow border-yellow/20';
      }
   };

   return (
      <div className="flex flex-col gap-6">
         {/* Welcome Header Banner */}
         <div className="bg-gradient-to-r from-primary to-selected py-8 px-10 rounded-2xl shadow-sm border border-primary text-white flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-64 h-64 bg-white/5 rounded-full blur-2xl pointer-events-none" />
            <div className="space-y-2 relative z-10">
               <h1 className="text-4xl font-extrabold text-yellow tracking-tight leading-none">
                  {welcomeText}
               </h1>
               <p className="text-white font-medium">{t('dashboard.message')}</p>
            </div>

            {showCredits && credits && (
               <Link
                  to="/credit-overview"
                  className="bg-white/10 hover:bg-white/15 border border-white/20 rounded-2xl p-5 flex flex-col items-start transition-all active:scale-95 duration-200 relative z-10 shrink-0 group hover:shadow-lg"
               >
                  <span className="text-xs text-white font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1">
                     <CreditCard size={14} /> {t('credit.common.available_credit')}
                  </span>
                  <div className="flex items-baseline gap-1">
                     <span className="text-3xl font-black text-yellow">
                        RM {Number(credits.available_credit !== undefined ? credits.available_credit : credits.remaining_credit).toFixed(2)}
                     </span>
                     <ArrowUpRight
                        size={16}
                        className="text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                     />
                  </div>
                  {credits.is_expired ? (
                     <span className="text-xs text-slate-300 font-medium mt-1">
                        {t('credit.common.amount_expired', 'RM {{amount}} expired', { amount: Number(credits.expired_amount || 0).toFixed(2) })}
                     </span>
                  ) : Number(credits.pending_hold) > 0 ? (
                     <span className="text-xs text-slate-300 font-medium mt-1">
                        {t('credit.common.amount_on_hold', 'RM {{amount}} on hold', { amount: Number(credits.pending_hold).toFixed(2) })}
                     </span>
                  ) : null}
               </Link>
            )}
         </div>

         {loading ? (
            <div className="flex h-96 items-center justify-center rounded-2xl bg-white shadow-sm border border-light-gray">
               <div className="h-10 w-10 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
            </div>
         ) : error ? (
            <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />
         ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
               {/* Left Column: Upcoming Booking + Recent Transactions */}
               <div className="flex flex-col gap-6">
                  {/* Card 1: Upcoming Session */}
                  <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-auto sm:h-60 hover:shadow-md transition duration-200">
                     <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center gap-2">
                        <Calendar size={18} className="text-primary" />
                        <h2 className="text-sm font-bold text-primary">
                           {t('dashboard.upcoming_session')}
                        </h2>
                     </div>

                     <div className="p-6 flex-1 flex flex-col justify-between">
                        {nextSession ? (
                           <div className="flex flex-col sm:flex-row justify-between items-start gap-4 h-full">
                              <div className="space-y-3">
                                 <div>
                                    <h3 className="text-lg font-bold text-primary leading-snug">
                                       {nextSession.equipment?.equipment_name}
                                    </h3>
                                    <p className="text-sm text-secondary font-medium mt-0.5">
                                       {nextSession.equipment?.lab?.lab_name}
                                    </p>
                                 </div>

                                 <div className="flex flex-col gap-1.5 text-sm text-primary font-semibold">
                                    <div className="flex items-center gap-2">
                                       <Calendar size={14} className="text-secondary shrink-0" />
                                       <span>{formatDate(nextSession.start_time)}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                       <Clock size={14} className="text-secondary shrink-0" />
                                       <span>
                                          {new Date(nextSession.start_time).toLocaleTimeString(
                                             'en-US',
                                             {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                hour12: true,
                                             }
                                          )}{' '}
                                          -{' '}
                                          {new Date(nextSession.end_time).toLocaleTimeString(
                                             'en-US',
                                             {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                hour12: true,
                                             }
                                          )}
                                       </span>
                                    </div>
                                 </div>
                              </div>

                              <div className="flex sm:flex-col items-end justify-between sm:justify-center h-auto sm:h-full w-full sm:w-auto gap-4 shrink-0 border-t sm:border-t-0 pt-4 sm:pt-0">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-3 py-1.5 leading-none rounded-full text-xs border whitespace-nowrap ${getStatusBadgeStyle(
                                       nextSession.status
                                    )}`}
                                 >
                                    {t('common.status_' + nextSession.status.toLowerCase(), nextSession.status)}
                                 </span>

                                 <div className="text-right">
                                    <span className="text-sm font-extrabold text-selected">
                                       {getRelativeTimeString(nextSession.start_time, nextSession.end_time)}
                                    </span>
                                 </div>
                              </div>
                           </div>
                        ) : (
                           <div className="flex flex-col items-center justify-center text-center h-full gap-3 py-2">
                              <Calendar size={36} className="text-secondary opacity-40 animate-pulse" />
                              <div>
                                 <p className="text-sm font-bold text-secondary">
                                    {t('dashboard.no_upcoming_sessions')}
                                 </p>
                              </div>
                              <button
                                 onClick={() => navigate('/book-equipment')}
                                 className="mt-1 px-4 py-2 bg-primary hover:bg-selected text-white text-xs font-bold rounded-lg cursor-pointer transition active:scale-95 flex items-center gap-1.5 shadow-sm"
                              >
                                 {t('booking.common.book_now')} <ArrowRight size={12} />
                              </button>
                           </div>
                        )}
                     </div>
                  </div>

                  {/* Card 2: Recent Bookings */}
                  <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-80 hover:shadow-md transition duration-200">
                     <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between">
                        <div className="flex items-center gap-2">
                           <History size={18} className="text-primary" />
                           <h2 className="text-sm font-bold text-primary">{t('dashboard.recent_bookings')}</h2>
                        </div>
                        <Link
                           to="/my-bookings"
                           className="text-xs text-primary font-bold hover:text-selected transition flex items-center gap-0.5 active:scale-95"
                        >
                           {t('dashboard.view_all_bookings')} <ChevronRight size={14} />
                        </Link>
                     </div>

                     <div className="p-4 flex-1 flex flex-col">
                        {recentTransactions.length > 0 ? (
                           <div className="divide-y divide-light-gray flex-1 flex flex-col">
                              {recentTransactions.map((tx) => {
                                 const isCredit = tx.booking_method === 'CREDIT';
                                 return (
                                    <div
                                       key={tx.booking_id}
                                       className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 group px-1 rounded-lg transition"
                                    >
                                       <div className="min-w-0 space-y-1 flex-1">
                                          <h4 className="text-sm font-bold text-primary leading-tight truncate group-hover:text-selected transition-colors">
                                             {tx.equipment?.equipment_name}
                                          </h4>
                                          <div className="flex items-center gap-2 text-xs text-secondary font-semibold">
                                             <span>{t('dashboard.submitted_on', { date: formatDate(tx.submitted_at) })}</span>
                                             <span className="text-secondary">•</span>
                                             <span>{t('dashboard.scheduled_for', { date: formatDate(tx.start_time) })}</span>
                                          </div>
                                          <div className="flex items-center gap-1 text-[10px] font-bold text-secondary bg-field w-fit px-1.5 py-0.5 rounded border border-light-gray">
                                             <CircleDollarSign
                                                size={10}
                                                className="text-secondary shrink-0"
                                             />
                                             {isCredit ? t('common.credit') : t('booking.common.payment_proof')}
                                          </div>
                                       </div>

                                       <div className="flex flex-col items-end gap-1.5 shrink-0">
                                          <span className="text-sm font-extrabold text-primary">
                                             RM {Number(tx.cost).toFixed(2)}
                                          </span>
                                          <span
                                             className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-xs border whitespace-nowrap ${getStatusBadgeStyle(
                                                tx.status
                                             )}`}
                                          >
                                             {t('common.status_' + tx.status.toLowerCase(), tx.status)}
                                          </span>
                                       </div>
                                    </div>
                                 );
                              })}
                           </div>
                        ) : (
                           <div className="flex flex-col items-center justify-center text-center h-full gap-3 py-6 text-secondary">
                              <History size={36} className="text-secondary opacity-40" />
                              <div>
                                 <p className="text-sm font-bold text-secondary">
                                    {t('dashboard.no_recent_bookings')}
                                 </p>
                              </div>
                              <button
                                 onClick={() => navigate('/book-equipment')}
                                 className="mt-1 px-4 py-2 bg-primary hover:bg-selected text-white text-xs font-bold rounded-lg cursor-pointer transition active:scale-95 flex items-center gap-1.5 shadow-sm"
                              >
                                 {t('booking.common.book_now')} <ArrowRight size={12} />
                              </button>
                           </div>
                        )}
                     </div>
                  </div>
               </div>

               {/* Right Column: Card 3: Frequently Booked Equipment */}
               <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-full hover:shadow-md transition duration-200">
                  <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between">
                     <div className="flex items-center gap-2">
                        <TrendingUp size={18} className="text-primary" />
                        <h2 className="text-sm font-bold text-primary">
                           {t('dashboard.most_frequently_booked')}
                        </h2>
                     </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col">
                     {sortedEquipments.length > 0 ? (
                        <div className="divide-y divide-light-gray flex-1 flex flex-col">
                           {sortedEquipments.map((eq) => {
                              const count = bookingCounts[eq.equipment_id] || 0;
                              return (
                                 <div
                                    key={eq.equipment_id}
                                    className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-6 hover:bg-slate-50/50 rounded-xl px-2 transition group flex-1"
                                 >
                                    <div
                                       className="flex items-center gap-4 min-w-0 flex-1 cursor-pointer"
                                       onClick={() => navigate('/book-equipment', { state: { equipmentId: eq.equipment_id } })}
                                    >
                                       {eq.image_url ? (
                                          <img
                                             src={resolveAssetUrl(eq.image_url)}
                                             alt={eq.equipment_name}
                                             className="w-30 h-25 object-cover rounded-lg border border-light-gray bg-white shrink-0 shadow-sm transition-transform duration-200 group-hover:scale-105"
                                          />
                                       ) : (
                                          <div className="w-30 h-25 bg-slate-100 flex items-center justify-center rounded-lg border border-light-gray text-secondary shrink-0">
                                             <Sparkles size={24} className="text-secondary/50" />
                                          </div>
                                       )}
                                       <div className="min-w-0 space-y-1.5">
                                          <h4 className="text-base font-bold text-primary truncate group-hover:text-selected transition-colors">
                                             {eq.equipment_name}
                                          </h4>
                                          <p className="text-xs text-secondary font-semibold truncate">
                                             {eq.lab_name}
                                          </p>
                                          {count > 0 && (
                                                   <div>
                                                      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary">
                                                         {count === 1
                                                            ? t('dashboard.booked_time_one')
                                                      : t('dashboard.booked_times', {count})}
                                             </span>
                                          </div>
                                          )}
                                       </div>
                                    </div>

                                    <div className="flex items-center shrink-0">
                                       <button
                                          onClick={() => navigate('/book-equipment', { state: { equipmentId: eq.equipment_id } })}
                                          className="px-3.5 py-2 rounded-lg bg-primary hover:bg-selected text-white text-sm font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm"
                                       >
                                          {t('booking.common.book_again')} <ArrowRight size={12} />
                                       </button>
                                    </div>
                                 </div>
                              );
                           })}
                        </div>
                     ) : (
                        <div className="flex flex-col items-center justify-center text-center h-full gap-3 py-12 text-secondary">
                           <Sparkles size={48} className="opacity-30" />
                           <p className="text-sm font-semibold">{t('dashboard.no_popular_equipment')}</p>
                        </div>
                     )}
                  </div>
               </div>
            </div>
         )}
      </div>
   );
};

export default Dashboard;
