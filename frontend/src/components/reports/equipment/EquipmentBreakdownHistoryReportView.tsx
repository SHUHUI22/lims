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
import type { EquipmentBreakdownHistoryReportResponse } from '../../../services/reports';
import TablePagination from '../../equipment/tabs/shared/TablePagination';
import {
   formatDateFullMonth,
   formatDateCsv,
   buildReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type ActiveReportMeta,
} from '../common/reportUtils';
import { formatDate } from '../../../utils/dateUtils';
import { localizeMonths } from '../common/reportLabels';

interface EquipmentBreakdownHistoryReportViewProps {
   data: EquipmentBreakdownHistoryReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
      lab: string;
      equipment?: string;
   };
}

const STATUS_COLORS: Record<string, string> = {
   RESOLVED: '#009688', // teal
   ONGOING: '#f57c00',  // orange
};

const getStatusBadgeStyle = (status: string) => {
   switch (status?.toUpperCase()) {
      case 'RESOLVED':
         return 'bg-light-teal text-teal border-teal/20';
      case 'ONGOING':
      case 'PENDING':
      default:
         return 'bg-light-orange text-orange border-orange/20';
   }
};

const formatStatusTitleCase = (
   status: string,
   t: (key: string) => string,
   statusLabel?: string
) => {
   switch (status?.toUpperCase()) {
      case 'RESOLVED':
         return t('equipment.breakdown.resolved');
      case 'ONGOING':
      case 'PENDING':
         return t('common.ongoing');
      default:
         return statusLabel || (status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase() : '—');
   }
};

export const EquipmentBreakdownHistoryReportView: React.FC<EquipmentBreakdownHistoryReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t, i18n } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         records_by_month: localizeMonths(data.charts.records_by_month, i18n.language),
      }),
      [data.charts, i18n.language]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;

   const isSpecificEquipment = Boolean(metadata.equipment && metadata.equipment !== 'ALL');

   // Filtered Breakdown Records for Table Search
   const filteredRecords = useMemo(() => {
      if (!data?.records) return [];
      if (!tableSearch.trim()) return data.records;
      const q = tableSearch.toLowerCase().trim();
      return data.records.filter(
         (r) =>
            r.equipment.toLowerCase().includes(q) ||
            r.laboratory.toLowerCase().includes(q) ||
            r.issue.toLowerCase().includes(q) ||
            r.action_taken.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q) ||
            r.status_label.toLowerCase().includes(q)
      );
   }, [data?.records, tableSearch]);

   // Pagination
   const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
   const paginatedRecords = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredRecords.slice(start, start + pageSize);
   }, [filteredRecords, page, pageSize]);

   // Export as Excel
   const handleExportExcel = () => {
      // the Export button is disabled when there are no records
      const headers = [
         t('equipment.breakdown.date_reported'),
         t('common.laboratory'),
         t('equipment.common.equipment'),
         t('common.issue'),
         t('equipment.breakdown.action_taken'),
         t('equipment.breakdown.resolved_date'),
         t('reports.equipment.days_to_resolve'),
         t('common.status'),
      ];

      const rows = filteredRecords.map((r) => {
         const daysText =
            r.days_to_resolve !== null
               ? r.days_to_resolve === 1
                  ? t('reports.equipment.one_day')
                  : t('reports.equipment.days_count', { count: r.days_to_resolve })
               : '-';
         const actionTakenText = (!r.action_taken || r.action_taken === '—' || r.action_taken === '-') ? '-' : r.action_taken;
         return [
            formatDateCsv(r.date_reported),
            r.laboratory || '',
            r.equipment || '',
            r.issue || '',
            actionTakenText,
            r.resolved_date ? formatDateCsv(r.resolved_date) : '-',
            daysText,
            formatStatusTitleCase(r.status, t, r.status_label),
         ];
      });

      downloadXlsxWorkbook(
         [{ name: t('equipment.common.breakdown_history'), headers, rows }],
         buildReportExportFilename(
            'Equipment',
            metadata.dateFrom,
            metadata.dateTo,
            'xlsx',
            'Breakdown_History'
         )
      );
   };

   // Export as PDF
   const handleExportPdf = async () => {
      if (!chartsContainerRef.current) return;
      try {
         setExportingPdf(true);

         const doc = new jsPDF('landscape', 'mm', 'a4');
         const pageWidth = doc.internal.pageSize.getWidth();
         const pageHeight = doc.internal.pageSize.getHeight();
         const margin = 14;

         // Load Universiti Malaya Logo
         let logoWidth = 0;
         try {
            const logoImg = new Image();
            logoImg.src = logo;
            await new Promise((resolve) => {
               logoImg.onload = resolve;
               logoImg.onerror = resolve;
            });
            if (logoImg.width) {
               const logoHeight = 13;
               logoWidth = (logoImg.width * logoHeight) / logoImg.height;
               doc.addImage(logoImg, 'PNG', margin, 10, logoWidth, logoHeight);
            }
         } catch (e) {
            console.error('Failed to load logo for PDF:', e);
            doc.setFontSize(14);
            doc.setTextColor(0, 51, 102);
            doc.setFont('helvetica', 'bold');
            doc.text('UNIVERSITI MALAYA', margin, 18);
            logoWidth = 48;
         }

         // Title beside logo: Equipment Breakdown History Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.equipment.breakdown_history_report'), margin + logoWidth + 9, 18.5);

         // Top Right: Generated On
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

         // Wait brief moment to ensure all SVG charts are settled
         await new Promise((resolve) => setTimeout(resolve, 100));

         // Capture Infographics Canvas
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
            doc.text(t('reports.common.type_breakdown_history'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.equipment.equipment_breakdown_count', { count: filteredRecords.length }),
               margin,
               21
            );

            const tableHeaders = [
               t('equipment.breakdown.date_reported'),
               t('common.laboratory'),
               t('equipment.common.equipment'),
               t('common.issue'),
               t('equipment.breakdown.action_taken'),
               t('equipment.breakdown.resolved_date'),
               t('reports.equipment.days_to_resolve'),
               t('common.status'),
            ];

            const tableData = filteredRecords.map((r) => [
               formatDateFullMonth(r.date_reported),
               r.laboratory,
               r.equipment,
               r.issue,
               (!r.action_taken || r.action_taken === '—' || r.action_taken === '-') ? '-' : r.action_taken,
               r.resolved_date ? formatDateFullMonth(r.resolved_date) : '-',
               r.days_to_resolve !== null
                  ? r.days_to_resolve === 1
                     ? t('reports.equipment.one_day')
                     : t('reports.equipment.days_count', { count: r.days_to_resolve })
                  : '-',
               formatStatusTitleCase(r.status, t, r.status_label),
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
                  0: { cellWidth: 26 },
                  1: { cellWidth: 36 },
                  2: { cellWidth: 38 },
                  3: { cellWidth: 50 },
                  4: { cellWidth: 50 },
                  5: { cellWidth: 26 },
                  6: { halign: 'center', cellWidth: 22 },
                  7: { halign: 'center', fontStyle: 'bold', cellWidth: 25 },
               },
               didParseCell: (dataCell) => {
                  if (dataCell.section === 'head') {
                     if (dataCell.column.index === 6 || dataCell.column.index === 7) {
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

         doc.save(
            buildReportExportFilename(
               'Equipment',
               metadata.dateFrom,
               metadata.dateTo,
               'pdf',
               'Breakdown_History'
            )
         );
      } catch (error) {
         console.error('Failed to generate PDF report:', error);
      } finally {
         setExportingPdf(false);
      }
   };

   // Chart: Breakdown Records By Month (Vertical Bar Chart) Component
   const renderRecordsByMonthChart = (heightClass = 'h-60') => {
      return (
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
            <div className="mb-4">
               <h3 className="text-sm font-bold text-primary">{t('reports.equipment.breakdown_records_by_month')}</h3>
            </div>
            <div className={`${heightClass} w-full`}>
               {charts.records_by_month.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                     <Inbox size={32} className="opacity-40 text-primary mb-1" />
                     <p className="text-xs text-secondary">{t('reports.equipment.no_breakdown_incidents')}</p>
                  </div>
               ) : (
                  <ResponsiveContainer width="100%" height="100%">
                     <BarChart
                        data={charts.records_by_month}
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
                           formatter={(value: any) => [t('reports.equipment.incidents_count', { count: value }), t('reports.equipment.incidents')]}
                           contentStyle={{
                              fontSize: '12px',
                              borderRadius: '12px',
                              borderColor: '#e0e0e0',
                           }}
                        />
                        <Bar
                           dataKey="count"
                           fill="#003366"
                           isAnimationActive={false}
                           radius={[6, 6, 0, 0]}
                           maxBarSize={36}
                        >
                           <LabelList
                              dataKey="count"
                              position="top"
                              fill="#003366"
                              fontSize={11}
                              fontWeight={600}
                              style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                              formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                           />
                        </Bar>
                     </BarChart>
                  </ResponsiveContainer>
               )}
            </div>
         </div>
      );
   };

   // Chart: Breakdowns By Equipment (Horizontal Bar Chart: Top 5) Component
   const renderBreakdownsByEquipmentChart = () => (
      <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
         <div className="mb-4">
            <h3 className="text-sm font-bold text-primary">{t('reports.equipment.breakdowns_by_equipment')}</h3>
         </div>
         <div className="h-64 w-full">
            {charts.breakdowns_by_equipment.length === 0 ? (
               <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.equipment.no_equipment_breakdown_data')}</p>
               </div>
            ) : (
               <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                     data={charts.breakdowns_by_equipment}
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
                        dataKey="equipment"
                        width={130}
                        tick={{ fontSize: 10, fill: '#003366' }}
                     />
                     <Tooltip
                        cursor={{ fill: 'rgba(0, 51, 102, 0.05)' }}
                        formatter={(value: any) => [t('reports.equipment.incidents_count', { count: value }), t('reports.equipment.incidents')]}
                        contentStyle={{
                           fontSize: '12px',
                           borderRadius: '12px',
                           borderColor: '#e0e0e0',
                        }}
                     />
                     <Bar
                        dataKey="count"
                        fill="#003366"
                        isAnimationActive={false}
                        radius={[0, 6, 6, 0]}
                        maxBarSize={22}
                     >
                        <LabelList
                           dataKey="count"
                           position="right"
                           offset={8}
                           fill="#003366"
                           fontSize={11}
                           fontWeight={600}
                           style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                           formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                        />
                     </Bar>
                  </BarChart>
               </ResponsiveContainer>
            )}
         </div>
      </div>
   );

   // Chart: Breakdown Status (Pie / Donut Chart: Ongoing vs Resolved) Component
   const renderBreakdownStatusChart = (heightClass = 'h-64') => {
      const totalIncidents = charts.breakdown_status.reduce((sum, item) => sum + item.count, 0);

      return (
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
            <div className="mb-4">
               <h3 className="text-sm font-bold text-primary">{t('reports.equipment.breakdown_status')}</h3>
            </div>
            <div className={`${heightClass} w-full`}>
               {totalIncidents === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                     <Inbox size={32} className="opacity-40 text-primary mb-1" />
                     <p className="text-xs text-secondary">{t('reports.equipment.no_breakdown_status_data')}</p>
                  </div>
               ) : (
                  <ResponsiveContainer width="100%" height="100%">
                     <PieChart>
                        <Pie
                           data={charts.breakdown_status}
                           cx="35%"
                           cy="50%"
                           innerRadius={45}
                           outerRadius={75}
                           paddingAngle={2}
                           dataKey="count"
                           nameKey="name"
                           isAnimationActive={false}
                        >
                           {charts.breakdown_status.map((entry, index) => (
                              <Cell
                                 key={`status-cell-${index}`}
                                 fill={STATUS_COLORS[entry.status] || '#718096'}
                              />
                           ))}
                        </Pie>
                        <Tooltip
                           formatter={(val: any, _name: any, item: any) => [
                              `${t('reports.equipment.incidents_count', { count: val })} (${item.payload.percentage}%)`,
                              formatStatusTitleCase(item.payload.status, t, item.payload.name),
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
                                 charts.breakdown_status.find(
                                    (u) => u.name === val || u.status === val
                                 ) || entry?.payload;
                              const count = item?.count ?? 0;
                              const pct = item?.percentage ?? 0;
                              const label = formatStatusTitleCase(item?.status || val, t, item?.name || val);
                              return (
                                 <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                    <span className="w-24 sm:w-28 font-medium text-primary whitespace-nowrap" title={label}>
                                       {label}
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
      );
   };

   // Chart: Breakdown Resolution Time (Horizontal Bar Chart) Component (Specific Equipment)
   const renderResolutionTimeChart = (heightClass = 'h-64') => {
      const totalResolved = charts.resolution_time.reduce((sum, item) => sum + item.count, 0);

      return (
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
            <div className="mb-4">
               <h3 className="text-sm font-bold text-primary">{t('reports.equipment.breakdown_resolution_time')}</h3>
            </div>
            <div className={`${heightClass} w-full`}>
               {totalResolved === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-secondary">
                     {t('reports.equipment.no_resolved_breakdowns')}
                  </div>
               ) : (
                  <ResponsiveContainer width="100%" height="100%">
                     <BarChart
                        data={charts.resolution_time}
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
                           dataKey="range"
                           width={95}
                           tick={{ fontSize: 10, fill: '#003366' }}
                        />
                        <Tooltip
                           cursor={{ fill: 'rgba(0, 51, 102, 0.05)' }}
                           formatter={(value: any) => [t('reports.equipment.incidents_count', { count: value }), t('reports.equipment.resolved_incidents')]}
                           contentStyle={{
                              fontSize: '12px',
                              borderRadius: '12px',
                              borderColor: '#e0e0e0',
                           }}
                        />
                        <Bar
                           dataKey="count"
                           fill="#003366"
                           isAnimationActive={false}
                           radius={[0, 6, 6, 0]}
                           maxBarSize={22}
                        >
                           <LabelList
                              dataKey="count"
                              position="right"
                              offset={8}
                              fill="#003366"
                              fontSize={11}
                              fontWeight={600}
                              style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                              formatter={(v: any) => (Number(v) > 0 ? String(v) : '')}
                           />
                        </Bar>
                     </BarChart>
                  </ResponsiveContainer>
               )}
            </div>
         </div>
      );
   };

   return (
      <div className="space-y-6">
         {/* Report Banner & Export Controls */}
         <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-light-gray shadow-xs">
            <div>
               <h2 className="text-base font-extrabold text-primary">{t('reports.equipment.breakdown_history_report')}</h2>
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
                  disabled={!filteredRecords.length}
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

         {/* Executive Section: Infographics (Captured for PDF Page 1) */}
         <div ref={chartsContainerRef} className="space-y-4 bg-white p-2 sm:p-4 rounded-2xl">
            {isSpecificEquipment ? (
               /* Case B: When specific equipment is selected:
                  Make Breakdown Records By Month and Breakdown Resolution Time same row */
               <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
                  {renderRecordsByMonthChart('h-64')}
                  {renderResolutionTimeChart('h-64')}
               </div>
            ) : (
               /* Case A: When All Equipment is selected:
                  1st row: Breakdown Records By Month (Full Width)
                  2nd row: Left: Breakdowns By Equipment, Right: Breakdown Status */
               <>
                  <div>
                     {renderRecordsByMonthChart('h-60')}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
                     {renderBreakdownsByEquipmentChart()}
                     {renderBreakdownStatusChart('h-64')}
                  </div>
               </>
            )}
         </div>

         {/* Breakdown History Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.common.type_breakdown_history')}</h3>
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
                     placeholder={t('reports.equipment.search_breakdown_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.equipment.no_breakdown_records')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-4">{t('equipment.breakdown.date_reported')}</th>
                           <th className="px-4 py-4">{t('common.laboratory')}</th>
                           <th className="px-4 py-4">{t('equipment.common.equipment')}</th>
                           <th className="px-4 py-4">{t('common.issue')}</th>
                           <th className="px-4 py-4">{t('equipment.breakdown.action_taken')}</th>
                           <th className="px-4 py-4">{t('equipment.breakdown.resolved_date')}</th>
                           <th className="px-4 py-4 text-center">{t('reports.equipment.days_to_resolve')}</th>
                           <th className="px-4 py-4 text-center">{t('common.status')}</th>
                        </tr>
                     </thead>
                     {/* On screen view (paginated) */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                        {paginatedRecords.map((r) => (
                           <tr key={r.breakdown_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date_reported)}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
                              </td>
                              <td className="px-4 py-4 align-middle text-primary font-medium max-w-[220px] truncate leading-snug" title={r.issue}>
                                 {r.issue}
                              </td>
                              <td className="px-4 py-4 align-middle text-secondary font-medium max-w-[220px] truncate leading-snug" title={r.action_taken}>
                                 {(!r.action_taken || r.action_taken === '—' || r.action_taken === '-') ? '—' : r.action_taken}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {r.resolved_date ? formatDateFullMonth(r.resolved_date) : '—'}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.days_to_resolve !== null
                                    ? r.days_to_resolve === 1
                                       ? t('reports.equipment.one_day')
                                       : t('reports.equipment.days_count', { count: r.days_to_resolve })
                                    : '—'}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getStatusBadgeStyle(
                                       r.status
                                    )}`}
                                 >
                                    {formatStatusTitleCase(r.status, t, r.status_label)}
                                 </span>
                              </td>
                           </tr>
                        ))}
                     </tbody>

                     {/* Full print view across pages */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                        {filteredRecords.map((r) => (
                           <tr key={'print-' + r.breakdown_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date_reported)}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
                              </td>
                              <td className="px-4 py-4 align-middle text-primary font-medium max-w-[220px] truncate leading-snug">
                                 {r.issue}
                              </td>
                              <td className="px-4 py-4 align-middle text-secondary font-medium max-w-[220px] truncate leading-snug">
                                 {(!r.action_taken || r.action_taken === '—' || r.action_taken === '-') ? '—' : r.action_taken}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {r.resolved_date ? formatDateFullMonth(r.resolved_date) : '—'}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.days_to_resolve !== null
                                    ? r.days_to_resolve === 1
                                       ? t('reports.equipment.one_day')
                                       : t('reports.equipment.days_count', { count: r.days_to_resolve })
                                    : '—'}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getStatusBadgeStyle(
                                       r.status
                                    )}`}
                                 >
                                    {formatStatusTitleCase(r.status, t, r.status_label)}
                                 </span>
                              </td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            )}

            {/* Pagination Controls */}
            {filteredRecords.length > 0 && (
               <TablePagination
                  page={page}
                  pageSize={pageSize}
                  total={filteredRecords.length}
                  onPageChange={setPage}
                  onPrev={() => setPage((p) => Math.max(1, p - 1))}
                  onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
               />
            )}
         </div>
      </div>
   );
};

export default EquipmentBreakdownHistoryReportView;
