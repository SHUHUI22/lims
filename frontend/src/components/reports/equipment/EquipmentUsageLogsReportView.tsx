import React, { useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import logo from '../../../assets/logo.png';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Search, Inbox, Loader2 } from 'lucide-react';
import {
   ResponsiveContainer,
   BarChart,
   Bar,
   XAxis,
   YAxis,
   Tooltip,
   CartesianGrid,
   PieChart,
   Pie,
   Cell,
   Legend,
   LabelList,
} from 'recharts';
import type { EquipmentUsageLogsReportResponse } from '../../../services/reports';
import TablePagination from '../../equipment/tabs/shared/TablePagination';
import {
   formatDateFullMonth,
   formatDateCsv,
   buildReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type ActiveReportMeta,
} from '../common/reportUtils';
import { CopyableId } from '../common/CopyableId';
import { formatDate } from '../../../utils/dateUtils';
import { localizeMonths, localizeNames } from '../common/reportLabels';

interface EquipmentUsageLogsReportViewProps {
   data: EquipmentUsageLogsReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
      lab: string;
      equipment?: string;
   };
}

const USER_TYPE_COLORS: Record<string, string> = {
   UG_STUDENT: '#003366',            // navy / primary
   PG_COURSEWORK_STUDENT: '#009688', // teal
   PG_RESEARCH_STUDENT: '#5c6bc0',   // indigo
   STAFF: '#d4af37',                 // gold / yellow
   EXTERNAL_USER: '#f57c00',         // orange
};

export const EquipmentUsageLogsReportView: React.FC<EquipmentUsageLogsReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t, i18n } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         usage_hours_per_month: localizeMonths(data.charts.usage_hours_per_month, i18n.language),
         usage_by_user_type: localizeNames(t, data.charts.usage_by_user_type, 'type'),
      }),
      [data.charts, t, i18n.language]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;


   // Filtered Usage Logs for Table Search
   const filteredRecords = useMemo(() => {
      if (!data?.records) return [];
      if (!tableSearch.trim()) return data.records;
      const q = tableSearch.toLowerCase().trim();
      return data.records.filter(
         (r) =>
            r.booking_id.toLowerCase().includes(q) ||
            r.equipment.toLowerCase().includes(q) ||
            r.laboratory.toLowerCase().includes(q) ||
            r.user.toLowerCase().includes(q) ||
            r.user_email.toLowerCase().includes(q)
      );
   }, [data?.records, tableSearch]);

   // Paginated Records
   const paginatedRecords = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredRecords.slice(start, start + pageSize);
   }, [filteredRecords, page, pageSize]);

   // Export to Excel
   const handleExportExcel = () => {
      // the Export button is disabled when there are no records
      const headers = [
         t('common.date'),
         t('reports.common.time'),
         t('common.laboratory'),
         t('equipment.common.equipment'),
         t('booking.common.booking_id'),
         t('common.user'),
         t('reports.common.user_email'),
         t('common.hours'),
      ];

      const rows = filteredRecords.map((r) => [
         formatDateCsv(r.date),
         r.time,
         r.laboratory,
         r.equipment,
         r.booking_id,
         r.user,
         r.user_email,
         r.hours.toFixed(1),
      ]);

      downloadXlsxWorkbook(
         [{ name: t('reports.common.type_usage_logs'), headers, rows }],
         buildReportExportFilename('Equipment', metadata.dateFrom, metadata.dateTo, 'xlsx', 'Usage_Logs')
      );
   };

   // Export direct PDF using jsPDF + html2canvas + jspdf-autotable
   const handleExportPdf = async () => {
      if (!data || !chartsContainerRef.current) return;
      setExportingPdf(true);

      try {
         // Create Landscape A4 jsPDF instance (297mm x 210mm)
         const doc = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4',
         });

         const pageWidth = 297;
         const pageHeight = 210;
         const margin = 12;

         // Top Left: UM Logo
         let logoWidth = 26;
         try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
               const i = new Image();
               i.crossOrigin = 'Anonymous';
               i.onload = () => resolve(i);
               i.onerror = reject;
               i.src = logo;
            });
            const imgAspect = img.naturalWidth / (img.naturalHeight || 1);
            const logoHeight = 14;
            logoWidth = logoHeight * imgAspect;
            doc.addImage(img, 'PNG', margin, 10, logoWidth, logoHeight);
         } catch {
            doc.setFontSize(14);
            doc.setTextColor(0, 51, 102);
            doc.setFont('helvetica', 'bold');
            doc.text('UNIVERSITI MALAYA', margin, 18);
            logoWidth = 48;
         }

         // Title beside logo: Equipment Usage Logs Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.equipment.equipment_usage_logs_report'), margin + logoWidth + 9, 18.5);

         // Top Right: Generated On (same row as logo)
         doc.setFontSize(8.5);
         doc.setTextColor(113, 128, 150);
         doc.setFont('helvetica', 'normal');
         doc.text(t('reports.common.generated_on'), pageWidth - margin, 15, { align: 'right' });
         doc.setFontSize(9.5);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(
            formatDate(new Date()),
            pageWidth - margin,
            20,
            { align: 'right' }
         );

         // Parameter info bar
         doc.setFillColor(245, 245, 245);
         doc.setDrawColor(224, 224, 224);
         doc.roundedRect(margin, 28, pageWidth - margin * 2, 8, 2, 2, 'FD');

         doc.setFontSize(7.5);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         const periodFormatted = `${formatDateFullMonth(metadata.dateFrom)} - ${formatDateFullMonth(metadata.dateTo)}`;
         const equipText = resolvedNames.equipment ? `   |   ${t('equipment.common.equipment')}: ${resolvedNames.equipment}` : '';
         const paramText = `${t('common.faculty')}: ${resolvedNames.faculty}   |   ${t('common.laboratory')}: ${resolvedNames.lab}${equipText}   |   ${t('reports.common.period')}: ${periodFormatted}`;
         doc.text(paramText, margin + 4, 33.5);

         // Wait brief moment to ensure all SVG charts and labels are settled
         await new Promise((resolve) => setTimeout(resolve, 100));

         // Capture Executive Section (3 Summary Cards + Infographics)
         const canvas = await safeCaptureHtml2Canvas(chartsContainerRef.current);

         const imgData = canvas.toDataURL('image/png');
         const availableWidth = pageWidth - margin * 2;
         const availableHeight = pageHeight - 40 - margin;

         const imgWidth = availableWidth;
         const imgHeight = (canvas.height * imgWidth) / canvas.width;

         const finalHeight = Math.min(imgHeight, availableHeight);
         const finalWidth = (canvas.width * finalHeight) / canvas.height;
         const offsetX = margin + (availableWidth - finalWidth) / 2;

         doc.addImage(imgData, 'PNG', offsetX, 39, finalWidth, finalHeight);

         // Page 2+: Table Records via autoTable
         if (filteredRecords.length > 0) {
            doc.addPage('a4', 'landscape');

            // Header on Page 2
            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 51, 102);
            doc.text(t('reports.common.type_usage_logs'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.equipment.equipment_usage_count', { count: filteredRecords.length }),
               margin,
               21
            );

            const tableHeaders = [
               t('common.date'),
               t('reports.common.time'),
               t('common.laboratory'),
               t('equipment.common.equipment'),
               t('booking.common.booking_id'),
               t('common.user'),
               t('common.hours'),
            ];

            const tableData = filteredRecords.map((r) => [
               formatDateFullMonth(r.date),
               r.time,
               r.laboratory,
               r.equipment,
               r.booking_id,
               r.user_email ? `${r.user}\n${r.user_email}` : r.user,
               r.hours.toFixed(1),
            ]);

            autoTable(doc, {
               startY: 25,
               head: [tableHeaders],
               body: tableData,
               theme: 'striped',
               margin: { top: 25, right: margin, bottom: 15, left: margin },
               headStyles: {
                  fillColor: [0, 51, 102],
                  textColor: 255,
                  fontSize: 8,
                  fontStyle: 'bold',
                  halign: 'left',
                  valign: 'middle',
               },
               bodyStyles: {
                  fontSize: 7.5,
                  textColor: [30, 41, 59],
                  valign: 'middle',
               },
               alternateRowStyles: {
                  fillColor: [248, 250, 252],
               },
               tableWidth: 273,
               columnStyles: {
                  0: { cellWidth: 32 },
                  1: { cellWidth: 36 },
                  2: { cellWidth: 44 },
                  3: { cellWidth: 50 },
                  4: { font: 'courier', fontStyle: 'bold', fontSize: 6.5, cellWidth: 40 },
                  5: { cellWidth: 51 },
                  6: { halign: 'center', fontStyle: 'bold', cellWidth: 20 },
               },
               didParseCell: (dataCell) => {
                  if (dataCell.section === 'head') {
                     if (dataCell.column.index === 6) {
                        dataCell.cell.styles.halign = 'center';
                     }
                  }
               },
            });
         }

         // Update footer page counts on all pages
         const totalPages = doc.getNumberOfPages();
         for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(t('reports.common.page_x_of_y', { page: i, total: totalPages }), pageWidth - margin, pageHeight - 8, {
               align: 'right',
            });
         }

         doc.save(buildReportExportFilename('Equipment', metadata.dateFrom, metadata.dateTo, 'pdf', 'Usage_Logs'));
      } catch (error) {
         console.error('Failed to generate PDF report:', error);
      } finally {
         setExportingPdf(false);
      }
   };

   return (
      <div className="space-y-6">
         {/* Report Banner & Export Controls */}
         <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-light-gray shadow-xs">
            <div>
               <h2 className="text-base font-extrabold text-primary">{t('reports.equipment.equipment_usage_logs_report')}</h2>
               <p className="text-xs text-secondary mt-0.5">
                  <span>{resolvedNames.faculty}</span>
                  {' • '}
                  <span>{resolvedNames.lab}</span>
                  {' • '}
                  <span>{resolvedNames.equipment || t('reports.common.all_equipment')}</span>
                  {' • '}
                  <span>{formatDateFullMonth(metadata.dateFrom)} - {formatDateFullMonth(metadata.dateTo)}</span>
               </p>
            </div>

            {/* Export Buttons (Hidden during print) */}
            <div className="flex items-center gap-2 print:hidden">
               <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={filteredRecords.length === 0}
                  className="inline-flex items-center rounded-xl bg-teal hover:bg-green px-3.5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  title={t('reports.common.download_excel_tooltip')}
               >
                  <span>{t('reports.common.export_excel')}</span>
               </button>
               <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center rounded-xl bg-red hover:bg-red-max px-3.5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                  title={t('reports.common.export_pdf')}
               >
                  {exportingPdf && <Loader2 size={13} className="animate-spin mr-1.5" />}
                  <span>{exportingPdf ? t('reports.common.exporting_pdf') : t('reports.common.export_pdf')}</span>
               </button>
            </div>
         </div>

         {/* Visual Analytics Section */}
         <div ref={chartsContainerRef} className="space-y-6 bg-white p-2 sm:p-4 rounded-2xl">
            {/* Top 3 Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
               {/* Card 1: Total Utilization */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.equipment.total_utilization')}</p>
                  <p className="mt-1 text-2xl font-black text-primary">
                     {data.summary.total_utilization_hours.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} {t('common.hours')}
                  </p>
                  <p className="text-xs text-secondary mt-0.5">{t('reports.equipment.total_equipment_usage_duration')}</p>
               </div>

               {/* Card 2: Total Usage Sessions */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.equipment.total_usage_sessions')}</p>
                  <p className="mt-1 text-2xl font-black text-teal">
                     {data.summary.total_usage_sessions}
                  </p>
                  <p className="text-xs text-secondary mt-0.5">{t('reports.equipment.completed_sessions_recorded')}</p>
               </div>

               {/* Card 3: Total Users */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.equipment.total_users')}</p>
                  <p className="mt-1 text-2xl font-black text-indigo">
                     {data.summary.total_users}
                  </p>
                  <p className="text-xs text-secondary mt-0.5">{t('reports.equipment.unique_researchers_students')}</p>
               </div>
            </div>

            {/* Infographics Row 1: Usage Hours By Month (Vertical Bar Chart) */}
            <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
               <div className="mb-4">
                  <h3 className="text-sm font-bold text-primary">{t('reports.equipment.usage_hours_by_month')}</h3>
               </div>
               <div className="h-64 w-full">
                  {charts.usage_hours_per_month.length === 0 ? (
                     <div className="h-full flex items-center justify-center text-xs text-secondary">
                        {t('reports.equipment.no_monthly_usage_data')}
                     </div>
                  ) : (
                     <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                           data={charts.usage_hours_per_month}
                           margin={{ top: 25, right: 10, left: -20, bottom: 20 }}
                        >
                           <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                           <XAxis
                              dataKey="month"
                              tick={{ fontSize: 10, fill: '#718096' }}
                              angle={-25}
                              textAnchor="end"
                              interval={0}
                           />
                           <YAxis
                              allowDecimals={false}
                              domain={[0, (dataMax: number) => (dataMax > 0 ? Math.ceil(dataMax * 1.25) + 1 : 5)]}
                              tick={{ fontSize: 10, fill: '#718096' }}
                           />
                           <Tooltip
                              cursor={{ fill: 'rgba(0, 51, 102, 0.05)' }}
                              formatter={(value: any) => [t('reports.equipment.hours_value', { hours: Number(value).toFixed(1) }), t('reports.equipment.usage_hours')]}
                              contentStyle={{
                                 fontSize: '12px',
                                 borderRadius: '12px',
                                 borderColor: '#e0e0e0',
                                 boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                              }}
                           />
                           <Bar
                              dataKey="hours"
                              fill="#003366"
                              isAnimationActive={false}
                              radius={[6, 6, 0, 0]}
                              maxBarSize={45}
                           >
                              <LabelList
                                 dataKey="hours"
                                 position="top"
                                 offset={8}
                                 fill="#003366"
                                 fontSize={11}
                                 fontWeight={600}
                                 style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                                 formatter={(v: any) => (Number(v) > 0 ? t('reports.equipment.hours_short', { hours: Number(v).toFixed(1) }) : '')}
                              />
                           </Bar>
                        </BarChart>
                     </ResponsiveContainer>
                  )}
               </div>
            </div>

            {/* Infographics Row 2: Peak Usage Hours (Left) & Usage By User Type (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
               {/* 2nd Row Left: Peak Usage Hours (Horizontal Bar Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.equipment.peak_usage_hours')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.peak_usage_hours.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-secondary">
                           {t('reports.equipment.no_peak_usage_data')}
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <BarChart
                              data={charts.peak_usage_hours}
                              layout="vertical"
                              margin={{ top: 5, right: 45, left: 10, bottom: 5 }}
                           >
                              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
                              <XAxis
                                 type="number"
                                 allowDecimals={false}
                                 domain={[0, (dataMax: number) => (dataMax > 0 ? Math.ceil(dataMax * 1.25) + 1 : 5)]}
                                 tick={{ fontSize: 10, fill: '#718096' }}
                              />
                              <YAxis
                                 type="category"
                                 dataKey="slot"
                                 width={100}
                                 tick={{ fontSize: 10, fill: '#003366' }}
                              />
                              <Tooltip
                                 cursor={{ fill: 'rgba(13, 71, 161, 0.05)' }}
                                 formatter={(value: any) => [t('reports.equipment.sessions_count', { count: value }), t('reports.equipment.sessions')]}
                                 contentStyle={{
                                    fontSize: '12px',
                                    borderRadius: '12px',
                                    borderColor: '#e0e0e0',
                                 }}
                              />
                              <Bar
                                 dataKey="count"
                                 fill="#0d47a1"
                                 isAnimationActive={false}
                                 radius={[0, 6, 6, 0]}
                                 maxBarSize={24}
                              >
                                 <LabelList
                                    dataKey="count"
                                    position="right"
                                    offset={8}
                                    fill="#0d47a1"
                                    fontSize={11}
                                    fontWeight={600}
                                    style={{ fontSize: '11px', fontWeight: 600, fill: '#0d47a1' }}
                                    formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                                 />
                              </Bar>
                           </BarChart>
                        </ResponsiveContainer>
                     )}
                  </div>
               </div>

               {/* 2nd Row Right: Usage By User Category (Pie Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.equipment.usage_by_user_category')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.usage_by_user_type.length === 0 || !charts.usage_by_user_type.some((u) => u.count > 0) ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.equipment.no_equipment_usage_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <PieChart>
                              <Pie
                                 data={charts.usage_by_user_type}
                                 cx="32%"
                                 cy="50%"
                                 innerRadius={45}
                                 outerRadius={75}
                                 paddingAngle={2}
                                 dataKey="count"
                                 nameKey="name"
                                 isAnimationActive={false}
                              >
                                 {charts.usage_by_user_type.map((entry, index) => (
                                    <Cell
                                       key={`user-type-cell-${index}`}
                                       fill={USER_TYPE_COLORS[entry.type] || '#718096'}
                                    />
                                 ))}
                              </Pie>
                              <Tooltip
                                 formatter={(val: any, _name: any, item: any) => [
                                    t('reports.equipment.sessions_pct', { count: val, pct: item.payload.percentage }),
                                    item.payload.name,
                                 ]}
                                 contentStyle={{
                                    fontSize: '12px',
                                    borderRadius: '12px',
                                    borderColor: '#e0e0e0',
                                 }}
                              />
                              <Legend
                                 layout="vertical"
                                 align="right"
                                 verticalAlign="middle"
                                 iconType="circle"
                                 iconSize={8}
                                 wrapperStyle={{
                                    lineHeight: '24px',
                                    overflow: 'visible',
                                    paddingLeft: '10px',
                                 }}
                                 formatter={(val, entry: any) => {
                                    const item =
                                       charts.usage_by_user_type.find(
                                          (u) => u.name === val || u.type === val,
                                       ) || entry?.payload;
                                    const count = item?.count ?? 0;
                                    const pct = item?.percentage ?? 0;
                                    return (
                                       <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                          <span className="w-40 sm:w-44 font-medium text-primary whitespace-nowrap" title={val}>
                                             {val}
                                          </span>
                                          <span className="font-bold text-primary tabular-nums text-right min-w-[24px]">
                                             {count}
                                          </span>
                                          <span className="text-secondary font-normal ml-1.5 tabular-nums text-right min-w-[42px]">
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
            </div>
         </div>

         {/* Usage Logs Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.common.type_usage_logs')}</h3>
               </div>

               {/* Inline Table Search (Hidden during print) */}
               <div className="relative min-w-[300px] print:hidden">
                  <input
                     type="text"
                     value={tableSearch}
                     onChange={(e) => {
                        setTableSearch(e.target.value);
                        setPage(1);
                     }}
                     placeholder={t('reports.equipment.search_usage_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.equipment.no_equipment_usage_logs')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-4">{t('common.date')}</th>
                           <th className="px-4 py-4">{t('reports.common.time')}</th>
                           <th className="px-4 py-4">{t('common.laboratory')}</th>
                           <th className="px-4 py-4">{t('equipment.common.equipment')}</th>
                           <th className="px-4 py-4">{t('booking.common.booking_id')}</th>
                           <th className="px-4 py-4">{t('common.user')}</th>
                           <th className="px-4 py-4 text-center">{t('common.hours')}</th>
                        </tr>
                     </thead>
                     {/* On screen view (paginated) */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                        {paginatedRecords.map((r) => (
                           <tr key={r.booking_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date)}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap text-primary font-medium">
                                 {r.time}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap">
                                 <CopyableId id={r.booking_id} />
                              </td>
                              <td className="px-4 py-4 align-middle">
                                 <div className="font-semibold text-primary">
                                    {r.user}
                                 </div>
                                 {r.user_email && (
                                    <div className="text-[11px] text-secondary mt-0.5">
                                       {r.user_email}
                                    </div>
                                 )}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-bold text-primary whitespace-nowrap">
                                 {r.hours.toFixed(1)}
                              </td>
                           </tr>
                        ))}
                     </tbody>

                     {/* Full print view across pages */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                        {filteredRecords.map((r) => (
                           <tr key={'print-' + r.booking_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date)}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap text-primary font-medium">
                                 {r.time}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap">
                                 <CopyableId id={r.booking_id} />
                              </td>
                              <td className="px-4 py-4 align-middle">
                                 <div className="font-semibold text-primary">
                                    {r.user}
                                 </div>
                                 {r.user_email && (
                                    <div className="text-[11px] text-secondary mt-0.5">
                                       {r.user_email}
                                    </div>
                                 )}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-bold text-primary whitespace-nowrap">
                                 {r.hours.toFixed(1)}
                              </td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            )}

            {/* Pagination Footer (Hidden during print) */}
            {filteredRecords.length > pageSize && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30 print:hidden">
                  <TablePagination
                     page={page}
                     pageSize={pageSize}
                     total={filteredRecords.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>
      </div>
   );
};

export default EquipmentUsageLogsReportView;
