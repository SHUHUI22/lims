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
import { formatDate } from '../utils/dateUtils';
import {
   Calendar,
   Clock,
   History,
   ShieldAlert,
   TrendingUp,
   ArrowRight,
   Sparkles,
   CheckCircle,
   XCircle,
   AlertCircle,
   CircleDollarSign,
   CreditCard,
   ArrowUpRight,
   ChevronRight,
   MapPin,
} from 'lucide-react';

const ADMIN_ROLES: AuthRole[] = ['LAB_ADMIN', 'PTJ_ADMIN', 'SUPER_ADMIN'];

// SVG Line Chart Component for Admin Dashboard
const AdminLineChart = ({
   data,
   labels,
   isCurrency = false,
   t,
}: {
   data: number[];
   labels: string[];
   isCurrency?: boolean;
   t: any;
}) => {
   const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
   const numericData = (data || []).map(Number);
   const maxVal = Math.max(...numericData, 10);
   const width = 500;
   const height = 150;
   const padding = 20;

   const denom = numericData.length > 1 ? numericData.length - 1 : 1;
   const points = numericData.map((val, idx) => {
      const x = padding + (idx / denom) * (width - padding * 2);
      const y = height - padding - (val / maxVal) * (height - padding * 2);
      return { x, y, val, label: labels[idx] };
   });

   const pathD = points.reduce((acc, p, idx) => {
      return idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
   }, '');

   const gridLinesCount = 3;
   const gridLines = [];
   for (let i = 0; i <= gridLinesCount; i++) {
      const y = padding + (i / gridLinesCount) * (height - padding * 2);
      gridLines.push(y);
   }

   return (
      <div key={labels.join('-') + '-' + numericData.join('-')} className="relative w-full h-full flex flex-col justify-between">
         <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
            {gridLines.map((y, i) => (
               <line
                  key={i}
                  x1={padding}
                  y1={y}
                  x2={width - padding}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray="4 4"
               />
            ))}

            {pathD && (
               <>
                  <path
                     d={pathD}
                     fill="none"
                     stroke="var(--color-yellow)"
                     strokeWidth="3"
                     strokeLinecap="round"
                     strokeLinejoin="round"
                     className="animate-line-draw"
                  />
                  <path
                     d={`${pathD} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`}
                     fill="url(#goldGradient)"
                     className="animate-area-fade"
                  />
               </>
            )}

            <defs>
               <linearGradient id="goldGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-yellow)" stopOpacity="1" />
                  <stop offset="100%" stopColor="var(--color-yellow)" stopOpacity="0" />
               </linearGradient>
            </defs>

            {points.map((p, idx) => (
               <g key={idx}>
                  <circle
                     cx={p.x}
                     cy={p.y}
                     r="8"
                     fill="transparent"
                     className="cursor-pointer"
                     onMouseEnter={() => setHoveredIndex(idx)}
                     onMouseLeave={() => setHoveredIndex(null)}
                  />
                  <circle
                     cx={p.x}
                     cy={p.y}
                     r="4"
                     fill={hoveredIndex === idx ? 'var(--color-primary)' : 'var(--color-yellow)'}
                     stroke="white"
                     strokeWidth="1.5"
                     className="transition-colors duration-150 pointer-events-none animate-point-scale"
                     style={{
                        transformOrigin: `${p.x}px ${p.y}px`,
                        animationDelay: `${idx * 80}ms`,
                        animationFillMode: 'both',
                     }}
                  />
               </g>
            ))}
         </svg>

         {hoveredIndex !== null && points[hoveredIndex] && (
            <div
               className="absolute bg-primary text-white text-xs font-bold px-2 py-1 rounded shadow pointer-events-none z-10 transition-all duration-75"
               style={{
                  left: `${(points[hoveredIndex].x / width) * 100}%`,
                  top: `${(points[hoveredIndex].y / height) * 100 - 25}%`,
                  transform: 'translateX(-50%)',
               }}
            >
               {isCurrency ? `RM ${points[hoveredIndex].val.toFixed(2)}` : points[hoveredIndex].val}
            </div>
         )}

         <div className="flex justify-between px-5 text-[10px] font-bold text-secondary mt-1">
            {labels.map((lbl, idx) => (
               <span key={idx} className="w-8 text-center truncate">
                  {t(lbl.toLowerCase())}
               </span>
            ))}
         </div>
      </div>
   );
};

// SVG Donut Chart Component for Admin Dashboard
const DonutChart = ({
   breakdown,
   total,
   t,
}: {
   breakdown: {
      undergraduate: number;
      postgraduateCoursework: number;
      postgraduateResearch: number;
      staff: number;
      external: number;
   };
   total: number;
   t: any;
}) => {
   const radius = 48;
   const strokeWidth = 10;
   const circumference = 2 * Math.PI * radius; // ~301.59
   const center = 60;
   const viewBoxSize = 120;

   const [animated, setAnimated] = useState(false);
   const [hoveredItem, setHoveredItem] = useState<{ label: string; value: number } | null>(null);
   const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

   useEffect(() => {
      setAnimated(false);
      const timer = setTimeout(() => setAnimated(true), 50);
      return () => clearTimeout(timer);
   }, [
      breakdown?.undergraduate,
      breakdown?.postgraduateCoursework,
      breakdown?.postgraduateResearch,
      breakdown?.staff,
      breakdown?.external,
      total,
   ]);

   const dataItems = [
      { label: 'undergraduate', value: breakdown?.undergraduate ?? 0, color: 'var(--color-light-green)' },
      {
         label: 'postgraduate_coursework',
         value: breakdown?.postgraduateCoursework ?? 0,
         color: 'var(--color-orange)',
      },
      {
         label: 'postgraduate_research',
         value: breakdown?.postgraduateResearch ?? 0,
         color: 'var(--color-yellow)',
      },
      { label: 'staff', value: breakdown?.staff ?? 0, color: 'var(--color-purple)' },
      { label: 'external_user', value: breakdown?.external ?? 0, color: 'var(--color-indigo)' },
   ];

   let accumulatedPercentage = 0;

   return (
      <div className="flex flex-col items-center justify-center">
         <div className="relative w-40 h-40 flex items-center justify-center mt-2 shrink-0">
            <svg
               viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
               className="w-full h-full overflow-visible animate-donut"
            >
               <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke="#e2e8f0"
                  strokeWidth={strokeWidth}
               />
               {total === 0 && (
                  <circle
                     cx={center}
                     cy={center}
                     r={radius}
                     fill="transparent"
                     stroke="#f1f5f9"
                     strokeWidth={strokeWidth}
                  />
               )}
               {total > 0 &&
                  dataItems
                     .filter((item) => item.value > 0)
                     .map((item, idx) => {
                        const percentage = item.value / total;
                        const strokeLength = animated ? (percentage * circumference) : 0;
                        const strokeOffset = -accumulatedPercentage * circumference;
                        accumulatedPercentage += percentage;
                        const isHovered = hoveredItem?.label === item.label;

                        return (
                           <circle
                              key={idx}
                              cx={center}
                              cy={center}
                              r={radius}
                              fill="transparent"
                              stroke={item.color}
                              strokeWidth={isHovered ? strokeWidth + 2.5 : strokeWidth}
                              strokeLinecap="round"
                              strokeDasharray={`${strokeLength} ${circumference}`}
                              strokeDashoffset={strokeOffset}
                              transform={`rotate(-90 ${center} ${center})`}
                              onMouseEnter={() => setHoveredItem({ label: item.label, value: item.value })}
                              onMouseMove={(e) => {
                                 const svg = e.currentTarget.ownerSVGElement;
                                 if (svg) {
                                    const rect = svg.getBoundingClientRect();
                                    setTooltipPos({
                                       x: e.clientX - rect.left,
                                       y: e.clientY - rect.top,
                                    });
                                 }
                              }}
                              onMouseLeave={() => {
                                 setHoveredItem(null);
                                 setTooltipPos(null);
                              }}
                              className="transition-all duration-200 ease-out cursor-pointer"
                              style={{
                                 transition: 'stroke-width 0.15s ease-in-out',
                              }}
                           />
                        );
                     })}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center animate-[fadeIn_0.5s_ease-out_0.3s_both] pointer-events-none">
               <span className="text-[10px] font-bold text-secondary leading-none uppercase tracking-wider">
                  {t('total_users')}
               </span>
               <span className="text-2xl font-black text-primary mt-1 leading-none">{total}</span>
            </div>

            {hoveredItem !== null && tooltipPos !== null && (
               <div
                  className="absolute bg-primary text-white text-xs font-bold px-2.5 py-1 rounded shadow-lg pointer-events-none z-10 transition-all duration-75 whitespace-nowrap"
                  style={{
                     left: `${tooltipPos.x}px`,
                     top: `${tooltipPos.y - 30}px`,
                     transform: 'translateX(-50%)',
                  }}
               >
                  {t(hoveredItem.label)}: {hoveredItem.value}
               </div>
            )}
         </div>
      </div>
   );
};

// SVG Bar Chart Component for Admin Dashboard
const BarChart = ({
   data,
   t,
}: {
   data: { active: number; maintenance: number; calibration: number; breakdown: number };
   t: any;
}) => {
   const activeVal = Number(data?.active ?? 0);
   const maintenanceVal = Number(data?.maintenance ?? 0);
   const calibrationVal = Number(data?.calibration ?? 0);
   const breakdownVal = Number(data?.breakdown ?? 0);

   const maxVal = Math.max(activeVal, maintenanceVal, calibrationVal, breakdownVal, 5);
   const width = 300;
   const height = 110;
   const padding = 15;

   const items = [
      { label: 'active', value: activeVal, color: 'var(--color-light-green)' },
      { label: 'maintenance', value: maintenanceVal, color: 'var(--color-yellow)' },
      { label: 'calibration', value: calibrationVal, color: 'var(--color-orange)' },
      { label: 'breakdown', value: breakdownVal, color: 'var(--color-red)' },
   ];

   return (
      <div key={`${activeVal}-${maintenanceVal}-${calibrationVal}-${breakdownVal}`} className="relative w-full h-full flex flex-col justify-between">
         <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
            <line
               x1={padding}
               y1={height - padding}
               x2={width - padding}
               y2={height - padding}
               stroke="#cbd5e1"
               strokeWidth="1.5"
            />

            {items.map((item, idx) => {
               const barWidth = 35;
               const gap = (width - padding * 2 - barWidth * 4) / 3;
               const x = padding + idx * (barWidth + gap);

               const barHeight = (item.value / maxVal) * (height - padding - 10);
               const y = height - padding - barHeight;

               return (
                  <g key={idx} className="group">
                     <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={Math.max(barHeight, 3)}
                        fill={item.color}
                        rx="4"
                        className="transition-all duration-500 ease-out cursor-pointer hover:brightness-95 animate-bar-grow"
                        style={{
                           animationDelay: `${idx * 100}ms`,
                           animationFillMode: 'both',
                        }}
                     />
                     <text
                        x={x + barWidth / 2}
                        y={y - 4}
                        textAnchor="middle"
                        className="text-[9px] font-bold opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                        fill="var(--color-primary)"
                     >
                        {item.value}
                     </text>
                     <text
                        x={x + barWidth / 2}
                        y={height - 2}
                        textAnchor="middle"
                        className="text-[8px] font-bold capitalize"
                        fill="var(--color-secondary)"
                     >
                        {t(item.label)}
                     </text>
                  </g>
               );
            })}
         </svg>
      </div>
   );
};

const Dashboard = () => {
   const { t } = useTranslation();
   const navigate = useNavigate();
   const user = getUser();
   const displayName = user?.full_name?.trim();
   const welcomeText = displayName
      ? t('welcome_message', { name: displayName })
      : t('welcome_back');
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
   const [error, setError] = useState('');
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
   const [revenueType, setRevenueType] = useState<'credit' | 'revenue'>('credit');
   const [userPeriod, setUserPeriod] = useState<'weekly' | 'monthly'>('monthly');

   useEffect(() => {
      const fetchData = async () => {
         setLoading(true);
         setError('');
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
            setError(t('unable_to_load_equipment'));
         } finally {
            setLoading(false);
         }
      };
      fetchData();
   }, [isAdmin, showCredits, selectedLab]);

   const getRelativeTimeString = (targetDateStr: string, endDateStr?: string) => {
      const targetDate = new Date(targetDateStr);
      const now = new Date();

      if (endDateStr) {
         const endDate = new Date(endDateStr);
         if (now >= targetDate && now <= endDate) {
            return t('ongoing');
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
         return t('starts_in_days', { count: diffDays });
      } else if (diffDays === 1) {
         return t('starts_tomorrow');
      } else {
         const diffMs = targetDate.getTime() - now.getTime();
         const diffMins = Math.floor(diffMs / (1000 * 60));
         const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

         if (diffHours >= 1) {
            return t('starts_in_hours', { count: diffHours });
         } else if (diffMins >= 1) {
            return t('starts_in_mins', { count: diffMins });
         } else {
            return t('starts_today');
         }
      }
   };

   if (isAdmin) {
      if (user?.role === 'PTJ_ADMIN') {
         return (
            <div className="flex flex-col h-auto lg:h-[calc(100vh-110px)] min-h-0 gap-6">
               {/* Welcome Header Banner */}
               <div className="bg-gradient-to-r from-primary to-selected py-8 px-10 rounded-2xl shadow-sm border border-primary text-white flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden chart-fade-in">
                  <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-64 h-64 bg-white/5 rounded-full blur-2xl pointer-events-none" />
                  <div className="space-y-2 relative z-10">
                     <h1 className="text-4xl font-extrabold text-yellow tracking-tight leading-none font-sans">
                        {welcomeText}
                     </h1>
                     <p className="text-white font-medium">{t('dashboard_message')}</p>
                  </div>
               </div>

               {/* Grid with 4 empty cards */}
               <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Column: 2 Line Charts (Empty) */}
                  <div className="lg:col-span-7 flex flex-col gap-6 lg:h-full min-h-0">
                     {/* Equipment Usage Chart (Empty) */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-80 lg:flex-1 min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-150">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('laboratory_equipment_usage')}
                           </h2>
                        </div>
                        <div className="p-6 flex-1 min-h-0 flex items-center justify-center text-secondary font-bold text-sm">
                           {t('no_data_available')}
                        </div>
                     </div>

                     {/* Financial Overview Chart (Empty) */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-80 lg:flex-1 min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-150">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('financial_overview')}
                           </h2>
                        </div>
                        <div className="p-6 flex-1 min-h-0 flex items-center justify-center text-secondary font-bold text-sm">
                           {t('no_data_available')}
                        </div>
                     </div>
                  </div>

                  {/* Right Column: Donut & Bar Charts (Empty) */}
                  <div className="lg:col-span-5 flex flex-col gap-6 lg:h-full min-h-0">
                     {/* User Type Distribution (Empty) */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-96 lg:flex-[3] min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-225">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('user_type_distribution')}
                           </h2>
                        </div>
                        <div className="p-6 flex-1 min-h-0 flex items-center justify-center text-secondary font-bold text-sm">
                           {t('no_data_available')}
                        </div>
                     </div>

                     {/* Equipment Health (Empty) */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-64 lg:flex-[2] min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-75">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('equipment_health')}
                           </h2>
                        </div>
                        <div className="p-6 flex-1 min-h-0 flex items-center justify-center text-secondary font-bold text-sm">
                           {t('no_data_available')}
                        </div>
                     </div>
                  </div>
               </div>
            </div>
         );
      }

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
      const revenueData =
         revenuePeriod === 'weekly'
            ? stats.charts.revenueGeneration?.weekly?.[revenueType] || { labels: [], data: [] }
            : stats.charts.revenueGeneration?.monthly?.[revenueType] || { labels: [], data: [] };
      const userDistributionData =
         userPeriod === 'weekly'
            ? stats.charts.userTypeDistribution.weekly
            : stats.charts.userTypeDistribution.monthly;

      return (
         <div className="flex flex-col h-auto lg:h-[calc(100vh-110px)] min-h-0 gap-6">
            {/* Header / Filter Row */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 shrink-0">
               {/* Left: Lab selector or title */}
               <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-light-gray flex items-center justify-center text-primary shrink-0 border border-light-gray shadow-sm">
                     <MapPin size={20} className="text-primary" />
                  </div>
                  <div>
                     {user?.role === 'SUPER_ADMIN' ? (
                        <div className="relative">
                           <select
                              value={selectedLab}
                              onChange={(e) => setSelectedLab(e.target.value)}
                              className="bg-white border border-light-gray rounded-xl px-4 py-2 pr-10 font-extrabold text-primary focus:outline-none focus:border-primary cursor-pointer shadow-sm appearance-none text-base"
                           >
                              <option value="ALL">{t('all_lab')}</option>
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
                              {stats.metrics.labName || t('central_facility')}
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
                     <span className="text-xs font-bold text-secondary uppercase tracking-wider mb-1">
                        {isGlobalView ? t('total_labs') : t('pending_booking_application')}
                     </span>
                     <span className="text-xl font-black text-primary leading-none">
                        {isGlobalView ? stats.metrics.totalLabs : stats.metrics.pendingBookings}
                     </span>
                  </div>
                  <div className="bg-white px-6 py-3 rounded-2xl border border-light-gray shadow-sm text-center flex flex-col items-center justify-center flex-1 md:flex-initial md:min-w-[180px]">
                     <span className="text-xs font-bold text-secondary uppercase tracking-wider mb-1">
                        {isGlobalView
                           ? t('pending_credit_application')
                           : t('pending_result_upload')}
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
                              {t('laboratory_equipment_usage')}
                           </h2>
                           <div className="flex items-center gap-3">
                              <div className="flex bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                                 <button
                                    onClick={() => setUsagePeriod('weekly')}
                                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${usagePeriod === 'weekly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                                 >
                                    {t('weekly')}
                                 </button>
                                 <button
                                    onClick={() => setUsagePeriod('monthly')}
                                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${usagePeriod === 'monthly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                                 >
                                    {t('monthly')}
                                 </button>
                              </div>
                              <button
                                 onClick={() => navigate('/booking-applications')}
                                 className="w-7 h-7 rounded-lg bg-primary hover:bg-selected text-white flex items-center justify-center transition active:scale-95 shadow-sm cursor-pointer"
                              >
                                 <ArrowRight size={14} />
                              </button>
                           </div>
                        </div>
                        <div className="p-6 flex-1 min-h-0">
                           <AdminLineChart
                              key={`${usagePeriod}-${selectedLab}`}
                              data={usageData.data}
                              labels={usageData.labels}
                              t={t}
                           />
                        </div>
                     </div>

                     {/* Financial Overview Chart */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-80 lg:flex-1 min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-150">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('financial_overview')}
                           </h2>
                           <div className="flex items-center gap-3">
                              {/* Credit / Revenue Toggle */}
                              <div className="flex bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                                 <button
                                    onClick={() => setRevenueType('credit')}
                                    className={`px-2.5 py-1 rounded-md transition cursor-pointer uppercase tracking-wide ${revenueType === 'credit' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                                 >
                                    {t('credit')}
                                 </button>
                                 <button
                                    onClick={() => setRevenueType('revenue')}
                                    className={`px-2.5 py-1 rounded-md transition cursor-pointer uppercase tracking-wide ${revenueType === 'revenue' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                                 >
                                    {t('revenue')}
                                 </button>
                              </div>

                              {/* Weekly / Monthly Toggle */}
                              <div className="flex bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                                 <button
                                    onClick={() => setRevenuePeriod('weekly')}
                                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${revenuePeriod === 'weekly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                                 >
                                    {t('weekly')}
                                 </button>
                                 <button
                                    onClick={() => setRevenuePeriod('monthly')}
                                    className={`px-2.5 py-1 rounded-md transition cursor-pointer ${revenuePeriod === 'monthly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                                 >
                                    {t('monthly')}
                                 </button>
                              </div>
                              <button
                                 onClick={() => navigate('/credit-applications')}
                                 className="w-7 h-7 rounded-lg bg-primary hover:bg-selected text-white flex items-center justify-center transition active:scale-95 shadow-sm cursor-pointer"
                              >
                                 <ArrowRight size={14} />
                              </button>
                           </div>
                        </div>
                        <div className="p-6 flex-1 min-h-0">
                           <AdminLineChart
                              key={`${revenueType}-${revenuePeriod}`}
                              data={revenueData.data}
                              labels={revenueData.labels}
                              isCurrency={true}
                              t={t}
                           />
                        </div>
                     </div>
                  </div>

                  {/* Right Column: Donut & Bar Charts */}
                  <div className="lg:col-span-5 flex flex-col gap-6 lg:h-full min-h-0">
                     {/* User Type Distribution */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-96 lg:flex-[3] min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-225">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('user_type_distribution')}
                           </h2>
                           <div className="flex bg-light-indigo p-0.5 rounded-lg border border-light-gray text-xs font-bold">
                              <button
                                 onClick={() => setUserPeriod('weekly')}
                                 className={`px-2.5 py-1 rounded-md transition cursor-pointer ${userPeriod === 'weekly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('weekly')}
                              </button>
                              <button
                                 onClick={() => setUserPeriod('monthly')}
                                 className={`px-2.5 py-1 rounded-md transition cursor-pointer ${userPeriod === 'monthly' ? 'bg-white text-primary shadow-sm' : 'text-secondary hover:text-primary'}`}
                              >
                                 {t('monthly')}
                              </button>
                           </div>
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col items-center justify-start gap-1 min-h-0 overflow-hidden">
                           <DonutChart
                              key={`${userPeriod}-${selectedLab}`}
                              breakdown={userDistributionData.breakdown}
                              total={userDistributionData.total}
                              t={t}
                           />

                           {/* Legend */}
                           <div className="flex w-full flex-col gap-1.5 px-6 text-sm font-bold text-secondary mt-0.5">
                              <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-full shrink-0 bg-light-green" />
                                    <span>{t('undergraduate')}</span>
                                 </div>
                                 <span className="text-secondary font-extrabold text-sm">
                                    {userDistributionData.breakdown?.undergraduate ?? 0}
                                 </span>
                              </div>
                              <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-full shrink-0 bg-orange" />
                                    <span>{t('postgraduate_coursework')}</span>
                                 </div>
                                 <span className="text-secondary font-extrabold text-sm">
                                    {userDistributionData.breakdown?.postgraduateCoursework ?? 0}
                                 </span>
                              </div>
                              <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-full shrink-0 bg-yellow" />
                                    <span>{t('postgraduate_research')}</span>
                                 </div>
                                 <span className="text-secondary font-extrabold text-sm">
                                    {userDistributionData.breakdown?.postgraduateResearch ?? 0}
                                 </span>
                              </div>
                              <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-full shrink-0 bg-purple border border-light-gray" />
                                    <span>{t('staff')}</span>
                                 </div>
                                 <span className="text-secondary font-extrabold text-sm">
                                    {userDistributionData.breakdown?.staff ?? 0}
                                 </span>
                              </div>
                              <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-2">
                                    <span className="w-3 h-3 rounded-full shrink-0 bg-indigo" />
                                    <span>{t('external_user')}</span>
                                 </div>
                                 <span className="text-secondary font-extrabold text-sm">
                                    {userDistributionData.breakdown?.external ?? 0}
                                 </span>
                              </div>
                           </div>
                        </div>
                     </div>

                     {/* Equipment Health */}
                     <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-64 lg:flex-[2] min-h-0 hover:shadow-md transition duration-200 chart-fade-in delay-75">
                        <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center justify-between shrink-0">
                           <h2 className="text-sm font-extrabold text-primary">
                              {t('equipment_health')}
                           </h2>
                           <button
                              onClick={() => navigate('/equipment-management')}
                              className="w-7 h-7 rounded-lg bg-primary hover:bg-selected text-white flex items-center justify-center transition active:scale-95 shadow-sm cursor-pointer"
                           >
                              <ArrowRight size={14} />
                           </button>
                        </div>
                        <div className="p-4 flex-1 min-h-0 flex items-center justify-center">
                           <BarChart data={stats.charts.equipmentHealth} t={t} />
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

    const getStatusIconAndStyle = (status: string) => {
       switch (status) {
          case 'APPROVED':
             return {
                bg: 'bg-light-green text-green border-green',
             };
          case 'COMPLETED':
             return {
                bg: 'bg-light-teal text-teal border-teal',
             };
          case 'REJECTED':
             return {
                bg: 'bg-light-red text-red border-red',
             };
          case 'CANCELLED':
             return {
                bg: 'bg-light-orange text-orange border-orange',
             };
          case 'NO_SHOW':
             return {
                bg: 'bg-light-indigo text-indigo border-indigo',
             };
          case 'EXPIRED':
             return {
                bg: 'bg-light-brown text-brown border-brown',
             };
          case 'PENDING':
          default:
             return {
                bg: 'bg-light-yellow text-yellow border-yellow',
             };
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
               <p className="text-white font-medium">{t('dashboard_message')}</p>
            </div>

            {showCredits && credits && (
               <Link
                  to="/credit-overview"
                  className="bg-white/10 hover:bg-white/15 border border-white/20 rounded-2xl p-5 flex flex-col items-start transition-all active:scale-95 duration-200 relative z-10 shrink-0 group hover:shadow-lg"
               >
                  <span className="text-xs text-white font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1">
                     <CreditCard size={14} /> {t('available_credit')}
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
                        {t('amount_expired', 'RM {{amount}} expired', { amount: Number(credits.expired_amount || 0).toFixed(2) })}
                     </span>
                  ) : Number(credits.pending_hold) > 0 ? (
                     <span className="text-xs text-slate-300 font-medium mt-1">
                        {t('amount_on_hold', 'RM {{amount}} on hold', { amount: Number(credits.pending_hold).toFixed(2) })}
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
            <div className="flex h-96 flex-col items-center justify-center rounded-2xl bg-white shadow-sm text-red p-6 border border-light-gray">
               <ShieldAlert size={48} className="mb-4 text-red" />
               <p className="font-semibold text-lg">{error}</p>
            </div>
         ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
               {/* Left Column: Upcoming Booking + Recent Transactions */}
               <div className="flex flex-col gap-6">
                  {/* Card 1: Upcoming Session */}
                  <div className="bg-white rounded-2xl border border-light-gray shadow-sm overflow-hidden flex flex-col h-auto sm:h-60 hover:shadow-md transition duration-200">
                     <div className="px-6 py-4 border-b border-light-gray bg-field flex items-center gap-2">
                        <Calendar size={18} className="text-primary" />
                        <h2 className="text-base font-bold text-primary">
                           {t('upcoming_session')}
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
                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${getStatusIconAndStyle(nextSession.status).bg
                                       }`}
                                 >
                                    {t('status_' + nextSession.status.toLowerCase())}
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
                              <Calendar size={36} className="text-secondary/40 animate-pulse" />
                              <div>
                                 <p className="text-sm font-bold text-primary">
                                    {t('no_upcoming_sessions')}
                                 </p>
                              </div>
                              <button
                                 onClick={() => navigate('/book-equipment')}
                                 className="mt-1 px-4 py-2 bg-primary hover:bg-selected text-white text-xs font-bold rounded-lg cursor-pointer transition active:scale-95 flex items-center gap-1.5 shadow-sm"
                              >
                                 {t('book_now')} <ArrowRight size={12} />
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
                           <h2 className="font-bold text-primary">{t('recent_bookings')}</h2>
                        </div>
                        <Link
                           to="/my-bookings"
                           className="text-xs text-primary font-bold hover:text-selected transition flex items-center gap-0.5 active:scale-95"
                        >
                           {t('view_all_bookings')} <ChevronRight size={14} />
                        </Link>
                     </div>

                     <div className="p-4 flex-1 flex flex-col">
                        {recentTransactions.length > 0 ? (
                           <div className="divide-y divide-light-gray flex-1 flex flex-col">
                              {recentTransactions.map((tx) => {
                                 const isCredit = tx.booking_method === 'CREDIT';
                                 const statusStyle = getStatusIconAndStyle(tx.status);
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
                                             <span>{t('submitted_on', { date: formatDate(tx.submitted_at) })}</span>
                                             <span className="text-secondary">•</span>
                                             <span>{t('scheduled_for', { date: formatDate(tx.start_time) })}</span>
                                          </div>
                                          <div className="flex items-center gap-1 text-[10px] font-bold text-secondary uppercase bg-field w-fit px-1.5 py-0.5 rounded border border-light-gray">
                                             <CircleDollarSign
                                                size={10}
                                                className="text-secondary shrink-0"
                                             />
                                             {isCredit ? t('lims_credit') : t('payment_proof')}
                                          </div>
                                       </div>

                                       <div className="flex flex-col items-end gap-1 shrink-0">
                                          <span className="text-sm font-extrabold text-primary">
                                             RM {Number(tx.cost).toFixed(2)}
                                          </span>
                                          <span
                                             className={`inline-flex items-center justify-center px-2.5 min-w-[80px] whitespace-nowrap rounded-full border py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${statusStyle.bg
                                                }`}
                                          >
                                             {t('status_' + tx.status.toLowerCase())}
                                          </span>
                                       </div>
                                    </div>
                                 );
                              })}
                           </div>
                        ) : (
                           <div className="flex flex-col items-center justify-center text-center h-full gap-3 py-6 text-secondary">
                              <History size={36} className="opacity-30" />
                              <div>
                                 <p className="text-sm font-bold text-primary">
                                    {t('no_recent_bookings')}
                                 </p>
                              </div>
                              <button
                                 onClick={() => navigate('/book-equipment')}
                                 className="mt-1 px-4 py-2 bg-primary hover:bg-selected text-white text-xs font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-sm"
                              >
                                 {t('book_now')}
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
                        <h2 className="text-base font-bold text-primary">
                           {t('most_frequently_booked')}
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
                                       <div className="min-w-0 space-y-2">
                                          <h4 className="text-base font-bold text-primary truncate group-hover:text-selected transition-colors">
                                             {eq.equipment_name}
                                          </h4>
                                          <p className="text-xs text-secondary font-semibold truncate">
                                             {eq.lab_name}
                                          </p>
                                          <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide bg-light-indigo text-indigo border border-light-gray">
                                             {eq.category}
                                          </span>
                                       </div>
                                    </div>

                                    <div className="flex flex-col items-end gap-2.5 shrink-0">
                                       <span
                                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${count > 0
                                             ? 'bg-primary/10 text-primary'
                                             : 'bg-slate-100 text-secondary'
                                             }`}
                                       >
                                          {count > 0
                                             ? count === 1
                                                ? t('booked_time_one')
                                                : t('booked_times', { count })
                                             : t('no_booking_history')}
                                       </span>
                                       <button
                                          onClick={() => navigate('/book-equipment', { state: { equipmentId: eq.equipment_id } })}
                                          className="px-3.5 py-2 rounded-lg bg-primary hover:bg-selected text-white text-sm font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm"
                                       >
                                          {t('book_again')} <ArrowRight size={12} />
                                       </button>
                                    </div>
                                 </div>
                              );
                           })}
                        </div>
                     ) : (
                        <div className="flex flex-col items-center justify-center text-center h-full gap-3 py-12 text-secondary">
                           <Sparkles size={48} className="opacity-30" />
                           <p className="text-sm font-semibold">{t('no_popular_equipment')}</p>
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
