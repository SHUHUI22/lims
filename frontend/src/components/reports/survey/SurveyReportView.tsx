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
   Legend,
   LabelList,
} from 'recharts';
import type { SurveyReportResponse, SurveyRecordItem } from '../../../services/reports';
import TablePagination from '../../equipment/tabs/shared/TablePagination';
import {
   formatDateFullMonth,
   buildReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type ActiveReportMeta,
} from '../common/reportUtils';
import { CopyableId } from '../common/CopyableId';
import { formatDate } from '../../../utils/dateUtils';
import { localizeMonths } from '../common/reportLabels';

interface SurveyReportViewProps {
   data: SurveyReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
      lab: string;
   };
}

// Rating color mapping
const RATING_COLORS = {
   very_poor: '#d32f2f', // 1 - Red
   poor: '#f57c00',      // 2 - Orange
   satisfied: '#d4af37', // 3 - Yellow / Amber
   good: '#009688',      // 4 - Teal
   excellent: '#003366', // 5 - Navy
};

// Helper: Convert string to English Title Case
const toTitleCase = (str: string) => {
   if (!str) return '';
   const lowerWords = new Set(['of', 'and', 'the', 'in', 'on', 'at', 'to', 'for']);
   return str
      .split(' ')
      .map((word, idx) => {
         const clean = word.replace(/[()]/g, '');
         if (idx > 0 && lowerWords.has(clean.toLowerCase())) {
            return word.toLowerCase();
         }
         if (word.includes('/')) {
            return word
               .split('/')
               .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
               .join('/');
         }
         if (word.startsWith('(')) {
            const inner = word.slice(1);
            return '(' + inner.charAt(0).toUpperCase() + inner.slice(1);
         }
         return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
};

export const SurveyReportView: React.FC<SurveyReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t, i18n } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         monthly_satisfaction_trend: localizeMonths(data.charts.monthly_satisfaction_trend, i18n.language),
      }),
      [data.charts, i18n.language]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;

   // Group questions by section
   const questions = useMemo(() => data.questions || [], [data.questions]);

   const serviceQuestions = useMemo(
      () => questions.filter((q) => q.section.toUpperCase() === 'SERVICE'),
      [questions]
   );
   const staffQuestions = useMemo(
      () => questions.filter((q) => q.section.toUpperCase() === 'STAFF'),
      [questions]
   );
   const generalQuestions = useMemo(
      () => questions.filter((q) => q.section.toUpperCase() === 'GENERAL'),
      [questions]
   );
   const overallQuestions = useMemo(
      () => questions.filter((q) => q.section.toUpperCase() === 'OVERALL'),
      [questions]
   );
   const otherQuestions = useMemo(
      () =>
         questions.filter(
            (q) =>
               !['SERVICE', 'STAFF', 'GENERAL', 'OVERALL'].includes(
                  (q.section || '').toUpperCase()
               )
         ),
      [questions]
   );
   const orderedQuestions = useMemo(
      () => [
         ...serviceQuestions,
         ...staffQuestions,
         ...generalQuestions,
         ...overallQuestions,
         ...otherQuestions,
      ],
      [serviceQuestions, staffQuestions, generalQuestions, overallQuestions, otherQuestions]
   );

   // Filtered survey records for Table Search
   const filteredRecords = useMemo(() => {
      if (!data?.records) return [];
      if (!tableSearch.trim()) return data.records;
      const q = tableSearch.toLowerCase().trim();
      return data.records.filter(
         (r) =>
            r.booking_id.toLowerCase().includes(q) ||
            r.laboratory.toLowerCase().includes(q)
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

      // Row 1: Category Headers (Merged across columns as in web system)
      const categoryHeaders: any[] = [
         { text: t('booking.common.booking_id'), mergeDown: 1 },
         { text: t('common.laboratory'), mergeDown: 1 },
      ];
      if (serviceQuestions.length > 0) {
         categoryHeaders.push({
            text: t('results.survey.section_service'),
            mergeAcross: serviceQuestions.length - 1,
         });
      }
      if (staffQuestions.length > 0) {
         categoryHeaders.push({
            text: t('results.survey.section_staff'),
            mergeAcross: staffQuestions.length - 1,
         });
      }
      if (generalQuestions.length > 0) {
         categoryHeaders.push({
            text: t('results.survey.section_general'),
            mergeAcross: generalQuestions.length - 1,
         });
      }
      if (overallQuestions.length > 0) {
         categoryHeaders.push({
            text: t('reports.survey.overall'),
            mergeAcross: overallQuestions.length - 1,
         });
      }
      if (otherQuestions.length > 0) {
         categoryHeaders.push({
            text: t('reports.survey.other'),
            mergeAcross: otherQuestions.length - 1,
         });
      }
      categoryHeaders.push({
         text: t('reports.survey.average_rating'),
         mergeDown: 1,
      });

      // Row 2: Criteria / Column Headers (Full name descriptions as in web system)
      const criteriaHeaders: any[] = orderedQuestions.map((q, idx) => {
         const text = toTitleCase(q.description);
         if (idx === 0) {
            return { text, index: 3 };
         }
         return { text };
      });

      const rows = filteredRecords.map((r) => {
         const rowData: (string | number | null)[] = [r.booking_id, r.laboratory];
         orderedQuestions.forEach((q) => {
            const rating = r.ratings[q.question_id];
            rowData.push(rating !== null && rating !== undefined ? rating : '');
         });
         rowData.push(r.average_rating ? r.average_rating.toFixed(2) : '0.00');
         return rowData;
      });

      downloadXlsxWorkbook(
         [{ name: t('reports.survey.sheet_survey_report'), headerRows: [categoryHeaders, criteriaHeaders], rows }],
         buildReportExportFilename('Survey', metadata.dateFrom, metadata.dateTo, 'xlsx')
      );
   };

   // Helper: Export to PDF
   const handleExportPdf = async () => {
      if (!chartsContainerRef.current) return;
      try {
         setExportingPdf(true);

         const doc = new jsPDF('landscape', 'mm', 'a4');
         const pageWidth = doc.internal.pageSize.getWidth();
         const pageHeight = doc.internal.pageSize.getHeight();
         const margin = 12;

         // Load and render Logo
         let logoWidth = 0;
         try {
            const img = new Image();
            img.src = logo;
            await new Promise((resolve, reject) => {
               img.onload = resolve;
               img.onerror = reject;
            });
            const logoHeight = 15;
            logoWidth = (img.width * logoHeight) / img.height;
            doc.addImage(logo, 'PNG', margin, 10, logoWidth, logoHeight);
         } catch {
            doc.setFontSize(13);
            doc.setTextColor(0, 51, 102);
            doc.setFont('helvetica', 'bold');
            doc.text('UNIVERSITI MALAYA', margin, 18);
            logoWidth = 48;
         }

         // Title beside logo: Customer Survey Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.survey.customer_survey_report'), margin + logoWidth + 9, 18.5);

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
         const paramText = `${t('common.faculty')}: ${resolvedNames.faculty}   |   ${t('common.laboratory')}: ${resolvedNames.lab}   |   ${t('reports.common.period')}: ${periodFormatted}`;
         doc.text(paramText, margin + 4, 33.5);

         // Brief delay to ensure chart elements settle
         await new Promise((resolve) => setTimeout(resolve, 100));

         // Capture Visual Executive Analytics (Summary Cards + Infographics)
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

         // Page 2+: Customer Survey Response Records via autoTable
         if (filteredRecords.length > 0) {
            doc.addPage('a4', 'landscape');

            // Header on Page 2
            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 51, 102);
            doc.text(t('reports.survey.customer_survey_responses'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.common.records_matching_filter', { count: filteredRecords.length }),
               margin,
               21
            );

            // Two-level header
            const headerRow1: any[] = [
               { content: t('booking.common.booking_id'), rowSpan: 2, styles: { valign: 'middle', halign: 'left', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 } },
               { content: t('common.laboratory'), rowSpan: 2, styles: { valign: 'middle', halign: 'left', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 } },
            ];
            if (serviceQuestions.length > 0) {
               headerRow1.push({
                  content: t('results.survey.section_service'),
                  colSpan: serviceQuestions.length,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 },
               });
            }
            if (staffQuestions.length > 0) {
               headerRow1.push({
                  content: t('results.survey.section_staff'),
                  colSpan: staffQuestions.length,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 },
               });
            }
            if (generalQuestions.length > 0) {
               headerRow1.push({
                  content: t('results.survey.section_general'),
                  colSpan: generalQuestions.length,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 },
               });
            }
            if (overallQuestions.length > 0) {
               headerRow1.push({
                  content: t('reports.survey.overall'),
                  colSpan: overallQuestions.length,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 },
               });
            }
            if (otherQuestions.length > 0) {
               headerRow1.push({
                  content: t('reports.survey.other'),
                  colSpan: otherQuestions.length,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 },
               });
            }
            headerRow1.push({
               content: t('reports.survey.average_rating'),
               rowSpan: 2,
               styles: { valign: 'middle', halign: 'center', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255 },
            });

            // Full name table header text as in web system
            const headerRow2 = orderedQuestions.map((q) => ({
               content: toTitleCase(q.description),
               styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fillColor: [0, 51, 102], textColor: 255, fontSize: 5.5 },
            }));

            const tableData = filteredRecords.map((r) => [
               r.booking_id,
               r.laboratory,
               ...orderedQuestions.map((q) => {
                  const rating = r.ratings[q.question_id];
                  return rating !== null && rating !== undefined ? String(rating) : '—';
               }),
               r.average_rating ? r.average_rating.toFixed(2) : '0.00',
            ]);

            const questionColWidth =
               orderedQuestions.length > 0
                  ? (273 - 28 - 32 - 20.5) / orderedQuestions.length
                  : 17.5;

            autoTable(doc, {
               head: [headerRow1, headerRow2],
               body: tableData,
               startY: 25,
               margin: { top: 25, right: margin, bottom: 15, left: margin },
               theme: 'grid',
               tableWidth: 273,
               styles: {
                  fontSize: 7,
                  textColor: [30, 41, 59],
                  cellPadding: 2,
                  overflow: 'linebreak',
                  valign: 'middle',
                  lineWidth: 0.1,
                  lineColor: [226, 232, 240],
               },
               headStyles: {
                  fillColor: [0, 51, 102],
                  textColor: 255,
                  fontSize: 5.5,
                  fontStyle: 'bold',
                  halign: 'center',
                  valign: 'middle',
                  cellPadding: 1,
                  lineWidth: 0.1,
                  lineColor: [255, 255, 255],
               },
               bodyStyles: {
                  fontSize: 7,
                  textColor: [30, 41, 59],
                  valign: 'middle',
                  lineWidth: 0.1,
                  lineColor: [226, 232, 240],
               },
               alternateRowStyles: {
                  fillColor: [248, 250, 252],
               },
               columnStyles: {
                  0: { font: 'courier', fontStyle: 'bold', fontSize: 6.5, cellWidth: 28, halign: 'left' },
                  1: { cellWidth: 32, halign: 'left' },
                  ...orderedQuestions.reduce((acc, _, idx) => {
                     acc[idx + 2] = { halign: 'center', cellWidth: questionColWidth };
                     return acc;
                  }, {} as any),
                  [orderedQuestions.length + 2]: { halign: 'center', fontStyle: 'bold', cellWidth: 20.5 },
               },
               didParseCell: (dataCell) => {
                  if (dataCell.column.index === 0 || dataCell.column.index === 1) {
                     dataCell.cell.styles.halign = 'left';
                  } else {
                     dataCell.cell.styles.halign = 'center';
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

         doc.save(buildReportExportFilename('Survey', metadata.dateFrom, metadata.dateTo, 'pdf'));
      } catch (err) {
         console.error('Failed to generate PDF report:', err);
      } finally {
         setExportingPdf(false);
      }
   };

   // Helper for Rating Badges
   const renderRatingBadge = (rating: number | null | undefined) => {
      if (rating === null || rating === undefined) {
         return <span className="text-secondary/50 font-normal">—</span>;
      }
      let badgeStyle = 'bg-slate-100 text-slate-700 border-slate-200';
      if (rating === 5) badgeStyle = 'bg-[#003366]/10 text-[#003366] border-[#003366]/20 font-bold';
      else if (rating === 4) badgeStyle = 'bg-light-teal text-teal border-teal/20 font-bold';
      else if (rating === 3) badgeStyle = 'bg-amber-50 text-[#d97706] border-amber-200 font-bold';
      else if (rating === 2) badgeStyle = 'bg-light-orange text-orange border-orange/20 font-bold';
      else if (rating === 1) badgeStyle = 'bg-light-red text-red border-red/20 font-bold';

      return (
         <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs border ${badgeStyle} shadow-2xs`}>
            {rating}
         </span>
      );
   };

   return (
      <div className="space-y-6">
         {/* Report Banner & Export Controls */}
         <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-light-gray shadow-xs">
            <div>
               <h2 className="text-base font-extrabold text-primary">{t('reports.survey.customer_survey_report')}</h2>
               <p className="text-xs text-secondary mt-0.5">
                  <span>{resolvedNames.faculty}</span>
                  {' • '}
                  <span>{resolvedNames.lab}</span>
                  {' • '}
                  <span>{formatDateFullMonth(metadata.dateFrom)} - {formatDateFullMonth(metadata.dateTo)}</span>
               </p>
            </div>

            {/* Export Buttons */}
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

         {/* Visual Analytics Section (Executive Section captured for PDF) */}
         <div ref={chartsContainerRef} className="space-y-6 bg-white p-2 sm:p-4 rounded-2xl">
            {/* Top 4 KPI Cards in 1 Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
               {/* Card 1: Total Responses */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.survey.total_responses')}</p>
                  <div className="min-h-[3.25rem] flex items-center mt-1">
                     <p className="text-2xl font-black text-primary">
                        {data.cards.total_responses}
                     </p>
                  </div>
                  <p className="text-xs text-secondary mt-0.5">{t('reports.common.across_selected_timeframe')}</p>
               </div>

               {/* Card 2: Survey Response Rate */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.survey.survey_response_rate')}</p>
                  <div className="min-h-[3.25rem] flex items-center mt-1">
                     <p className="text-2xl font-black text-teal">
                        {data.cards.survey_response_rate}%
                     </p>
                  </div>
                  <p className="text-xs text-secondary mt-0.5">
                     {t('reports.survey.responses_submitted', { submitted: data.cards.total_responses, total: data.cards.total_completed_bookings })}
                  </p>
               </div>

               {/* Card 3: Highest Rated Category */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.survey.highest_rated_category')}</p>
                  <div className="min-h-[3.25rem] flex items-center mt-1">
                     <p
                        className={`font-black text-[#d97706] leading-tight break-words ${(data.cards.highest_rated_category.name || '').length > 16
                           ? 'text-lg sm:text-xl'
                           : 'text-2xl'
                           }`}
                        title={data.cards.highest_rated_category.name}
                     >
                        {data.cards.highest_rated_category.name || '—'}
                     </p>
                  </div>
                  <p className="text-xs text-secondary mt-0.5">
                     {t('reports.survey.average_rating_label')}{' '}
                     <span className="font-bold text-primary">
                        {data.cards.highest_rated_category.average_rating > 0
                           ? data.cards.highest_rated_category.average_rating.toFixed(2)
                           : '—'}
                     </span>{' '}
                     / 5.00
                  </p>
               </div>

               {/* Card 4: Lowest Rated Category */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                  <p className="text-sm font-semibold text-secondary">{t('reports.survey.lowest_rated_category')}</p>
                  <div className="min-h-[3.25rem] flex items-center mt-1">
                     <p
                        className={`font-black text-red leading-tight break-words ${(data.cards.lowest_rated_category.name || '').length > 16
                           ? 'text-lg sm:text-xl'
                           : 'text-2xl'
                           }`}
                        title={data.cards.lowest_rated_category.name}
                     >
                        {data.cards.lowest_rated_category.name || '—'}
                     </p>
                  </div>
                  <p className="text-xs text-secondary mt-0.5">
                     {t('reports.survey.average_rating_label')}{' '}
                     <span className="font-bold text-primary">
                        {data.cards.lowest_rated_category.average_rating > 0
                           ? data.cards.lowest_rated_category.average_rating.toFixed(2)
                           : '—'}
                     </span>{' '}
                     / 5.00
                  </p>
               </div>
            </div>

            {/* Infographics Row 1: Satisfaction Rating Distribution & Average Rating By Category */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
               {/* 1st Row Left: Satisfaction Rating Distribution (Stacked Bar Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-2">
                     <h3 className="text-sm font-bold text-primary">{t('reports.survey.satisfaction_rating_distribution')}</h3>
                  </div>
                  <div className="h-72 w-full mt-2">
                     {charts.satisfaction_rating_distribution.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-secondary">
                           {t('reports.survey.no_survey_responses_chart')}
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <BarChart
                              data={charts.satisfaction_rating_distribution}
                              margin={{ top: 15, right: 15, left: -10, bottom: 25 }}
                           >
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                              <XAxis
                                 dataKey="category"
                                 tick={{ fontSize: 11, fill: '#003366', fontWeight: 600 }}
                                 interval={0}
                              />
                              <YAxis
                                 allowDecimals={false}
                                 tick={{ fontSize: 10, fill: '#718096' }}
                              />
                              <Tooltip
                                 cursor={{ fill: 'rgba(0, 51, 102, 0.04)' }}
                                 formatter={(value: any, name: any) => [
                                    Number(value) === 1
                                       ? t('reports.survey.rating_singular', { count: value })
                                       : t('reports.survey.rating_plural', { count: value }),
                                    name,
                                 ]}
                                 itemSorter={(item: any) => {
                                    const order: Record<string, number> = {
                                       excellent: 1,
                                       good: 2,
                                       satisfied: 3,
                                       poor: 4,
                                       very_poor: 5,
                                    };
                                    return order[item.dataKey] ?? 99;
                                 }}
                                 contentStyle={{
                                    fontSize: '12px',
                                    borderRadius: '12px',
                                    borderColor: '#e0e0e0',
                                    boxShadow: 'none',
                                 }}
                              />
                              <Legend
                                 verticalAlign="bottom"
                                 content={() => (
                                    <div className="flex flex-wrap items-center justify-center gap-4 pt-3.5 text-xs font-medium text-primary">
                                       {[
                                          { key: 'excellent', label: t('reports.survey.excellent_5'), color: RATING_COLORS.excellent },
                                          { key: 'good', label: t('reports.survey.good_4'), color: RATING_COLORS.good },
                                          { key: 'satisfied', label: t('reports.survey.satisfied_3'), color: RATING_COLORS.satisfied },
                                          { key: 'poor', label: t('reports.survey.poor_2'), color: RATING_COLORS.poor },
                                          { key: 'very_poor', label: t('reports.survey.very_poor_1'), color: RATING_COLORS.very_poor },
                                       ].map((item) => (
                                          <div key={item.key} className="inline-flex items-center gap-1.5">
                                             <span
                                                className="w-2 h-2 rounded-full inline-block"
                                                style={{ backgroundColor: item.color }}
                                             />
                                             <span>{item.label}</span>
                                          </div>
                                       ))}
                                    </div>
                                 )}
                              />
                              <Bar
                                 dataKey="excellent"
                                 name={t('reports.survey.excellent_5')}
                                 stackId="ratingStack"
                                 fill={RATING_COLORS.excellent}
                                 isAnimationActive={false}
                              />
                              <Bar
                                 dataKey="good"
                                 name={t('reports.survey.good_4')}
                                 stackId="ratingStack"
                                 fill={RATING_COLORS.good}
                                 isAnimationActive={false}
                              />
                              <Bar
                                 dataKey="satisfied"
                                 name={t('reports.survey.satisfied_3')}
                                 stackId="ratingStack"
                                 fill={RATING_COLORS.satisfied}
                                 isAnimationActive={false}
                              />
                              <Bar
                                 dataKey="poor"
                                 name={t('reports.survey.poor_2')}
                                 stackId="ratingStack"
                                 fill={RATING_COLORS.poor}
                                 isAnimationActive={false}
                              />
                              <Bar
                                 dataKey="very_poor"
                                 name={t('reports.survey.very_poor_1')}
                                 stackId="ratingStack"
                                 fill={RATING_COLORS.very_poor}
                                 radius={[4, 4, 0, 0]}
                                 isAnimationActive={false}
                              />
                           </BarChart>
                        </ResponsiveContainer>
                     )}
                  </div>
               </div>

               {/* 1st Row Right: Average Rating By Category (Horizontal Bar Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-2">
                     <h3 className="text-sm font-bold text-primary">{t('reports.survey.average_rating_by_category')}</h3>
                  </div>
                  <div className="h-72 w-full mt-2">
                     {charts.average_rating_by_category.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-secondary">
                           {t('reports.survey.no_category_averages')}
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <BarChart
                              layout="vertical"
                              data={charts.average_rating_by_category}
                              margin={{ top: 15, right: 35, left: 20, bottom: 5 }}
                           >
                              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
                              <XAxis
                                 type="number"
                                 domain={[0, 5]}
                                 ticks={[0, 1, 2, 3, 4, 5]}
                                 tick={{ fontSize: 10, fill: '#718096' }}
                              />
                              <YAxis
                                 type="category"
                                 dataKey="category"
                                 width={180}
                                 tick={{ fontSize: 11, fill: '#003366', fontWeight: 600 }}
                              />
                              <Tooltip
                                 cursor={{ fill: 'rgba(0, 51, 102, 0.04)' }}
                                 formatter={(val: any) => [`${Number(val).toFixed(2)} / 5.00`, t('reports.survey.average_rating')]}
                                 contentStyle={{
                                    fontSize: '12px',
                                    borderRadius: '12px',
                                    borderColor: '#e0e0e0',
                                    boxShadow: 'none',
                                 }}
                              />
                              <Bar
                                 dataKey="average_rating"
                                 fill="#003366"
                                 radius={[0, 6, 6, 0]}
                                 maxBarSize={24}
                                 isAnimationActive={false}
                              >
                                 <LabelList
                                    dataKey="average_rating"
                                    position="right"
                                    offset={8}
                                    fill="#003366"
                                    fontSize={11}
                                    fontWeight={700}
                                    style={{ fontSize: '11px', fontWeight: 700, fill: '#003366' }}
                                    formatter={(v: any) => (Number(v) > 0 ? Number(v).toFixed(2) : '')}
                                 />
                              </Bar>
                           </BarChart>
                        </ResponsiveContainer>
                     )}
                  </div>
               </div>
            </div>

            {/* 2nd Row: Monthly Overall Service Satisfactory Trend (Line Chart - Full Width) */}
            <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
               <div className="mb-2">
                  <h3 className="text-sm font-bold text-primary">{t('reports.survey.monthly_overall_trend')}</h3>
               </div>
               <div className="h-64 w-full mt-2">
                  {charts.monthly_satisfaction_trend.length === 0 ? (
                     <div className="h-full flex items-center justify-center text-xs text-secondary">
                        {t('reports.survey.no_monthly_trend_data')}
                     </div>
                  ) : (
                     <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                           data={charts.monthly_satisfaction_trend}
                           margin={{ top: 20, right: 30, left: -10, bottom: 10 }}
                        >
                           <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                           <XAxis
                              dataKey="month"
                              tick={{ fontSize: 11, fill: '#003366' }}
                           />
                           <YAxis
                              domain={[1, 5]}
                              ticks={[1, 2, 3, 4, 5]}
                              tick={{ fontSize: 10, fill: '#718096' }}
                           />
                           <Tooltip
                              formatter={(val: any, _name: any, item: any) => [
                                 `${Number(val).toFixed(2)} / 5.00 (${t('reports.survey.responses_count', { count: item.payload.total_responses })})`,
                                 t('results.survey.section_overall_service_satisfactory'),
                              ]}
                              contentStyle={{
                                 fontSize: '12px',
                                 borderRadius: '12px',
                                 borderColor: '#e0e0e0',
                                 boxShadow: 'none',
                              }}
                           />
                           <Line
                              type="monotone"
                              dataKey="average_rating"
                              name={t('results.survey.section_overall_service_satisfactory')}
                              stroke="#003366"
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: '#003366', strokeWidth: 0 }}
                              activeDot={{ r: 6, fill: '#009688' }}
                              isAnimationActive={false}
                           >
                              <LabelList
                                 dataKey="average_rating"
                                 position="top"
                                 offset={10}
                                 fill="#003366"
                                 fontSize={11}
                                 fontWeight={600}
                                 style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                                 formatter={(v: any) => (Number(v) > 0 ? Number(v).toFixed(2) : '')}
                              />
                           </Line>
                        </LineChart>
                     </ResponsiveContainer>
                  )}
               </div>
            </div>
         </div>

         {/* Section: Customer Survey Responses Records Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.survey.customer_survey_responses')}</h3>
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
                     placeholder={t('reports.survey.search_booking_lab_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.survey.no_survey_responses')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[1100px]">
                     {/* Two-Level Header: Spanning Columns */}
                     <thead>
                        <tr className="border-b border-light-gray bg-slate-50 text-xs font-bold text-secondary">
                           <th
                              rowSpan={2}
                              className="px-4 py-3.5 whitespace-nowrap min-w-[130px] border-r border-b border-light-gray align-middle text-xs font-bold text-secondary bg-field"
                           >
                              {t('booking.common.booking_id')}
                           </th>
                           <th
                              rowSpan={2}
                              className="px-4 py-3.5 whitespace-nowrap min-w-[150px] border-r border-b border-light-gray align-middle text-xs font-bold text-secondary bg-field"
                           >
                              {t('common.laboratory')}
                           </th>
                           {serviceQuestions.length > 0 && (
                              <th
                                 colSpan={serviceQuestions.length}
                                 className="px-3 py-2.5 text-center border-r border-b border-light-gray bg-primary/5 text-primary text-xs font-bold"
                              >
                                 {t('results.survey.section_service')}
                              </th>
                           )}
                           {staffQuestions.length > 0 && (
                              <th
                                 colSpan={staffQuestions.length}
                                 className="px-3 py-2.5 text-center border-r border-b border-light-gray bg-primary/5 text-primary text-xs font-bold"
                              >
                                 {t('results.survey.section_staff')}
                              </th>
                           )}
                           {generalQuestions.length > 0 && (
                              <th
                                 colSpan={generalQuestions.length}
                                 className="px-3 py-2.5 text-center border-r border-b border-light-gray bg-primary/5 text-primary text-xs font-bold"
                              >
                                 {t('results.survey.section_general')}
                              </th>
                           )}
                           {overallQuestions.length > 0 && (
                              <th
                                 colSpan={overallQuestions.length}
                                 className="px-3 py-2.5 text-center border-r border-b border-light-gray bg-primary/5 text-primary text-xs font-bold"
                              >
                                 {t('reports.survey.overall')}
                              </th>
                           )}
                           {otherQuestions.length > 0 && (
                              <th
                                 colSpan={otherQuestions.length}
                                 className="px-3 py-2.5 text-center border-r border-b border-light-gray bg-primary/5 text-primary text-xs font-bold"
                              >
                                 {t('reports.survey.other')}
                              </th>
                           )}
                           <th
                              rowSpan={2}
                              className="px-4 py-3.5 text-center whitespace-nowrap border-b border-light-gray min-w-[110px] align-middle text-xs font-bold text-secondary bg-field"
                           >
                              {t('reports.survey.average_rating')}
                           </th>
                        </tr>

                        {/* Level 2 Sub-Header: Individual Criteria Columns */}
                        <tr className="bg-field border-b border-light-gray text-xs font-semibold text-secondary">
                           {/* Service Criteria */}
                           {serviceQuestions.map((q, idx) => (
                              <th
                                 key={q.question_id}
                                 className={`px-2.5 py-3 text-center whitespace-normal text-[10px] font-semibold leading-tight max-w-[110px] text-secondary border-r ${idx === serviceQuestions.length - 1 ? 'border-light-gray' : 'border-light-gray/40'
                                    }`}
                                 title={q.description}
                              >
                                 {toTitleCase(q.description)}
                              </th>
                           ))}

                           {/* Staff Criteria */}
                           {staffQuestions.map((q, idx) => (
                              <th
                                 key={q.question_id}
                                 className={`px-2.5 py-3 text-center whitespace-normal text-[10px] font-semibold leading-tight max-w-[110px] text-secondary border-r ${idx === staffQuestions.length - 1 ? 'border-light-gray' : 'border-light-gray/40'
                                    }`}
                                 title={q.description}
                              >
                                 {toTitleCase(q.description)}
                              </th>
                           ))}

                           {/* General Criteria */}
                           {generalQuestions.map((q, idx) => (
                              <th
                                 key={q.question_id}
                                 className={`px-2.5 py-3 text-center whitespace-normal text-[10px] font-semibold leading-tight max-w-[110px] text-secondary border-r ${idx === generalQuestions.length - 1 ? 'border-light-gray' : 'border-light-gray/40'
                                    }`}
                                 title={q.description}
                              >
                                 {toTitleCase(q.description)}
                              </th>
                           ))}

                           {/* Overall Criteria */}
                           {overallQuestions.map((q) => (
                              <th
                                 key={q.question_id}
                                 className="px-2.5 py-3 text-center whitespace-normal text-[10px] font-semibold leading-tight max-w-[120px] text-secondary border-r border-light-gray"
                                 title={q.description}
                              >
                                 {toTitleCase(q.description)}
                              </th>
                           ))}

                           {/* Other Criteria */}
                           {otherQuestions.map((q) => (
                              <th
                                 key={q.question_id}
                                 className="px-2.5 py-3 text-center whitespace-normal text-[10px] font-semibold leading-tight max-w-[120px] text-secondary border-r border-light-gray"
                                 title={q.description}
                              >
                                 {toTitleCase(q.description)}
                              </th>
                           ))}
                        </tr>
                     </thead>

                     {/* Table Body */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                        {paginatedRecords.map((r: SurveyRecordItem) => (
                           <tr key={r.survey_id} className="hover:bg-slate-50/60 transition">
                              <td className="px-4 py-3 align-middle whitespace-nowrap border-r border-light-gray">
                                 <CopyableId id={r.booking_id} />
                              </td>
                              <td className="px-4 py-3 align-middle font-medium text-primary max-w-[160px] truncate border-r border-light-gray" title={r.laboratory}>
                                 {r.laboratory}
                              </td>

                              {/* Service Ratings */}
                              {serviceQuestions.map((q, idx) => (
                                 <td
                                    key={q.question_id}
                                    className={`px-2.5 py-3 text-center align-middle whitespace-nowrap border-r ${idx === serviceQuestions.length - 1 ? 'border-light-gray' : 'border-light-gray/40'
                                       }`}
                                 >
                                    {renderRatingBadge(r.ratings[q.question_id])}
                                 </td>
                              ))}

                              {/* Staff Ratings */}
                              {staffQuestions.map((q, idx) => (
                                 <td
                                    key={q.question_id}
                                    className={`px-2.5 py-3 text-center align-middle whitespace-nowrap border-r ${idx === staffQuestions.length - 1 ? 'border-light-gray' : 'border-light-gray/40'
                                       }`}
                                 >
                                    {renderRatingBadge(r.ratings[q.question_id])}
                                 </td>
                              ))}

                              {/* General Ratings */}
                              {generalQuestions.map((q, idx) => (
                                 <td
                                    key={q.question_id}
                                    className={`px-2.5 py-3 text-center align-middle whitespace-nowrap border-r ${idx === generalQuestions.length - 1 ? 'border-light-gray' : 'border-light-gray/40'
                                       }`}
                                 >
                                    {renderRatingBadge(r.ratings[q.question_id])}
                                 </td>
                              ))}

                              {/* Overall Rating */}
                              {overallQuestions.map((q) => (
                                 <td
                                    key={q.question_id}
                                    className="px-2.5 py-3 text-center align-middle whitespace-nowrap border-r border-light-gray"
                                 >
                                    {renderRatingBadge(r.ratings[q.question_id])}
                                 </td>
                              ))}

                              {/* Other Rating */}
                              {otherQuestions.map((q) => (
                                 <td
                                    key={q.question_id}
                                    className="px-2.5 py-3 text-center align-middle whitespace-nowrap border-r border-light-gray"
                                 >
                                    {renderRatingBadge(r.ratings[q.question_id])}
                                 </td>
                              ))}

                              {/* Average Rating Pill */}
                              <td className="px-4 py-3 text-center align-middle whitespace-nowrap">
                                 <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-50 text-[#d97706] border border-amber-200 shadow-2xs">
                                    <span>★</span>
                                    <span>{r.average_rating ? r.average_rating.toFixed(2) : '0.00'}</span>
                                 </span>
                              </td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            )}

            {/* Pagination Controls */}
            {filteredRecords.length > pageSize && (
               <div className="p-4 border-t border-light-gray">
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

export default SurveyReportView;
