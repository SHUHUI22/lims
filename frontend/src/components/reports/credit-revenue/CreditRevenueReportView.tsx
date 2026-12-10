import React, { useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import logo from '../../../assets/logo.png';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Search, Inbox, Loader2, Info } from 'lucide-react';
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
import type { CreditRevenueReportResponse, UserCreditBalanceRecordItem } from '../../../services/reports';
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
import { creditUserCategoryLabel, localizeMonths, localizeNames } from '../common/reportLabels';

interface CreditRevenueReportViewProps {
   data: CreditRevenueReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
   };
}

const USER_TYPE_COLORS: Record<string, string> = {
   'Undergraduate': '#003366',
   'PG Coursework': '#009688',
   'PG Research': '#2e7d32',
   'Staff': '#d4af37',
   'Other': '#718096',
   'UG_STUDENT': '#003366',
   'PG_COURSEWORK_STUDENT': '#009688',
   'PG_RESEARCH_STUDENT': '#2e7d32',
   'STAFF': '#d4af37',
   'OTHER': '#718096',
};

const UTILIZATION_COLORS: Record<string, string> = {
   'Granted': '#003366',
   'Consumed': '#f57c00',
   'Remaining Active Balance': '#009688',
   'Expired': '#d32f2f',
   'GRANTED': '#003366',
   'CONSUMED': '#f57c00',
   'REMAINING_ACTIVE': '#009688',
   'EXPIRED': '#d32f2f',
};

export const CreditRevenueReportView: React.FC<CreditRevenueReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t, i18n } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         monthly_revenue: localizeMonths(data.charts.monthly_revenue, i18n.language),
         credit_granted_by_user_type: localizeNames(t, data.charts.credit_granted_by_user_type, 'type'),
         credit_usage_by_user_type: localizeNames(t, data.charts.credit_usage_by_user_type, 'type'),
         credit_utilization_ratio: localizeNames(t, data.charts.credit_utilization_ratio, 'key'),
      }),
      [data.charts, t, i18n.language]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;

   // Filtered User Credit Balance Records for Table Search
   const filteredRecords = useMemo(() => {
      if (!data?.records) return [];
      const baseRecords = data.records.filter((r) => r.status !== 'NO_ALLOCATION');
      if (!tableSearch.trim()) return baseRecords;
      const q = tableSearch.toLowerCase().trim();
      return baseRecords.filter(
         (r) =>
            r.user_name.toLowerCase().includes(q) ||
            r.email.toLowerCase().includes(q) ||
            r.faculty.toLowerCase().includes(q) ||
            r.department.toLowerCase().includes(q) ||
            r.user_category.toLowerCase().includes(q) ||
            creditUserCategoryLabel(t, r.user_category).toLowerCase().includes(q) ||
            r.valid_until_display.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q)
      );
   }, [data?.records, tableSearch, t]);

   // Paginated Records
   const paginatedRecords = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredRecords.slice(start, start + pageSize);
   }, [filteredRecords, page, pageSize]);

   // Helper: Format Valid Until for display in table & PDF
   const formatValidUntilDisplay = (r: UserCreditBalanceRecordItem) => {
      if (r.status === 'ACTIVE') {
         return r.valid_until ? formatDateFullMonth(r.valid_until) : t('common.active');
      }
      if (r.status === 'EXHAUSTED') return t('reports.credit_revenue.exhausted');
      if (r.status === 'EXPIRED') return t('common.status_expired');
      return t('reports.credit_revenue.no_allocation');
   };

   // Helper: Format Valid Until for CSV
   const formatValidUntilCsv = (r: UserCreditBalanceRecordItem) => {
      if (r.status === 'ACTIVE' && r.valid_until) {
         return formatDateCsv(r.valid_until);
      }
      if (r.status === 'EXHAUSTED') return t('reports.credit_revenue.exhausted');
      if (r.status === 'EXPIRED') return t('common.status_expired');
      return t('reports.credit_revenue.no_allocation');
   };

   // Export to Excel
   const handleExportExcel = () => {
      // the Export button is disabled when there are no records
      const headers = [
         t('common.user'),
         t('reports.common.user_email'),
         t('common.faculty'),
         t('common.department'),
         t('common.user_category'),
         t('reports.credit_revenue.total_allocated_rm'),
         t('reports.credit_revenue.total_used_rm'),
         t('reports.credit_revenue.remaining_balance_rm'),
         t('common.valid_until'),
      ];

      const rows = filteredRecords.map((r) => [
         r.user_name,
         r.email,
         r.faculty,
         r.department,
         creditUserCategoryLabel(t, r.user_category),
         r.total_allocated.toFixed(2),
         r.total_used.toFixed(2),
         r.remaining_balance.toFixed(2),
         formatValidUntilCsv(r),
      ]);

      downloadXlsxWorkbook(
         [{ name: t('reports.credit_revenue.credit_report'), headers, rows }],
         buildReportExportFilename('Credit', metadata.dateFrom, metadata.dateTo, 'xlsx')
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

         // Title beside logo: Credit & Revenue Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.credit_revenue.credit_report'), margin + logoWidth + 9, 18.5);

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
         const paramText = `${t('common.faculty')}: ${resolvedNames.faculty}   |   ${t('reports.common.period')}: ${periodFormatted}`;
         doc.text(paramText, margin + 4, 33.5);

         // Wait brief moment to ensure all SVG charts and labels are settled
         await new Promise((resolve) => setTimeout(resolve, 100));

         // Capture Executive Section (Summary Cards + 4 Charts)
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

         // Page 2+: User Credit Balance Records via autoTable
         if (filteredRecords.length > 0) {
            doc.addPage('a4', 'landscape');

            // Header on Page 2
            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 51, 102);
            doc.text(t('reports.credit_revenue.user_credit_balance'), margin, 15);

            doc.setFontSize(8);
            doc.setFont('helvetica', 'italic');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.credit_revenue.user_credit_balance_note'),
               margin,
               20
            );

            const tableHeaders = [
               t('common.user'),
               t('common.faculty'),
               t('common.department'),
               t('common.user_category'),
               t('reports.credit_revenue.total_allocated_rm'),
               t('reports.credit_revenue.total_used_rm'),
               t('reports.credit_revenue.remaining_balance_rm'),
               t('common.valid_until'),
            ];

            const tableData = filteredRecords.map((r) => [
               r.email ? `${r.user_name}\n${r.email}` : r.user_name,
               r.faculty,
               r.department,
               creditUserCategoryLabel(t, r.user_category),
               `RM ${Number(r.total_allocated).toFixed(2)}`,
               `RM ${Number(r.total_used).toFixed(2)}`,
               `RM ${Number(r.remaining_balance).toFixed(2)}`,
               formatValidUntilDisplay(r),
            ]);

            autoTable(doc, {
               startY: 24,
               head: [tableHeaders],
               body: tableData,
               theme: 'striped',
               margin: { top: 24, right: margin, bottom: 15, left: margin },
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
                  0: { cellWidth: 42 },
                  1: { cellWidth: 38 },
                  2: { cellWidth: 36 },
                  3: { halign: 'center', cellWidth: 30 },
                  4: { halign: 'right', fontStyle: 'bold', cellWidth: 31 },
                  5: { halign: 'right', fontStyle: 'bold', cellWidth: 28 },
                  6: { halign: 'right', fontStyle: 'bold', cellWidth: 32 },
                  7: { halign: 'center', fontStyle: 'bold', cellWidth: 36 },
               },
               didParseCell: (dataCell) => {
                  if (dataCell.section === 'head') {
                     if (dataCell.column.index === 3 || dataCell.column.index === 7) {
                        dataCell.cell.styles.halign = 'center';
                     } else if (dataCell.column.index === 4 || dataCell.column.index === 5 || dataCell.column.index === 6) {
                        dataCell.cell.styles.halign = 'right';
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

         doc.save(buildReportExportFilename('Credit', metadata.dateFrom, metadata.dateTo, 'pdf'));
      } catch (error) {
         console.error('Failed to generate PDF report:', error);
      } finally {
         setExportingPdf(false);
      }
   };

   // Valid Until pill styling
   const renderValidUntilBadge = (r: UserCreditBalanceRecordItem) => {
      if (r.status === 'ACTIVE') {
         return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-light-green text-green border border-green/20 whitespace-nowrap shadow-2xs">
               {r.valid_until ? formatDateFullMonth(r.valid_until) : t('common.active')}
            </span>
         );
      }
      if (r.status === 'EXHAUSTED') {
         return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-light-yellow text-yellow border border-yellow/20 whitespace-nowrap shadow-2xs">
               {t('reports.credit_revenue.exhausted')}
            </span>
         );
      }
      if (r.status === 'EXPIRED') {
         return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-light-red text-red border border-red/20 whitespace-nowrap shadow-2xs">
               {t('common.status_expired')}
            </span>
         );
      }
      return (
         <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap shadow-2xs">
            {t('reports.credit_revenue.no_allocation')}
         </span>
      );
   };

   return (
      <div className="space-y-6">
         {/* Report Banner & Export Controls */}
         <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-light-gray shadow-xs">
            <div>
               <h2 className="text-base font-extrabold text-primary">{t('reports.credit_revenue.credit_report')}</h2>
               <p className="text-xs text-secondary mt-0.5">
                  <span>{resolvedNames.faculty}</span>
                  {' • '}
                  <span>{formatDateFullMonth(metadata.dateFrom)} - {formatDateFullMonth(metadata.dateTo)}</span>
               </p>
            </div>

            {/* Export Buttons */}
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
            {/* Infographics Row 1: Monthly Credit Consumption */}
            <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col">
               <div>
                  <h3 className="text-sm font-bold text-primary">{t('reports.credit_revenue.monthly_credit_consumption')}</h3>
               </div>
               <div className="h-64 mt-4">
                  {!charts.monthly_revenue || charts.monthly_revenue.length === 0 ? (
                     <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                        <Inbox size={32} className="opacity-40 text-primary mb-1" />
                        <p className="text-xs text-secondary">{t('reports.credit_revenue.no_credit_consumption_data')}</p>
                     </div>
                  ) : (
                     <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                           data={charts.monthly_revenue}
                           margin={{ top: 20, right: 15, left: -10, bottom: 0 }}
                        >
                           <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                           <XAxis
                              dataKey="month"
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
                           <Tooltip
                              formatter={(value: any) => [
                                 `RM ${Number(value).toFixed(2)}`,
                                 t('reports.credit_revenue.credit_consumed'),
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
                              dataKey="credit"
                              name={t('reports.credit_revenue.credit_consumed')}
                              fill="#003366"
                              isAnimationActive={false}
                              maxBarSize={45}
                              radius={[4, 4, 0, 0]}
                           >
                              <LabelList
                                 position="top"
                                 offset={8}
                                 fill="#003366"
                                 fontSize={11}
                                 fontWeight={600}
                                 style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                                 formatter={(v: any) =>
                                    Number(v) > 0
                                       ? `RM ${Number(v) % 1 === 0 ? Number(v).toLocaleString() : Number(v).toFixed(2)}`
                                       : ''
                                 }
                              />
                           </Bar>
                        </BarChart>
                     </ResponsiveContainer>
                  )}
               </div>
            </div>

            {/* Infographics Row 2: Credit Granted by User Type & Credit Utilization Ratio */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
               {/* Row 2 Left: Credit Granted by User Type (Donut Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.credit_revenue.credit_granted_by_user_type')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {(charts.credit_granted_by_user_type || charts.credit_usage_by_user_type).every((item) => item.amount === 0) ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs">{t('reports.credit_revenue.no_credit_granted_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <PieChart>
                              <Pie
                                 data={charts.credit_granted_by_user_type || charts.credit_usage_by_user_type}
                                 cx="36%"
                                 cy="50%"
                                 innerRadius={45}
                                 outerRadius={75}
                                 paddingAngle={2}
                                 dataKey="amount"
                                 nameKey="name"
                                 isAnimationActive={false}
                              >
                                 {(charts.credit_granted_by_user_type || charts.credit_usage_by_user_type).map((entry, index) => (
                                    <Cell
                                       key={`user-type-cell-${index}`}
                                       fill={USER_TYPE_COLORS[entry.name] || USER_TYPE_COLORS[entry.type] || '#718096'}
                                    />
                                 ))}
                              </Pie>
                              <Tooltip
                                 formatter={(val: any, _name: any, item: any) => {
                                    const amount = Number(val ?? 0);
                                    const formattedAmount =
                                       amount % 1 === 0
                                          ? amount.toLocaleString()
                                          : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                    const pct = item?.payload?.percentage ?? 0;
                                    const label = item?.payload?.name ?? _name;
                                    return [
                                       t('reports.credit_revenue.credit_granted_tooltip', { amount: formattedAmount, pct }),
                                       label,
                                    ];
                                 }}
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
                                    const chartData = charts.credit_granted_by_user_type || charts.credit_usage_by_user_type;
                                    const item =
                                       chartData.find(
                                          (u) => u.name === val || u.type === val,
                                       ) || entry?.payload;
                                    const amount = Number(item?.amount ?? 0);
                                    const formattedAmount =
                                       amount % 1 === 0
                                          ? amount.toLocaleString()
                                          : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                    const pct = item?.percentage ?? 0;
                                    return (
                                       <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                          <span className="w-28 sm:w-32 font-medium text-primary whitespace-nowrap" title={val}>
                                             {val}
                                          </span>
                                          <span className="w-20 sm:w-24 font-bold text-primary tabular-nums text-right shrink-0">
                                             RM {formattedAmount}
                                          </span>
                                          <span className="w-11 sm:w-12 text-secondary font-normal ml-2 tabular-nums text-right shrink-0">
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

               {/* Row 2 Right: Credit Utilization Ratio (Donut Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.credit_revenue.credit_utilization_ratio')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.credit_utilization_ratio.every((item) => item.amount === 0) ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs">{t('reports.credit_revenue.no_credit_allocations')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <PieChart>
                              <Pie
                                 data={charts.credit_utilization_ratio}
                                 cx="36%"
                                 cy="50%"
                                 innerRadius={45}
                                 outerRadius={75}
                                 paddingAngle={2}
                                 dataKey="amount"
                                 nameKey="name"
                                 isAnimationActive={false}
                              >
                                 {charts.credit_utilization_ratio.map((entry, index) => (
                                    <Cell
                                       key={`util-cell-${index}`}
                                       fill={UTILIZATION_COLORS[entry.name] || UTILIZATION_COLORS[entry.key] || '#718096'}
                                    />
                                 ))}
                              </Pie>
                              <Tooltip
                                 formatter={(val: any, _name: any, item: any) => {
                                    const amount = Number(val ?? 0);
                                    const formattedAmount =
                                       amount % 1 === 0
                                          ? amount.toLocaleString()
                                          : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                    const pct = item?.payload?.percentage ?? 0;
                                    const label = item?.payload?.name ?? _name;
                                    return [
                                       `RM ${formattedAmount} (${pct}%)`,
                                       label,
                                    ];
                                 }}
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
                                       charts.credit_utilization_ratio.find(
                                          (u) => u.name === val || u.key === val,
                                       ) || entry?.payload;
                                    const amount = Number(item?.amount ?? 0);
                                    const formattedAmount =
                                       amount % 1 === 0
                                          ? amount.toLocaleString()
                                          : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                                    const pct = item?.percentage ?? 0;
                                    return (
                                       <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                          <span className="w-36 sm:w-40 font-medium text-primary whitespace-nowrap" title={val}>
                                             {val}
                                          </span>
                                          <span className="w-20 sm:w-24 font-bold text-primary tabular-nums text-right shrink-0">
                                             RM {formattedAmount}
                                          </span>
                                          <span className="w-11 sm:w-12 text-secondary font-normal ml-2 tabular-nums text-right shrink-0">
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

         {/* User Credit Balance Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.credit_revenue.user_credit_balance')}</h3>
                  <div className="flex items-center gap-1.5 mt-0.5 text-xs text-secondary/70 leading-none">
                     <Info size={11} className="text-secondary/70 shrink-0" />
                     <span>{t('reports.credit_revenue.user_credit_balance_note')}</span>
                  </div>
               </div>

               {/* Inline Table Search (Hidden during print) */}
               <div className="relative min-w-[280px] print:hidden">
                  <input
                     type="text"
                     value={tableSearch}
                     onChange={(e) => {
                        setTableSearch(e.target.value);
                        setPage(1);
                     }}
                     placeholder={t('reports.credit_revenue.search_credit_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.credit_revenue.no_user_credit_records')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-4">{t('common.user')}</th>
                           <th className="px-4 py-4">{t('common.faculty')}</th>
                           <th className="px-4 py-4">{t('common.department')}</th>
                           <th className="px-4 py-4 text-center">{t('common.user_category')}</th>
                           <th className="px-4 py-4 text-right">{t('reports.credit_revenue.total_allocated_rm')}</th>
                           <th className="px-4 py-4 text-right">{t('reports.credit_revenue.total_used_rm')}</th>
                           <th className="px-4 py-4 text-right">{t('reports.credit_revenue.remaining_balance_rm')}</th>
                           <th className="px-4 py-4 text-center">{t('common.valid_until')}</th>
                        </tr>
                     </thead>
                     {/* On-screen view (paginated) */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                        {paginatedRecords.map((r) => (
                           <tr key={r.user_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle">
                                 <div className="font-semibold text-primary">{r.user_name}</div>
                                 {r.email && (
                                    <div className="text-[11px] text-secondary mt-0.5">{r.email}</div>
                                 )}
                              </td>
                              <td className="px-4 py-4 align-middle font-medium text-primary">
                                 {r.faculty}
                              </td>
                              <td className="px-4 py-4 align-middle font-medium text-primary">
                                 {r.department}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                                    {creditUserCategoryLabel(t, r.user_category)}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.total_allocated).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.total_used).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-bold text-primary whitespace-nowrap">
                                 RM {Number(r.remaining_balance).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 {renderValidUntilBadge(r)}
                              </td>
                           </tr>
                        ))}
                     </tbody>

                     {/* Full print view */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                        {filteredRecords.map((r) => (
                           <tr key={'print-' + r.user_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle">
                                 <div className="font-semibold text-primary">{r.user_name}</div>
                                 {r.email && (
                                    <div className="text-[11px] text-secondary mt-0.5">{r.email}</div>
                                 )}
                              </td>
                              <td className="px-4 py-4 align-middle font-medium text-primary">
                                 {r.faculty}
                              </td>
                              <td className="px-4 py-4 align-middle font-medium text-primary">
                                 {r.department}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 {creditUserCategoryLabel(t, r.user_category)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.total_allocated).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.total_used).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-bold text-primary whitespace-nowrap">
                                 RM {Number(r.remaining_balance).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 {formatValidUntilDisplay(r)}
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

export default CreditRevenueReportView;
