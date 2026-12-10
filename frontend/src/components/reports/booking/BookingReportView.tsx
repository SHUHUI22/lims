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
   LineChart,
   Line,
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
import type { BookingReportResponse } from '../../../services/reports';
import TablePagination from '../../equipment/tabs/shared/TablePagination';
import {
   formatDateFullMonth,
   formatDateCsv,
   formatTime12H,
   buildReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type ActiveReportMeta,
} from '../common/reportUtils';
import { CopyableId } from '../common/CopyableId';
import { formatDate } from '../../../utils/dateUtils';
import { localizeMonths, reportLabel } from '../common/reportLabels';

interface BookingReportViewProps {
   data: BookingReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
      lab: string;
      equipment: string;
   };
}

const STATUS_COLORS: Record<string, string> = {
   APPROVED: '#2e7d32',   // green
   COMPLETED: '#009688',  // teal
   PENDING: '#d4af37',    // yellow
   CANCELLED: '#f57c00',  // orange
   REJECTED: '#f44336',   // red
   EXPIRED: '#795548',    // brown
   NO_SHOW: '#5c6bc0',    // indigo
};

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

export const BookingReportView: React.FC<BookingReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t, i18n } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         bookings_per_month: localizeMonths(data.charts.bookings_per_month, i18n.language),
         monthly_revenue: localizeMonths(data.charts.monthly_revenue, i18n.language),
         ranking: {
            ...data.charts.ranking,
            title: reportLabel(t, data.charts.ranking.type, data.charts.ranking.title),
         },
      }),
      [data.charts, t, i18n.language]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;

   const formatStatusTitleCase = (status: string) => {
      switch (status) {
         case 'APPROVED':
            return t('common.status_approved');
         case 'COMPLETED':
            return t('common.status_completed');
         case 'PENDING':
            return t('common.status_pending');
         case 'CANCELLED':
            return t('common.status_cancelled');
         case 'REJECTED':
            return t('common.status_rejected');
         case 'EXPIRED':
            return t('common.status_expired');
         case 'NO_SHOW':
            return t('common.status_no_show');
         default:
            return status;
      }
   };




   // Filtered Booking Records for Table Search
   const filteredRecords = useMemo(() => {
      if (!data?.records) return [];
      if (!tableSearch.trim()) return data.records;
      const q = tableSearch.toLowerCase().trim();
      return data.records.filter(
         (r) =>
            r.booking_id.toLowerCase().includes(q) ||
            r.laboratory.toLowerCase().includes(q) ||
            r.equipment.toLowerCase().includes(q) ||
            r.user.toLowerCase().includes(q) ||
            r.user_email.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q) ||
            r.method.toLowerCase().includes(q)
      );
   }, [data?.records, tableSearch]);

   // Paginated Booking Records
   const paginatedRecords = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredRecords.slice(start, start + pageSize);
   }, [filteredRecords, page, pageSize]);

   // Export to Excel
   const handleExportExcel = () => {
      // the Export button is disabled when there are no records
      const headers = [
         t('booking.common.booking_id'),
         t('common.date'),
         t('reports.common.time'),
         t('common.laboratory'),
         t('equipment.common.equipment'),
         t('common.user'),
         t('reports.common.user_email'),
         t('common.hours'),
         t('reports.booking.cost_rm'),
         t('booking.common.payment_method'),
         t('common.status'),
      ];

      const rows = filteredRecords.map((r) => [
         r.booking_id,
         formatDateCsv(r.date),
         formatTime12H(r.time),
         r.laboratory,
         r.equipment,
         r.user,
         r.user_email,
         r.hours.toFixed(1),
         r.cost.toFixed(2),
         r.method,
         r.status,
      ]);

      downloadXlsxWorkbook(
         [{ name: t('reports.booking.booking_report'), headers, rows }],
         buildReportExportFilename('Booking', metadata.dateFrom, metadata.dateTo, 'xlsx')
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

         // Title beside logo: Booking Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.booking.booking_report'), margin + logoWidth + 9, 18.5);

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
         const paramText = `${t('common.faculty')}: ${resolvedNames.faculty}   |   ${t('common.laboratory')}: ${resolvedNames.lab}   |   ${t('equipment.common.equipment')}: ${resolvedNames.equipment}   |   ${t('reports.common.period')}: ${periodFormatted}`;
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

         // Page 2+: Booking Records via autoTable
         if (filteredRecords.length > 0) {
            doc.addPage('a4', 'landscape');

            // Header on Page 2
            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 51, 102);
            doc.text(t('reports.booking.booking_records'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.common.records_matching_filter', { count: filteredRecords.length }),
               margin,
               21
            );

            const tableHeaders = [
               t('booking.common.booking_id'),
               t('common.date'),
               t('reports.common.time'),
               t('common.laboratory'),
               t('equipment.common.equipment'),
               t('common.user'),
               t('common.hours'),
               t('reports.booking.cost_rm'),
               t('booking.common.method'),
               t('common.status'),
            ];

            const tableData = filteredRecords.map((r) => [
               r.booking_id,
               formatDateFullMonth(r.date),
               formatTime12H(r.time),
               r.laboratory,
               r.equipment,
               r.user_email ? `${r.user}\n${r.user_email}` : r.user,
               r.hours.toFixed(1),
               `RM ${Number(r.cost).toFixed(2)}`,
               r.method === 'CREDIT' ? t('common.credit') : t('booking.common.payment_proof'),
               formatStatusTitleCase(r.status),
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
                  0: { font: 'courier', fontStyle: 'bold', fontSize: 6.5, cellWidth: 28 },
                  1: { cellWidth: 24 },
                  2: { cellWidth: 28 },
                  3: { cellWidth: 36 },
                  4: { cellWidth: 36 },
                  5: { cellWidth: 42 },
                  6: { halign: 'center', cellWidth: 14 },
                  7: { halign: 'right', fontStyle: 'bold', cellWidth: 22 },
                  8: { halign: 'center', cellWidth: 18 },
                  9: { halign: 'center', fontStyle: 'bold', cellWidth: 25 },
               },
               didParseCell: (dataCell) => {
                  if (dataCell.section === 'head') {
                     if (dataCell.column.index === 6 || dataCell.column.index === 8 || dataCell.column.index === 9) {
                        dataCell.cell.styles.halign = 'center';
                     } else if (dataCell.column.index === 7) {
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

         doc.save(buildReportExportFilename('Booking', metadata.dateFrom, metadata.dateTo, 'pdf'));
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
               <h2 className="text-base font-extrabold text-primary">{t('reports.booking.booking_report')}</h2>
               <p className="text-xs text-secondary mt-0.5">
                  <span>{resolvedNames.faculty}</span>
                  {' • '}
                  <span>{resolvedNames.lab}</span>
                  {' • '}
                  <span>{resolvedNames.equipment}</span>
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
            {/* 3 Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
               {/* Card 1: Total Bookings */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.common.total_bookings')}</p>
                  <p className="mt-1 text-2xl font-black text-primary">
                     {data.summary.total_bookings}
                  </p>
                  <p className="text-xs text-secondary mt-0.5">{t('reports.common.across_selected_timeframe')}</p>
               </div>

               {/* Card 2: Completed */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('common.status_completed')}</p>
                  <p className="mt-1 text-2xl font-black text-teal">
                     {data.summary.completed}
                  </p>
                  <p className="text-xs text-secondary mt-0.5">
                     {t('reports.booking.completed_rate_suffix', { rate: data.summary.completed_rate })}
                  </p>
               </div>

               {/* Card 3: No Show Rate */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.booking.no_show_rate')}</p>
                  <p className="mt-1 text-2xl font-black text-red">
                     {data.summary.no_show_rate}%
                  </p>
                  <p className="text-xs text-secondary mt-0.5">
                     {t('reports.booking.no_shows_count', { count: data.summary.no_show })}
                  </p>
               </div>
            </div>

            {/* 2 x 2 Infographics Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
               {/* Grid 1: Bookings Per Month (Vertical Bar Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.booking.bookings_per_month')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.bookings_per_month.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-secondary">
                           {t('reports.booking.no_monthly_activity_data')}
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <BarChart
                              data={charts.bookings_per_month}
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
                                 formatter={(value: any) => [t('reports.booking.bookings_count', { count: value }), t('reports.booking.bookings_label')]}
                                 contentStyle={{
                                    fontSize: '12px',
                                    borderRadius: '12px',
                                    borderColor: '#e0e0e0',
                                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                                 }}
                              />
                              <Bar
                                 dataKey="count"
                                 fill="#003366"
                                 isAnimationActive={false}
                                 radius={[6, 6, 0, 0]}
                                 maxBarSize={45}
                              >
                                 <LabelList
                                    dataKey="count"
                                    position="top"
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

               {/* Grid 2: Booking Status Breakdown (Pie Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.booking.booking_status_breakdown')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.booking_status.length === 0 || !charts.booking_status.some((s) => s.count > 0) ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.booking.no_booking_status_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <PieChart>
                              <Pie
                                 data={charts.booking_status}
                                 cx="32%"
                                 cy="50%"
                                 innerRadius={45}
                                 outerRadius={75}
                                 paddingAngle={2}
                                 dataKey="count"
                                 nameKey="name"
                                 isAnimationActive={false}
                              >
                                 {charts.booking_status.map((entry, index) => (
                                    <Cell
                                       key={`cell-${index}`}
                                       fill={STATUS_COLORS[entry.status] || '#718096'}
                                    />
                                 ))}
                              </Pie>
                              <Tooltip
                                 formatter={(val: any, _name: any, item: any) => [
                                    `${val} (${item.payload.percentage}%)`,
                                    item.payload.status ? formatStatusTitleCase(item.payload.status) : item.payload.name,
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
                                    maxHeight: '230px',
                                    overflowY: 'visible',
                                    paddingLeft: '10px',
                                    lineHeight: '26px',
                                 }}
                                 formatter={(val, entry: any) => {
                                    const item =
                                       charts.booking_status.find(
                                          (s) => s.name === val || s.status === val,
                                       ) || entry?.payload;
                                    const count = item?.count ?? 0;
                                    const pct = item?.percentage ?? 0;
                                    const label = item?.status ? formatStatusTitleCase(item.status) : val;
                                    return (
                                       <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                          <span className="w-24 sm:w-28 font-medium text-primary pb-1">
                                             {label}
                                          </span>
                                          <span className="font-bold text-primary tabular-nums text-right min-w-[24px] pb-1">
                                             {count}
                                          </span>
                                          <span className="text-secondary font-normal ml-1.5 tabular-nums text-right min-w-[42px] pb-1">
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

               {/* Grid 3: Ranking (Horizontal Bar Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">
                        {charts.ranking.title}
                     </h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.ranking.data.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.booking.no_ranking_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <BarChart
                              data={charts.ranking.data}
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
                                 dataKey="name"
                                 width={120}
                                 tick={{ fontSize: 10, fill: '#003366' }}
                              />
                              <Tooltip
                                 cursor={{ fill: 'rgba(13, 71, 161, 0.05)' }}
                                 formatter={(value: any) => [t('reports.booking.bookings_count', { count: value }), t('reports.booking.bookings_label')]}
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
                                 maxBarSize={22}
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

               {/* Grid 4: Monthly Revenue Trend (Line Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.booking.monthly_revenue_trend')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {!charts.monthly_revenue || charts.monthly_revenue.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.booking.no_monthly_revenue_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <LineChart
                              data={charts.monthly_revenue}
                              margin={{ top: 15, right: 25, left: -10, bottom: 5 }}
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
                                 content={({ active, payload, label }) => {
                                    if (!active || !payload || !payload.length) return null;
                                    const dataItem = payload[0]?.payload;
                                    const credit = Number(dataItem?.credit ?? 0);
                                    const paymentProof = Number(dataItem?.payment_proof ?? 0);
                                    const total = Number(dataItem?.total ?? (credit + paymentProof));
                                    return (
                                       <div className="bg-white rounded-xl border border-light-gray p-3 shadow-md text-xs space-y-1.5 min-w-[170px]">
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
                                             <span>{t('reports.booking.total_revenue')}</span>
                                             <span>RM {total.toFixed(2)}</span>
                                          </div>
                                       </div>
                                    );
                                 }}
                              />
                              <Legend
                                 wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                                 formatter={(val) => (val === 'credit' || val === 'Credit' || val === t('common.credit') ? t('common.credit') : val === 'payment_proof' || val === 'Payment Proof' || val === t('booking.common.payment_proof') ? t('booking.common.payment_proof') : val)}
                              />
                              <Line
                                 type="monotone"
                                 dataKey="credit"
                                 name={t('common.credit')}
                                 stroke="#003366"
                                 strokeWidth={2.5}
                                 dot={{ r: 3.5, fill: '#003366' }}
                                 activeDot={{ r: 5 }}
                                 isAnimationActive={false}
                              />
                              <Line
                                 type="monotone"
                                 dataKey="payment_proof"
                                 name={t('booking.common.payment_proof')}
                                 stroke="#f57c00"
                                 strokeWidth={2.5}
                                 dot={{ r: 3.5, fill: '#f57c00' }}
                                 activeDot={{ r: 5 }}
                                 isAnimationActive={false}
                              />
                           </LineChart>
                        </ResponsiveContainer>
                     )}
                  </div>
               </div>
            </div>
         </div>

         {/* Booking Records Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.booking.booking_records')}</h3>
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
                     placeholder={t('reports.booking.search_booking_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.booking.no_booking_records')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-4">{t('booking.common.booking_id')}</th>
                           <th className="px-4 py-4">{t('common.date')}</th>
                           <th className="px-4 py-4">{t('reports.common.time')}</th>
                           <th className="px-4 py-4">{t('common.laboratory')}</th>
                           <th className="px-4 py-4">{t('equipment.common.equipment')}</th>
                           <th className="px-4 py-4">{t('common.user')}</th>
                           <th className="px-4 py-4 text-center">{t('common.hours')}</th>
                           <th className="px-4 py-4 text-right">{t('reports.booking.cost_rm')}</th>
                           <th className="px-4 py-4 text-center">{t('booking.common.method')}</th>
                           <th className="px-4 py-4 text-center">{t('common.status')}</th>
                        </tr>
                     </thead>
                     {/* On screen view (paginated) */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                        {paginatedRecords.map((r) => (
                           <tr key={r.booking_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap">
                                 <CopyableId id={r.booking_id} />
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date)}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap text-primary font-medium">
                                 {formatTime12H(r.time)}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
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
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.hours.toFixed(1)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.cost).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${r.method === 'CREDIT'
                                       ? 'bg-light-teal text-teal border border-teal/20'
                                       : 'bg-light-yellow text-amber-800 border border-yellow/30'
                                       }`}
                                 >
                                    {r.method === 'CREDIT' ? t('common.credit') : t('booking.common.payment_proof')}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getStatusBadgeStyle(
                                       r.status,
                                    )}`}
                                 >
                                    {formatStatusTitleCase(r.status)}
                                 </span>
                              </td>
                           </tr>
                        ))}
                     </tbody>

                     {/* Full print view across pages */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                        {filteredRecords.map((r) => (
                           <tr key={'print-' + r.booking_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle whitespace-nowrap">
                                 <CopyableId id={r.booking_id} />
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                 {formatDateFullMonth(r.date)}
                              </td>
                              <td className="px-4 py-4 align-middle whitespace-nowrap text-primary font-medium">
                                 {formatTime12H(r.time)}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[180px] truncate leading-snug">
                                 {r.equipment}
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
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.hours.toFixed(1)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.cost).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${r.method === 'CREDIT'
                                       ? 'bg-light-teal text-teal border border-teal/20'
                                       : 'bg-light-yellow text-amber-800 border border-yellow/30'
                                       }`}
                                 >
                                    {r.method === 'CREDIT' ? t('common.credit') : t('booking.common.payment_proof')}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getStatusBadgeStyle(
                                       r.status,
                                    )}`}
                                 >
                                    {formatStatusTitleCase(r.status)}
                                 </span>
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

export default BookingReportView;
