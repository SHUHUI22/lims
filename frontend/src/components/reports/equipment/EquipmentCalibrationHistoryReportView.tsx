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
import type { EquipmentCalibrationHistoryReportResponse } from '../../../services/reports';
import TablePagination from '../../equipment/tabs/shared/TablePagination';
import {
   formatDateFullMonth,
   formatDateCsv,
   buildReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type ActiveReportMeta,
} from '../common/reportUtils';
import CopyableId from '../common/CopyableId';
import { formatDate } from '../../../utils/dateUtils';
import { localizeMonths } from '../common/reportLabels';

interface EquipmentCalibrationHistoryReportViewProps {
   data: EquipmentCalibrationHistoryReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
      lab: string;
      equipment?: string;
   };
}

const STATUS_COLORS: Record<string, string> = {
   VALID: '#009688',    // teal
   DUE_SOON: '#f59e0b', // amber
   EXPIRED: '#ef4444',  // red
};

const getCalibrationBadgeStyle = (status: string) => {
   switch (status) {
      case 'VALID':
         return 'bg-light-teal text-teal border-teal/20';
      case 'DUE_SOON':
         return 'bg-light-yellow text-amber-800 border-yellow/30';
      case 'EXPIRED':
      default:
         return 'bg-light-red text-red border-red/20';
   }
};

const formatCalibrationStatusLabel = (
   status: string,
   t: (key: string) => string,
   statusLabel?: string
) => {
   switch (status?.toUpperCase()) {
      case 'VALID':
         return t('equipment.calibration.valid');
      case 'DUE_SOON':
         return t('reports.equipment.due_soon');
      case 'EXPIRED':
         return t('common.status_expired');
      default:
         return statusLabel || (status ? status.charAt(0).toUpperCase() + status.slice(1).toLowerCase() : '—');
   }
};

export const EquipmentCalibrationHistoryReportView: React.FC<EquipmentCalibrationHistoryReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t, i18n } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         activities_by_month: localizeMonths(data.charts.activities_by_month, i18n.language),
      }),
      [data.charts, i18n.language]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;

   const isSpecificEquipment = Boolean(metadata.equipment && metadata.equipment !== 'ALL');

   // Filtered Calibration Records for Table Search
   const filteredRecords = useMemo(() => {
      if (!data?.records) return [];
      if (!tableSearch.trim()) return data.records;
      const q = tableSearch.toLowerCase().trim();
      return data.records.filter(
         (r) =>
            r.equipment.toLowerCase().includes(q) ||
            r.laboratory.toLowerCase().includes(q) ||
            r.calibrated_by.toLowerCase().includes(q) ||
            r.certificate_no.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q) ||
            r.status_label.toLowerCase().includes(q) ||
            r.date.includes(q) ||
            r.next_calibration.includes(q)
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
         t('equipment.calibration.date_calibrated'),
         t('common.laboratory'),
         t('equipment.common.equipment'),
         t('equipment.calibration.calibrated_by'),
         t('equipment.calibration.certificate_no'),
         t('equipment.calibration.next_calibration'),
         t('common.status'),
      ];

      const rows = filteredRecords.map((r) => [
         formatDateCsv(r.date),
         r.laboratory,
         r.equipment,
         r.calibrated_by,
         r.certificate_no,
         formatDateCsv(r.next_calibration),
         formatCalibrationStatusLabel(r.status, t, r.status_label),
      ]);

      downloadXlsxWorkbook(
         [{ name: t('equipment.common.calibration_history'), headers, rows }],
         buildReportExportFilename(
            'Equipment',
            metadata.dateFrom,
            metadata.dateTo,
            'xlsx',
            'Calibration_History'
         )
      );
   };

   // Export as PDF
   const handleExportPdf = async () => {
      if (!chartsContainerRef.current) return;
      setExportingPdf(true);

      try {
         const doc = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4',
         });

         const pageWidth = doc.internal.pageSize.getWidth();
         const pageHeight = doc.internal.pageSize.getHeight();
         const margin = 14;

         // Load Universiti Malaya logo
         let logoWidth = 42;
         const logoHeight = 12;
         try {
            const img = new Image();
            img.src = logo;
            await new Promise((resolve, reject) => {
               img.onload = resolve;
               img.onerror = reject;
            });
            const imgAspect = img.width / img.height;
            logoWidth = logoHeight * imgAspect;
            doc.addImage(img, 'PNG', margin, 10, logoWidth, logoHeight);
         } catch {
            doc.setFontSize(14);
            doc.setTextColor(0, 51, 102);
            doc.setFont('helvetica', 'bold');
            doc.text('UNIVERSITI MALAYA', margin, 18);
            logoWidth = 48;
         }

         // Title beside logo: Equipment Calibration History Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.equipment.calibration_history_report'), margin + logoWidth + 9, 18.5);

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
            doc.text(t('reports.common.type_calibration_history'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.equipment.equipment_calibration_count', { count: filteredRecords.length }),
               margin,
               21
            );

            const tableHeaders = [
               t('equipment.calibration.date_calibrated'),
               t('common.laboratory'),
               t('equipment.common.equipment'),
               t('equipment.calibration.calibrated_by'),
               t('equipment.calibration.certificate_no'),
               t('equipment.calibration.next_calibration'),
               t('common.status'),
            ];

            const tableData = filteredRecords.map((r) => [
               formatDateFullMonth(r.date),
               r.laboratory,
               r.equipment,
               r.calibrated_by,
               r.certificate_no,
               formatDateFullMonth(r.next_calibration),
               formatCalibrationStatusLabel(r.status, t, r.status_label),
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
                  1: { cellWidth: 46 },
                  2: { cellWidth: 54 },
                  3: { cellWidth: 42 },
                  4: { font: 'courier', fontStyle: 'bold', cellWidth: 37 },
                  5: { cellWidth: 32 },
                  6: { halign: 'center', fontStyle: 'bold', cellWidth: 30 },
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
         const totalDocPages = doc.getNumberOfPages();
         for (let i = 1; i <= totalDocPages; i++) {
            doc.setPage(i);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(t('reports.common.page_x_of_y', { page: i, total: totalDocPages }), pageWidth - margin, pageHeight - 8, {
               align: 'right',
            });
         }

         doc.save(
            buildReportExportFilename(
               'Equipment',
               metadata.dateFrom,
               metadata.dateTo,
               'pdf',
               'Calibration_History'
            )
         );
      } catch (err) {
         console.error('Failed to generate PDF:', err);
      } finally {
         setExportingPdf(false);
      }
   };

   // Chart: Calibration Activities By Month Component
   const renderActivitiesByMonthChart = (heightClass = 'h-64') => (
      <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
         <div className="mb-4">
            <h3 className="text-sm font-bold text-primary">{t('reports.equipment.calibration_activities_by_month')}</h3>
         </div>
         <div className={`${heightClass} w-full`}>
            {charts.activities_by_month.length === 0 ? (
               <div className="h-full flex items-center justify-center text-xs text-secondary">
                  {t('reports.equipment.no_calibration_activities')}
               </div>
            ) : (
               <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                     data={charts.activities_by_month}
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
                        formatter={(value: any) => [t('reports.equipment.activities_count', { count: value }), t('reports.equipment.activities')]}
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

   // Chart: Calibration Status Breakdown (Donut Chart) Component
   const renderStatusBreakdownChart = (heightClass = 'h-64') => {
      const totalEvaluated = charts.status_breakdown.reduce((sum, item) => sum + item.count, 0);

      return (
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
            <div className="mb-4">
               <h3 className="text-sm font-bold text-primary">{t('reports.equipment.calibration_status_breakdown')}</h3>
            </div>
            <div className={`${heightClass} w-full`}>
               {totalEvaluated === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                     <Inbox size={32} className="opacity-40 text-primary mb-1" />
                     <p className="text-xs text-secondary">{t('reports.equipment.no_calibration_status_data')}</p>
                  </div>
               ) : (
                  <ResponsiveContainer width="100%" height="100%">
                     <PieChart>
                        <Pie
                           data={charts.status_breakdown}
                           cx="30%"
                           cy="50%"
                           innerRadius={45}
                           outerRadius={75}
                           paddingAngle={2}
                           dataKey="count"
                           nameKey="name"
                           isAnimationActive={false}
                        >
                           {charts.status_breakdown.map((entry, index) => (
                              <Cell
                                 key={`status-cell-${index}`}
                                 fill={STATUS_COLORS[entry.status] || '#718096'}
                              />
                           ))}
                        </Pie>
                        <Tooltip
                           formatter={(val: any, _name: any, item: any) => [
                              t('reports.equipment.equipment_count', { count: val, pct: item.payload.percentage }),
                              formatCalibrationStatusLabel(item.payload.status, t, item.payload.name),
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
                                 charts.status_breakdown.find(
                                    (u) => u.name === val || u.status === val
                                 ) || entry?.payload;
                              const count = item?.count ?? 0;
                              const pct = item?.percentage ?? 0;
                              const label = formatCalibrationStatusLabel(item?.status || val, t, item?.name || val);
                              return (
                                 <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                    <span className="w-36 sm:w-40 font-medium text-primary whitespace-nowrap" title={label}>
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

   // 2nd Row Right: Next Calibration Due List (All Equipment: Top 4)
   const renderNextCalibrationDueSection = () => {
      const list = charts.next_calibration_due || [];

      return (
         <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
            <div className="mb-2">
               <h3 className="text-sm font-bold text-primary">{t('reports.equipment.next_calibration_due')}</h3>
            </div>

            <div className="next-cal-due-list h-64 flex flex-col justify-between divide-y divide-light-gray overflow-hidden">
               {list.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                     <Inbox size={32} className="opacity-40 text-primary mb-1" />
                     <p className="text-xs text-secondary">{t('reports.equipment.no_upcoming_calibrations')}</p>
                  </div>
               ) : (
                  list.map((item) => {
                     const isOverdue = item.diff_days < 0;
                     const isDueSoon = item.diff_days >= 0 && item.diff_days <= 30;

                     return (
                        <div
                           key={item.equipment_id}
                           className="py-1.5 flex items-center justify-between gap-3 first:pt-0.5 last:pb-0.5"
                        >
                           <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-primary truncate leading-normal pb-0.5" title={item.equipment_name}>
                                 {item.equipment_name}
                              </p>
                              <p className="text-[11px] font-medium text-secondary truncate leading-normal mt-0.5 pb-0.5">
                                 {item.laboratory}
                              </p>
                           </div>
                           <div className="text-right shrink-0">
                              <p className="text-xs font-semibold text-primary font-mono leading-normal pb-0.5">
                                 {formatDateFullMonth(item.next_calibration)}
                              </p>
                              <p
                                 className={`text-[11px] font-bold mt-0.5 leading-normal ${isOverdue
                                    ? 'text-red'
                                    : isDueSoon
                                       ? 'text-orange'
                                       : 'text-teal'
                                    }`}
                              >
                                 {item.diff_days < 0
                                    ? t('reports.equipment.days_overdue', { count: Math.abs(item.diff_days) })
                                    : item.diff_days === 0
                                      ? t('reports.equipment.due_today')
                                      : t('reports.equipment.days_left', { count: item.diff_days })}
                              </p>
                           </div>
                        </div>
                     );
                  })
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
               <h2 className="text-base font-extrabold text-primary">{t('reports.equipment.calibration_history_report')}</h2>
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
                  Make Calibration Activities By Month and Calibration Status Breakdown same row */
               <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
                  {renderActivitiesByMonthChart('h-64')}
                  {renderStatusBreakdownChart('h-64')}
               </div>
            ) : (
               /* Case A: When All Equipment is selected:
                  1st row: Calibration Activities By Month (Full Width)
                  2nd row: Left: Calibration Status Breakdown, Right: Next Calibration Due (Top 4) */
               <>
                  <div>
                     {renderActivitiesByMonthChart('h-60')}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
                     {renderStatusBreakdownChart('h-64')}
                     {renderNextCalibrationDueSection()}
                  </div>
               </>
            )}
         </div>

         {/* Equipment Calibration History Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.common.type_calibration_history')}</h3>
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
                     placeholder={t('reports.equipment.search_calibration_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.equipment.no_calibration_records')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-4">{t('equipment.calibration.date_calibrated')}</th>
                           <th className="px-4 py-4">{t('common.laboratory')}</th>
                           <th className="px-4 py-4">{t('equipment.common.equipment')}</th>
                           <th className="px-4 py-4">{t('equipment.calibration.calibrated_by')}</th>
                           <th className="px-4 py-4">{t('equipment.calibration.certificate_no')}</th>
                           <th className="px-4 py-4">{t('equipment.calibration.next_calibration')}</th>
                           <th className="px-4 py-4 text-center">{t('common.status')}</th>
                        </tr>
                     </thead>
                     {/* On screen view (paginated) */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                        {paginatedRecords.map((r) => (
                           <tr key={r.calibration_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date)}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary whitespace-nowrap">
                                 {r.calibrated_by}
                              </td>
                              <td className="px-4 py-4 align-middle font-mono text-xs whitespace-nowrap font-semibold text-primary">
                                 <CopyableId id={r.certificate_no} length={12} />
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.next_calibration)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getCalibrationBadgeStyle(
                                       r.status
                                    )}`}
                                 >
                                    {formatCalibrationStatusLabel(r.status, t, r.status_label)}
                                 </span>
                              </td>
                           </tr>
                        ))}
                     </tbody>

                     {/* Full print view across pages */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                        {filteredRecords.map((r) => (
                           <tr key={'print-' + r.calibration_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date)}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary whitespace-nowrap">
                                 {r.calibrated_by}
                              </td>
                              <td className="px-4 py-4 align-middle font-mono text-xs whitespace-nowrap font-semibold text-primary">
                                 {r.certificate_no}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.next_calibration)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getCalibrationBadgeStyle(
                                       r.status
                                    )}`}
                                 >
                                    {formatCalibrationStatusLabel(r.status, t, r.status_label)}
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

export default EquipmentCalibrationHistoryReportView;
