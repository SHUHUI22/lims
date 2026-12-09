import { useState, useEffect, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
   FileBarChart,
   AlertCircle,
   Loader2,
   ChevronDown,
   Info,
} from 'lucide-react';
import {
   getReportFilters,
   getBookingReport,
   getEquipmentOverviewReport,
   getEquipmentUsageLogsReport,
   getEquipmentMaintenanceHistoryReport,
   getEquipmentCalibrationHistoryReport,
   getEquipmentBreakdownHistoryReport,
   getCreditRevenueReport,
   getSurveyReport,
   getStarReport,
   type ReportFilterOptionsResponse,
   type BookingReportResponse,
   type EquipmentOverviewReportResponse,
   type EquipmentUsageLogsReportResponse,
   type EquipmentMaintenanceHistoryReportResponse,
   type EquipmentCalibrationHistoryReportResponse,
   type EquipmentBreakdownHistoryReportResponse,
   type CreditRevenueReportResponse,
   type SurveyReportResponse,
   type StarReportResponse,
} from '../services/reports';
import {
   type ReportCategory,
   type EquipmentReportType,
   type PeriodOption,
   type ActiveReportMeta,
} from '../components/reports/common/reportUtils';
import { getUser } from '../services/auth.storage';
import ReportEmptyState from '../components/reports/common/ReportEmptyState';
import BookingReportView from '../components/reports/booking/BookingReportView';
import EquipmentOverviewReportView from '../components/reports/equipment/EquipmentOverviewReportView';
import EquipmentUsageLogsReportView from '../components/reports/equipment/EquipmentUsageLogsReportView';
import EquipmentMaintenanceHistoryReportView from '../components/reports/equipment/EquipmentMaintenanceHistoryReportView';
import EquipmentCalibrationHistoryReportView from '../components/reports/equipment/EquipmentCalibrationHistoryReportView';
import EquipmentBreakdownHistoryReportView from '../components/reports/equipment/EquipmentBreakdownHistoryReportView';
import CreditRevenueReportView from '../components/reports/credit-revenue/CreditRevenueReportView';
import SurveyReportView from '../components/reports/survey/SurveyReportView';
import StarReportView from '../components/reports/star/StarReportView';
import { getApiErrorText, type ErrorText } from '../utils/apiMessage';
import LoadError from '../components/LoadError';

// Helper: Format Date to YYYY-MM-DD
const formatDateInput = (d: Date) => {
   const year = d.getFullYear();
   const month = String(d.getMonth() + 1).padStart(2, '0');
   const day = String(d.getDate()).padStart(2, '0');
   return `${year}-${month}-${day}`;
};

export default function ReportsPage() {
   const { t } = useTranslation();
   // Filter states
   const [reportCategory, setReportCategory] = useState<ReportCategory>('BOOKING');
   const [equipmentReportType, setEquipmentReportType] =
      useState<EquipmentReportType>('EQUIPMENT_OVERVIEW');
   const [selectedFaculty, setSelectedFaculty] = useState<string>('ALL');
   const [selectedLab, setSelectedLab] = useState<string>('ALL');
   const [selectedEquipment, setSelectedEquipment] = useState<string>('ALL');
   const [selectedCycleYear, setSelectedCycleYear] = useState<number>(new Date().getFullYear());

   const [period, setPeriod] = useState<PeriodOption>('LAST_12_MONTHS');
   const [dateFrom, setDateFrom] = useState<string>('');
   const [dateTo, setDateTo] = useState<string>('');

   // Filter metadata from API
   const [filterMeta, setFilterMeta] = useState<ReportFilterOptionsResponse | null>(null);
   const [metaLoading, setMetaLoading] = useState(true);

   // Report data state
   const [reportData, setReportData] = useState<BookingReportResponse | null>(null);
   const [equipmentReportData, setEquipmentReportData] = useState<EquipmentOverviewReportResponse | null>(null);
   const [equipmentUsageLogsData, setEquipmentUsageLogsData] = useState<EquipmentUsageLogsReportResponse | null>(null);
   const [equipmentMaintenanceHistoryData, setEquipmentMaintenanceHistoryData] = useState<EquipmentMaintenanceHistoryReportResponse | null>(null);
   const [equipmentCalibrationHistoryData, setEquipmentCalibrationHistoryData] = useState<EquipmentCalibrationHistoryReportResponse | null>(null);
   const [equipmentBreakdownHistoryData, setEquipmentBreakdownHistoryData] = useState<EquipmentBreakdownHistoryReportResponse | null>(null);
   const [creditRevenueData, setCreditRevenueData] = useState<CreditRevenueReportResponse | null>(null);
   const [surveyReportData, setSurveyReportData] = useState<SurveyReportResponse | null>(null);
   const [starReportData, setStarReportData] = useState<StarReportResponse | null>(null);
   const [activeReportMeta, setActiveReportMeta] = useState<ActiveReportMeta | null>(null);
   const [reportLoading, setReportLoading] = useState(false);
   // form check message key (missing dates etc.), shown as the red bar in the form
   const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
   // report request failed: error card in the report area
   const [reportLoadError, setReportLoadError] = useState<ErrorText | null>(null);
   // filter options failed: nothing in the form can work, so the form is replaced by the error card
   const [filtersError, setFiltersError] = useState<ErrorText | null>(null);
   const [filtersReloadKey, setFiltersReloadKey] = useState(0);

   const currentUser = getUser();
   const isLabAdmin =
      currentUser?.role === 'LAB_ADMIN' || filterMeta?.user_scope.role === 'LAB_ADMIN';

   const isLabAdminSingleLab =
      isLabAdmin && filterMeta?.laboratories.length === 1;
   const fixedLabId =
      filterMeta?.user_scope.fixed_lab_id ||
      (isLabAdminSingleLab ? filterMeta?.laboratories[0]?.lab_id : null);

   // Safeguard: if lab admin, ensure CREDIT_REVENUE cannot be selected
   useEffect(() => {
      if (isLabAdmin && reportCategory === 'CREDIT_REVENUE') {
         setReportCategory('BOOKING');
      }
   }, [isLabAdmin, reportCategory]);

   // Calculate Date Range based on Period option
   const calculateDatesForPeriod = useCallback((periodOpt: PeriodOption) => {
      const today = new Date();
      const toStr = formatDateInput(today);
      let fromStr = '';

      if (periodOpt === 'LAST_30_DAYS') {
         const from = new Date(today);
         from.setDate(today.getDate() - 30);
         fromStr = formatDateInput(from);
      } else if (periodOpt === 'LAST_6_MONTHS') {
         const from = new Date(today);
         from.setMonth(today.getMonth() - 6);
         fromStr = formatDateInput(from);
      } else if (periodOpt === 'LAST_12_MONTHS') {
         const from = new Date(today);
         from.setFullYear(today.getFullYear() - 1);
         fromStr = formatDateInput(from);
      }

      return { from: fromStr, to: toStr };
   }, []);

   // Initialize dates on mount to Last 12 Months
   useEffect(() => {
      const { from, to } = calculateDatesForPeriod('LAST_12_MONTHS');
      setDateFrom(from);
      setDateTo(to);
   }, [calculateDatesForPeriod]);

   // Handle Period Change
   const handlePeriodChange = (newPeriod: PeriodOption) => {
      setPeriod(newPeriod);
      if (newPeriod !== 'CUSTOM') {
         const { from, to } = calculateDatesForPeriod(newPeriod);
         setDateFrom(from);
         setDateTo(to);
      }
   };

   // Load Filter Options
   useEffect(() => {
      const loadFilters = async () => {
         try {
            setMetaLoading(true);
            setFiltersError(null);
            const res = await getReportFilters('BOOKING');
            setFilterMeta(res.data);

            const scope = res.data.user_scope;
            if (scope.fixed_faculty_id) {
               setSelectedFaculty(scope.fixed_faculty_id);
            }
            const singleAssignedLabId =
               scope.role === 'LAB_ADMIN' && res.data.laboratories.length === 1
                  ? res.data.laboratories[0].lab_id
                  : null;
            const fixedLabId = scope.fixed_lab_id || singleAssignedLabId;
            if (fixedLabId) {
               setSelectedLab(fixedLabId);
            }
            if (res.data.audit_cycle_years && res.data.audit_cycle_years.length > 0) {
               setSelectedCycleYear(res.data.audit_cycle_years[0]);
            }
         } catch (err: any) {
            console.error('Failed to load report filter options:', err);
            setFiltersError(getApiErrorText(err, 'reports.common.failed_load_filters'));
         } finally {
            setMetaLoading(false);
         }
      };

      void loadFilters();
   }, [filtersReloadKey]);

   // Available Laboratories dependent on Selected Faculty
   const availableLabs = useMemo(() => {
      if (!filterMeta?.laboratories) return [];
      if (selectedFaculty === 'ALL') {
         return filterMeta.laboratories;
      }
      return filterMeta.laboratories.filter((l) => l.faculty_id === selectedFaculty);
   }, [filterMeta?.laboratories, selectedFaculty]);

   // Available Equipment dependent on Selected Laboratory
   const availableEquipments = useMemo(() => {
      if (!filterMeta?.equipments) return [];
      if (selectedLab === 'ALL') {
         if (selectedFaculty === 'ALL') {
            return filterMeta.equipments;
         }
         const labIdsInFaculty = new Set(availableLabs.map((l) => l.lab_id));
         return filterMeta.equipments.filter((e) => labIdsInFaculty.has(e.lab_id));
      }
      return filterMeta.equipments.filter((e) => e.lab_id === selectedLab);
   }, [filterMeta?.equipments, selectedLab, selectedFaculty, availableLabs]);

   // Auto-reset dependent selections when parent selection changes
   const handleFacultyChange = (newFac: string) => {
      setSelectedFaculty(newFac);
      setSelectedLab('ALL');
      setSelectedEquipment('ALL');
   };

   const handleLabChange = (newLab: string) => {
      setSelectedLab(newLab);
      setSelectedEquipment('ALL');
   };

   // Fetch and Generate Report (Booking, Equipment, Credit, Survey, or STAR)
   const handleViewReport = async () => {
      if (isLabAdmin && reportCategory === 'CREDIT_REVENUE') {
         setFormErrorKey('reports.common.credit_access_denied');
         return;
      }

      if (reportCategory !== 'STAR') {
         if (!dateFrom || !dateTo) {
            setFormErrorKey('reports.common.select_both_dates');
            return;
         }
         if (new Date(dateFrom) > new Date(dateTo)) {
            setFormErrorKey('reports.common.date_from_after_to');
            return;
         }
      }

      try {
         setReportLoading(true);
         setFormErrorKey(null);
         setReportLoadError(null);

         if (reportCategory === 'STAR') {
            const res = await getStarReport({
               faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
               lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
               cycle_year: selectedCycleYear,
            });
            setStarReportData(res.data);
            setCreditRevenueData(null);
            setSurveyReportData(null);
            setReportData(null);
            setEquipmentReportData(null);
            setEquipmentUsageLogsData(null);
            setEquipmentMaintenanceHistoryData(null);
            setEquipmentCalibrationHistoryData(null);
            setEquipmentBreakdownHistoryData(null);
         } else if (reportCategory === 'CREDIT_REVENUE') {
            const res = await getCreditRevenueReport({
               faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
               date_from: dateFrom,
               date_to: dateTo,
            });
            setCreditRevenueData(res.data);
            setStarReportData(null);
            setSurveyReportData(null);
            setReportData(null);
            setEquipmentReportData(null);
            setEquipmentUsageLogsData(null);
            setEquipmentMaintenanceHistoryData(null);
            setEquipmentCalibrationHistoryData(null);
            setEquipmentBreakdownHistoryData(null);
         } else if (reportCategory === 'SURVEY') {
            const res = await getSurveyReport({
               faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
               lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
               date_from: dateFrom,
               date_to: dateTo,
            });
            setSurveyReportData(res.data);
            setStarReportData(null);
            setCreditRevenueData(null);
            setReportData(null);
            setEquipmentReportData(null);
            setEquipmentUsageLogsData(null);
            setEquipmentMaintenanceHistoryData(null);
            setEquipmentCalibrationHistoryData(null);
            setEquipmentBreakdownHistoryData(null);
         } else if (reportCategory === 'EQUIPMENT') {
            setStarReportData(null);
            if (equipmentReportType === 'USAGE_LOGS') {
               const res = await getEquipmentUsageLogsReport({
                  faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
                  lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
                  equipment_id: selectedEquipment !== 'ALL' ? selectedEquipment : undefined,
                  date_from: dateFrom,
                  date_to: dateTo,
               });
               setEquipmentUsageLogsData(res.data);
               setEquipmentMaintenanceHistoryData(null);
               setEquipmentCalibrationHistoryData(null);
               setEquipmentBreakdownHistoryData(null);
               setEquipmentReportData(null);
               setReportData(null);
               setCreditRevenueData(null);
               setSurveyReportData(null);
            } else if (equipmentReportType === 'MAINTENANCE_HISTORY') {
               const res = await getEquipmentMaintenanceHistoryReport({
                  faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
                  lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
                  equipment_id: selectedEquipment !== 'ALL' ? selectedEquipment : undefined,
                  date_from: dateFrom,
                  date_to: dateTo,
               });
               setEquipmentMaintenanceHistoryData(res.data);
               setEquipmentCalibrationHistoryData(null);
               setEquipmentBreakdownHistoryData(null);
               setEquipmentUsageLogsData(null);
               setEquipmentReportData(null);
               setReportData(null);
               setCreditRevenueData(null);
               setSurveyReportData(null);
            } else if (equipmentReportType === 'CALIBRATION_HISTORY') {
               const res = await getEquipmentCalibrationHistoryReport({
                  faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
                  lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
                  equipment_id: selectedEquipment !== 'ALL' ? selectedEquipment : undefined,
                  date_from: dateFrom,
                  date_to: dateTo,
               });
               setEquipmentCalibrationHistoryData(res.data);
               setEquipmentBreakdownHistoryData(null);
               setEquipmentMaintenanceHistoryData(null);
               setEquipmentUsageLogsData(null);
               setEquipmentReportData(null);
               setReportData(null);
               setCreditRevenueData(null);
               setSurveyReportData(null);
            } else if (equipmentReportType === 'BREAKDOWN_HISTORY') {
               const res = await getEquipmentBreakdownHistoryReport({
                  faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
                  lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
                  equipment_id: selectedEquipment !== 'ALL' ? selectedEquipment : undefined,
                  date_from: dateFrom,
                  date_to: dateTo,
               });
               setEquipmentBreakdownHistoryData(res.data);
               setEquipmentCalibrationHistoryData(null);
               setEquipmentMaintenanceHistoryData(null);
               setEquipmentUsageLogsData(null);
               setEquipmentReportData(null);
               setReportData(null);
               setCreditRevenueData(null);
               setSurveyReportData(null);
            } else {
               const res = await getEquipmentOverviewReport({
                  faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
                  lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
                  date_from: dateFrom,
                  date_to: dateTo,
               });
               setEquipmentReportData(res.data);
               setEquipmentUsageLogsData(null);
               setEquipmentMaintenanceHistoryData(null);
               setEquipmentCalibrationHistoryData(null);
               setEquipmentBreakdownHistoryData(null);
               setReportData(null);
               setCreditRevenueData(null);
               setSurveyReportData(null);
            }
         } else {
            const res = await getBookingReport({
               faculty_id: selectedFaculty !== 'ALL' ? selectedFaculty : undefined,
               lab_id: selectedLab !== 'ALL' ? selectedLab : undefined,
               equipment_id: selectedEquipment !== 'ALL' ? selectedEquipment : undefined,
               date_from: dateFrom,
               date_to: dateTo,
            });
            setReportData(res.data);
            setEquipmentReportData(null);
            setEquipmentUsageLogsData(null);
            setEquipmentMaintenanceHistoryData(null);
            setEquipmentCalibrationHistoryData(null);
            setEquipmentBreakdownHistoryData(null);
            setCreditRevenueData(null);
            setSurveyReportData(null);
         }

         // Snapshot the exact filters used to generate this active report
         setActiveReportMeta({
            category: reportCategory,
            equipmentType: equipmentReportType,
            faculty: selectedFaculty,
            lab: selectedLab,
            equipment: selectedEquipment,
            period,
            dateFrom,
            dateTo,
            cycleYear: selectedCycleYear,
         });
      } catch (err: any) {
         console.error('Failed to generate report:', err);
         // drop the previous report so its figures are not shown under the error
         setActiveReportMeta(null);
         setReportLoadError(getApiErrorText(err, 'reports.common.failed_generate_report'));
      } finally {
         setReportLoading(false);
      }
   };

   // Reset all filters to default and clear generated report
   const handleResetFilters = () => {
      const scope = filterMeta?.user_scope;
      setReportCategory('BOOKING');
      setEquipmentReportType('EQUIPMENT_OVERVIEW');
      setSelectedFaculty(scope?.fixed_faculty_id || 'ALL');
      const singleAssignedLabId =
         scope?.role === 'LAB_ADMIN' && filterMeta?.laboratories.length === 1
            ? filterMeta.laboratories[0].lab_id
            : null;
      setSelectedLab(scope?.fixed_lab_id || singleAssignedLabId || 'ALL');
      setSelectedEquipment('ALL');
      setPeriod('LAST_12_MONTHS');
      const { from, to } = calculateDatesForPeriod('LAST_12_MONTHS');
      setDateFrom(from);
      setDateTo(to);
      setFormErrorKey(null);
      setReportLoadError(null);
      setReportData(null);
      setEquipmentReportData(null);
      setEquipmentUsageLogsData(null);
      setEquipmentMaintenanceHistoryData(null);
      setEquipmentCalibrationHistoryData(null);
      setEquipmentBreakdownHistoryData(null);
      setCreditRevenueData(null);
      setSurveyReportData(null);
      setStarReportData(null);
      setSelectedCycleYear(filterMeta?.audit_cycle_years?.[0] || new Date().getFullYear());
      setActiveReportMeta(null);
   };

   const activeCategory = activeReportMeta?.category;
   const activeEquipmentType = activeReportMeta?.equipmentType;
   const hasActiveReport = Boolean(
      activeReportMeta &&
         (activeCategory === 'BOOKING'
            ? reportData
            : activeCategory === 'CREDIT_REVENUE'
            ? creditRevenueData
            : activeCategory === 'SURVEY'
            ? surveyReportData
            : activeCategory === 'STAR'
            ? starReportData
            : activeEquipmentType === 'USAGE_LOGS'
            ? equipmentUsageLogsData
            : activeEquipmentType === 'MAINTENANCE_HISTORY'
            ? equipmentMaintenanceHistoryData
            : activeEquipmentType === 'CALIBRATION_HISTORY'
            ? equipmentCalibrationHistoryData
            : activeEquipmentType === 'BREAKDOWN_HISTORY'
            ? equipmentBreakdownHistoryData
            : equipmentReportData)
   );

   // Resolved names for display headers (based on active generated report)
   const resolvedFacultyName = useMemo(() => {
      const facId = activeReportMeta ? activeReportMeta.faculty : selectedFaculty;
      if (facId === 'ALL') return t('common.all_faculties');
      return filterMeta?.faculties.find((f) => f.faculty_id === facId)?.faculty_name || facId;
   }, [activeReportMeta, selectedFaculty, filterMeta, t]);

   const resolvedLabName = useMemo(() => {
      const labId = activeReportMeta ? activeReportMeta.lab : selectedLab;
      if (labId === 'ALL') return t('lab.all_labs');
      return filterMeta?.laboratories.find((l) => l.lab_id === labId)?.lab_name || labId;
   }, [activeReportMeta, selectedLab, filterMeta, t]);

   const resolvedEquipmentName = useMemo(() => {
      const eqId = activeReportMeta ? activeReportMeta.equipment : selectedEquipment;
      if (eqId === 'ALL') return t('reports.common.all_equipment');
      return (
         filterMeta?.equipments.find((e) => e.equipment_id === eqId)?.equipment_name ||
         eqId
      );
   }, [activeReportMeta, selectedEquipment, filterMeta, t]);

   // Check if filters have changed since last generation
   const isReportOutdated = useMemo(() => {
      if (!activeReportMeta || !hasActiveReport) return false;
      if (reportCategory !== activeReportMeta.category) return true;
      if (reportCategory === 'STAR') {
         if (selectedFaculty !== activeReportMeta.faculty) return true;
         if (selectedLab !== activeReportMeta.lab) return true;
         if (selectedCycleYear !== activeReportMeta.cycleYear) return true;
         return false;
      }
      if (reportCategory === 'EQUIPMENT' && equipmentReportType !== activeReportMeta.equipmentType) return true;
      if (selectedFaculty !== activeReportMeta.faculty) return true;
      if (reportCategory !== 'CREDIT_REVENUE') {
         if (selectedLab !== activeReportMeta.lab) return true;
         if (
            reportCategory !== 'SURVEY' &&
            !(reportCategory === 'EQUIPMENT' && equipmentReportType === 'EQUIPMENT_OVERVIEW') &&
            selectedEquipment !== activeReportMeta.equipment
         ) {
            return true;
         }
      }
      if (period !== activeReportMeta.period) return true;
      if (dateFrom !== activeReportMeta.dateFrom) return true;
      if (dateTo !== activeReportMeta.dateTo) return true;
      return false;
   }, [
      activeReportMeta,
      hasActiveReport,
      reportCategory,
      equipmentReportType,
      selectedFaculty,
      selectedLab,
      selectedEquipment,
      selectedCycleYear,
      period,
      dateFrom,
      dateTo,
   ]);

   return (
      <div className="space-y-6">
         {/* Section 1: Report Selection Card */}
         <div className="rounded-2xl border border-light-gray bg-white p-5 sm:p-6 shadow-xs">
            <div className="flex items-center gap-3 border-b border-light-gray pb-4">
               <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shadow-xs">
                  <FileBarChart size={22} />
               </div>
               <div>
                  <h1 className="text-lg font-bold text-primary">{t('reports.common.report_selection')}</h1>
                  <p className="text-xs text-secondary">
                     {t('reports.common.report_selection_subtitle')}
                  </p>
               </div>
            </div>

            {filtersError && !metaLoading ? (
               <LoadError message={filtersError} onRetry={() => setFiltersReloadKey((k) => k + 1)} bare />
            ) : (
               <form
                  onSubmit={(e) => {
                     e.preventDefault();
                     void handleViewReport();
                  }}
                  className="mt-5 space-y-4"
               >
                  <div className={`grid grid-cols-1 md:grid-cols-2 ${reportCategory === 'CREDIT_REVENUE' ? 'lg:grid-cols-2' : reportCategory === 'SURVEY' ? 'lg:grid-cols-3' : reportCategory === 'EQUIPMENT' ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'} gap-4`}>
                     {/* 1. Report Category */}
                     <div>
                        <label className="block text-xs font-semibold text-secondary mb-2">
                           {t('reports.common.report_category')}
                        </label>
                        <div className="relative">
                           <select
                              value={reportCategory}
                              onChange={(e) => {
                                 const newCat = e.target.value as ReportCategory;
                                 setReportCategory(newCat);
                              }}
                              className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                           >
                              <option value="BOOKING">{t('reports.common.category_booking')}</option>
                              <option value="EQUIPMENT">{t('equipment.common.equipment')}</option>
                              {!isLabAdmin && <option value="CREDIT_REVENUE">{t('common.credit')}</option>}
                              <option value="SURVEY">{t('reports.common.category_survey')}</option>
                              <option value="STAR">{t('nav.star')}</option>
                           </select>
                           <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        </div>
                     </div>

                     {/* 1b. Report Type (Equipment) */}
                     {reportCategory === 'EQUIPMENT' && (
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('reports.common.report_type')}
                           </label>
                           <div className="relative">
                              <select
                                 value={equipmentReportType}
                                 onChange={(e) => setEquipmentReportType(e.target.value as EquipmentReportType)}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                              >
                                 <option value="EQUIPMENT_OVERVIEW">{t('reports.common.type_equipment_overview')}</option>
                                 <option value="USAGE_LOGS">{t('reports.common.type_usage_logs')}</option>
                                 <option value="MAINTENANCE_HISTORY">{t('reports.common.type_maintenance_history')}</option>
                                 <option value="CALIBRATION_HISTORY">{t('reports.common.type_calibration_history')}</option>
                                 <option value="BREAKDOWN_HISTORY">{t('reports.common.type_breakdown_history')}</option>
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>
                        </div>
                     )}

                     {/* 2. Faculty */}
                     <div>
                        <label className="block text-xs font-semibold text-secondary mb-2">
                           {t('common.faculty')}
                        </label>
                        <div className="relative">
                           <select
                              value={selectedFaculty}
                              disabled={Boolean(filterMeta?.user_scope.fixed_faculty_id)}
                              onChange={(e) => handleFacultyChange(e.target.value)}
                              className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer disabled:bg-field disabled:cursor-not-allowed pr-8"
                           >
                              {!filterMeta?.user_scope.fixed_faculty_id && (
                                 <option value="ALL">{t('common.all_faculties')}</option>
                              )}
                              {filterMeta?.faculties.map((f) => (
                                 <option key={f.faculty_id} value={f.faculty_id}>
                                    {f.faculty_name}
                                 </option>
                              ))}
                           </select>
                           <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                        </div>
                     </div>

                     {/* 3. Laboratory (Hidden for Credit & Revenue) */}
                     {reportCategory !== 'CREDIT_REVENUE' && (
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('common.laboratory')}
                           </label>
                           <div className="relative">
                              <select
                                 value={fixedLabId || selectedLab}
                                 disabled={Boolean(fixedLabId)}
                                 onChange={(e) => handleLabChange(e.target.value)}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer disabled:bg-field disabled:cursor-not-allowed pr-8"
                              >
                                 {!fixedLabId && (
                                    <option value="ALL">{t('lab.all_labs')}</option>
                                 )}
                                 {availableLabs.map((l) => (
                                    <option key={l.lab_id} value={l.lab_id}>
                                       {l.lab_name}
                                    </option>
                                 ))}
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>
                        </div>
                     )}

                     {/* 4. Equipment (Hidden for Equipment Overview, Credit & Revenue, Survey, and STAR) */}
                     {reportCategory !== 'CREDIT_REVENUE' &&
                        reportCategory !== 'SURVEY' &&
                        reportCategory !== 'STAR' &&
                        !(reportCategory === 'EQUIPMENT' && equipmentReportType === 'EQUIPMENT_OVERVIEW') && (
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('equipment.common.equipment')}
                           </label>
                           <div className="relative">
                              <select
                                 value={selectedEquipment}
                                 onChange={(e) => setSelectedEquipment(e.target.value)}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                              >
                                 <option value="ALL">{t('reports.common.all_equipment')}</option>
                                 {availableEquipments.map((eq) => (
                                    <option key={eq.equipment_id} value={eq.equipment_id}>
                                       {eq.equipment_name}
                                    </option>
                                 ))}
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>
                        </div>
                     )}

                     {/* 5. Audit Cycle Year (Only for STAR) */}
                     {reportCategory === 'STAR' && (
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('reports.common.audit_cycle_year')}
                           </label>
                           <div className="relative">
                              <select
                                 value={selectedCycleYear}
                                 onChange={(e) => setSelectedCycleYear(Number(e.target.value))}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                              >
                                 {filterMeta?.audit_cycle_years && filterMeta.audit_cycle_years.length > 0 ? (
                                    [...filterMeta.audit_cycle_years]
                                       .sort((a, b) => b - a)
                                       .map((yr) => (
                                          <option key={yr} value={yr}>
                                             {yr}
                                          </option>
                                       ))
                                 ) : (
                                    <option value={new Date().getFullYear()}>{new Date().getFullYear()}</option>
                                 )}
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>
                        </div>
                     )}
                  </div>

                  {/* Timeframe & Dates Row / Action Buttons for STAR */}
                  {reportCategory === 'STAR' ? (
                     <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                           type="submit"
                           disabled={reportLoading || metaLoading}
                           className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary hover:bg-selected px-6 py-2.5 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                        >
                           {(reportLoading || metaLoading) && (
                              <Loader2 size={15} className="animate-spin" />
                           )}
                           <span>{t('reports.common.view_report')}</span>
                        </button>
                        <button
                           type="button"
                           onClick={handleResetFilters}
                           disabled={reportLoading}
                           className="inline-flex items-center justify-center rounded-xl border border-light-gray bg-white hover:bg-field px-4 py-2.5 text-xs font-bold text-primary transition active:scale-95 cursor-pointer"
                           title={t('common.reset_all_filters')}
                        >
                           <span>{t('common.reset')}</span>
                        </button>
                     </div>
                  ) : (
                     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end pt-1">
                        {/* Period Filter */}
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('reports.common.period')}
                           </label>
                           <div className="relative">
                              <select
                                 value={period}
                                 onChange={(e) => handlePeriodChange(e.target.value as PeriodOption)}
                                 className="w-full appearance-none rounded-xl border border-light-gray bg-white px-3 py-2.5 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                              >
                                 <option value="LAST_30_DAYS">{t('reports.common.last_30_days')}</option>
                                 <option value="LAST_6_MONTHS">{t('reports.common.last_6_months')}</option>
                                 <option value="LAST_12_MONTHS">{t('reports.common.last_12_months')}</option>
                                 <option value="CUSTOM">{t('reports.common.custom_range')}</option>
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>
                        </div>

                        {/* Date From */}
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('reports.common.date_from')}
                           </label>
                           <input
                              type="date"
                              required
                              value={dateFrom}
                              onChange={(e) => {
                                 setDateFrom(e.target.value);
                                 setPeriod('CUSTOM');
                              }}
                              className="w-full rounded-xl border border-light-gray bg-white px-3 py-2 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs"
                           />
                        </div>

                        {/* Date To */}
                        <div>
                           <label className="block text-xs font-semibold text-secondary mb-2">
                              {t('reports.common.date_to')}
                           </label>
                           <input
                              type="date"
                              required
                              value={dateTo}
                              onChange={(e) => {
                                 setDateTo(e.target.value);
                                 setPeriod('CUSTOM');
                              }}
                              className="w-full rounded-xl border border-light-gray bg-white px-3 py-2 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs"
                           />
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-2">
                           <button
                              type="submit"
                              disabled={reportLoading || metaLoading}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary hover:bg-selected px-4 py-2.5 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                           >
                              {(reportLoading || metaLoading) && (
                                 <Loader2 size={15} className="animate-spin" />
                              )}
                              <span>{t('reports.common.view_report')}</span>
                           </button>
                           <button
                              type="button"
                              onClick={handleResetFilters}
                              disabled={reportLoading}
                              className="inline-flex items-center justify-center rounded-xl border border-light-gray bg-white hover:bg-field px-3.5 py-2.5 text-xs font-bold text-primary transition active:scale-95 cursor-pointer"
                              title={t('common.reset_all_filters')}
                           >
                              <span>{t('common.reset')}</span>
                           </button>
                        </div>
                     </div>
                  )}

                  {formErrorKey && (
                     <div className="rounded-xl bg-light-red border border-red/30 px-3.5 py-2 text-xs font-semibold text-red-max flex items-center gap-2">
                        <AlertCircle size={15} className="shrink-0 text-red" />
                        <span>{t(formErrorKey)}</span>
                     </div>
                  )}

                  {/* Outdated Notice if filters have changed */}
                  {isReportOutdated && (
                     <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 shadow-2xs print:hidden">
                        <Info size={15} className="text-amber-600 shrink-0" />
                        <p className="font-medium">
                           {t('reports.common.filters_changed_notice')} <span className="font-bold">{t('reports.common.view_report')}</span> {t('reports.common.filters_changed_suffix')}
                        </p>
                     </div>
                  )}
               </form>
            )}
         </div>

         {/* Section 2: Report Content & Infographics */}
         {filtersError ? null : reportLoading ? (
            <div className="rounded-2xl bg-white border border-light-gray shadow-sm flex flex-col items-center justify-center p-12 text-center min-h-[360px]">
               <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
               <p className="mt-4 text-sm text-secondary font-medium">{t('reports.common.generating_analytics')}</p>
            </div>
         ) : reportLoadError ? (
            <LoadError message={reportLoadError} onRetry={() => void handleViewReport()} />
         ) : !hasActiveReport ? (
            <ReportEmptyState />
         ) : (
            <>
               {activeCategory === 'BOOKING' && reportData && activeReportMeta && (
                  <BookingReportView
                     data={reportData}
                     metadata={activeReportMeta}
                     resolvedNames={{
                        faculty: resolvedFacultyName,
                        lab: resolvedLabName,
                        equipment: resolvedEquipmentName,
                     }}
                  />
               )}

               {activeCategory === 'EQUIPMENT' &&
                  activeEquipmentType === 'EQUIPMENT_OVERVIEW' &&
                  equipmentReportData &&
                  activeReportMeta && (
                     <EquipmentOverviewReportView
                        data={equipmentReportData}
                        metadata={activeReportMeta}
                        resolvedNames={{
                           faculty: resolvedFacultyName,
                           lab: resolvedLabName,
                        }}
                     />
                  )}

               {activeCategory === 'EQUIPMENT' &&
                  activeEquipmentType === 'USAGE_LOGS' &&
                  equipmentUsageLogsData &&
                  activeReportMeta && (
                     <EquipmentUsageLogsReportView
                        data={equipmentUsageLogsData}
                        metadata={activeReportMeta}
                        resolvedNames={{
                           faculty: resolvedFacultyName,
                           lab: resolvedLabName,
                           equipment: resolvedEquipmentName,
                        }}
                     />
                  )}
                {activeCategory === 'EQUIPMENT' &&
                   activeEquipmentType === 'MAINTENANCE_HISTORY' &&
                   equipmentMaintenanceHistoryData &&
                   activeReportMeta && (
                      <EquipmentMaintenanceHistoryReportView
                         data={equipmentMaintenanceHistoryData}
                         metadata={activeReportMeta}
                         resolvedNames={{
                            faculty: resolvedFacultyName,
                            lab: resolvedLabName,
                            equipment: resolvedEquipmentName,
                         }}
                      />
                   )}
                {activeCategory === 'EQUIPMENT' &&
                   activeEquipmentType === 'CALIBRATION_HISTORY' &&
                   equipmentCalibrationHistoryData &&
                   activeReportMeta && (
                      <EquipmentCalibrationHistoryReportView
                         data={equipmentCalibrationHistoryData}
                         metadata={activeReportMeta}
                         resolvedNames={{
                            faculty: resolvedFacultyName,
                            lab: resolvedLabName,
                            equipment: resolvedEquipmentName,
                         }}
                      />
                   )}
                {activeCategory === 'EQUIPMENT' &&
                   activeEquipmentType === 'BREAKDOWN_HISTORY' &&
                   equipmentBreakdownHistoryData &&
                   activeReportMeta && (
                      <EquipmentBreakdownHistoryReportView
                         data={equipmentBreakdownHistoryData}
                         metadata={activeReportMeta}
                         resolvedNames={{
                            faculty: resolvedFacultyName,
                            lab: resolvedLabName,
                            equipment: resolvedEquipmentName,
                         }}
                      />
                   )}

                {!isLabAdmin &&
                   activeCategory === 'CREDIT_REVENUE' &&
                   creditRevenueData &&
                   activeReportMeta && (
                      <CreditRevenueReportView
                         data={creditRevenueData}
                         metadata={activeReportMeta}
                         resolvedNames={{
                            faculty: resolvedFacultyName,
                         }}
                      />
                   )}

                {activeCategory === 'SURVEY' &&
                   surveyReportData &&
                   activeReportMeta && (
                      <SurveyReportView
                         data={surveyReportData}
                         metadata={activeReportMeta}
                         resolvedNames={{
                            faculty: resolvedFacultyName,
                            lab: resolvedLabName,
                         }}
                      />
                   )}

                {activeCategory === 'STAR' &&
                   starReportData &&
                   activeReportMeta && (
                      <StarReportView
                         data={starReportData}
                         metadata={activeReportMeta}
                         filterOptions={filterMeta}
                      />
                   )}
            </>
         )}
      </div>
   );
}
