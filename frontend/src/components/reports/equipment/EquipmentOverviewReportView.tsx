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
import type { EquipmentOverviewReportResponse } from '../../../services/reports';
import TablePagination from '../../equipment/tabs/shared/TablePagination';
import {
   formatDateFullMonth,
   buildReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type ActiveReportMeta,
} from '../common/reportUtils';
import { formatDate } from '../../../utils/dateUtils';
import { localizeNames, reportLabel } from '../common/reportLabels';

interface EquipmentOverviewReportViewProps {
   data: EquipmentOverviewReportResponse;
   metadata: ActiveReportMeta;
   resolvedNames: {
      faculty: string;
      lab: string;
   };
}

const EQUIPMENT_STATUS_COLORS: Record<string, string> = {
   ACTIVE: '#2e7d32',       // green
   MAINTENANCE: '#d4af37',  // yellow
   CALIBRATION: '#f57c00',  // orange
   IN_BREAKDOWN: '#f44336', // red
};

const CHARGING_TYPE_COLORS: Record<string, string> = {
   TIME: '#5c6bc0',    // indigo
   SAMPLE: '#009688',  // teal
};

const getChargingTypeBadgeStyle = (type: string) => {
   switch (type) {
      case 'SAMPLE':
         return 'bg-light-teal text-teal border-teal/20';
      case 'TIME':
      default:
         return 'bg-light-indigo text-indigo border-indigo/20';
   }
};

const getEquipmentStatusBadgeStyle = (status: string) => {
   switch (status) {
      case 'ACTIVE':
         return 'bg-light-green text-green border-green/20';
      case 'MAINTENANCE':
         return 'bg-light-yellow text-amber-800 border-yellow/30';
      case 'CALIBRATION':
         return 'bg-light-orange text-orange border-orange/20';
      case 'IN_BREAKDOWN':
         return 'bg-light-red text-red border-red/20';
      default:
         return 'bg-field text-secondary border-light-gray';
   }
};

export const EquipmentOverviewReportView: React.FC<EquipmentOverviewReportViewProps> = ({
   data,
   metadata,
   resolvedNames,
}) => {
   const { t } = useTranslation();

   // Chart labels from the reports API, in the active language
   const charts = useMemo(
      () => ({
         ...data.charts,
         charging_types: localizeNames(t, data.charts.charging_types, 'type'),
         equipment_status: localizeNames(t, data.charts.equipment_status, 'status'),
      }),
      [data.charts, t]
   );
   const [tableSearch, setTableSearch] = useState('');
   const [page, setPage] = useState(1);
   const [exportingPdf, setExportingPdf] = useState(false);
   const chartsContainerRef = useRef<HTMLDivElement>(null);
   const pageSize = 10;

   const formatEquipmentStatusLabel = (status: string) => {
      switch (status) {
         case 'ACTIVE':
            return t('common.active');
         case 'MAINTENANCE':
            return t('reports.equipment.status_under_maintenance');
         case 'CALIBRATION':
            return t('reports.equipment.status_under_calibration');
         case 'IN_BREAKDOWN':
            return t('equipment.common.breakdown');
         default:
            return status;
      }
   };

   // Filtered Equipment Records for Table Search
   const filteredEquipmentRecords = useMemo(() => {
      if (!data?.records) return [];
      if (!tableSearch.trim()) return data.records;
      const q = tableSearch.toLowerCase().trim();
      return data.records.filter(
         (r) =>
            r.equipment_name.toLowerCase().includes(q) ||
            r.tag_number.toLowerCase().includes(q) ||
            r.laboratory.toLowerCase().includes(q) ||
            r.status.toLowerCase().includes(q) ||
            reportLabel(t, r.charging_type, r.charging_type_label).toLowerCase().includes(q)
      );
   }, [data?.records, tableSearch, t]);

   // Paginated Equipment Records
   const paginatedEquipmentRecords = useMemo(() => {
      const start = (page - 1) * pageSize;
      return filteredEquipmentRecords.slice(start, start + pageSize);
   }, [filteredEquipmentRecords, page, pageSize]);

   // Export to Excel
   const handleExportExcel = () => {
      // the Export button is disabled when there are no records
      const headers = [
         t('equipment.common.equipment'),
         t('reports.equipment.tag_no'),
         t('common.laboratory'),
         t('common.status'),
         t('equipment.common.charging_type'),
         t('reports.equipment.rate_internal'),
         t('reports.equipment.rate_external'),
         t('reports.common.total_bookings'),
         t('reports.equipment.total_hours'),
      ];

      const rows = filteredEquipmentRecords.map((r) => [
         r.equipment_name,
         r.tag_number,
         r.laboratory,
         formatEquipmentStatusLabel(r.status),
         reportLabel(t, r.charging_type, r.charging_type_label),
         `RM ${Number(r.rate_internal).toFixed(2)}`,
         `RM ${Number(r.rate_external).toFixed(2)}`,
         r.total_bookings,
         r.total_hours.toFixed(1),
      ]);

      downloadXlsxWorkbook(
         [{ name: t('reports.common.type_equipment_overview'), headers, rows }],
         buildReportExportFilename('Equipment', metadata.dateFrom, metadata.dateTo, 'xlsx', 'Overview')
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

         // Title beside logo: Equipment Overview Report
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(t('reports.equipment.equipment_overview_report'), margin + logoWidth + 9, 18.5);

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
         const paramText = `${t('common.faculty')}: ${resolvedNames.faculty}   |   ${t('common.laboratory')}: ${resolvedNames.lab}   |   ${t('reports.common.period')}: ${periodFormatted}`;
         doc.text(paramText, margin + 4, 33.5);

         // Wait brief moment to ensure all SVG charts and labels are settled
         await new Promise((resolve) => setTimeout(resolve, 100));

         // Capture Executive Section (3 Infographics)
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
         if (filteredEquipmentRecords.length > 0) {
            doc.addPage('a4', 'landscape');

            // Header on Page 2
            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 51, 102);
            doc.text(t('reports.equipment.equipment_records'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(
               t('reports.common.records_matching_filter', { count: filteredEquipmentRecords.length }),
               margin,
               21
            );

            const eqTableHeaders = [
               t('equipment.common.equipment'),
               t('reports.equipment.tag_no'),
               t('common.laboratory'),
               t('common.status'),
               t('equipment.common.charging_type'),
               t('reports.equipment.rate_internal'),
               t('reports.equipment.rate_external'),
               t('reports.common.total_bookings'),
               t('reports.equipment.total_hours'),
            ];

            const eqTableData = filteredEquipmentRecords.map((r) => [
               r.equipment_name,
               r.tag_number || '—',
               r.laboratory,
               formatEquipmentStatusLabel(r.status),
               reportLabel(t, r.charging_type, r.charging_type_label),
               `RM ${Number(r.rate_internal).toFixed(2)}`,
               `RM ${Number(r.rate_external).toFixed(2)}`,
               String(r.total_bookings),
               r.total_hours.toFixed(1),
            ]);

            autoTable(doc, {
               startY: 25,
               head: [eqTableHeaders],
               body: eqTableData,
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
                  0: { fontStyle: 'bold', cellWidth: 46 },
                  1: { font: 'courier', cellWidth: 28 },
                  2: { cellWidth: 42 },
                  3: { halign: 'center', cellWidth: 28 },
                  4: { halign: 'center', cellWidth: 28 },
                  5: { halign: 'right', fontStyle: 'bold', cellWidth: 26 },
                  6: { halign: 'right', fontStyle: 'bold', cellWidth: 26 },
                  7: { halign: 'center', cellWidth: 24 },
                  8: { halign: 'center', fontStyle: 'bold', cellWidth: 25 },
               },
               didParseCell: (dataCell) => {
                  if (dataCell.section === 'head') {
                     if (
                        dataCell.column.index === 3 ||
                        dataCell.column.index === 4 ||
                        dataCell.column.index === 7 ||
                        dataCell.column.index === 8
                     ) {
                        dataCell.cell.styles.halign = 'center';
                     } else if (dataCell.column.index === 5 || dataCell.column.index === 6) {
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

         doc.save(buildReportExportFilename('Equipment', metadata.dateFrom, metadata.dateTo, 'pdf', 'Overview'));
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
               <h2 className="text-base font-extrabold text-primary">{t('reports.equipment.equipment_overview_report')}</h2>
               <p className="text-xs text-secondary mt-0.5">
                  <span>{resolvedNames.faculty}</span>
                  {' • '}
                  <span>{resolvedNames.lab}</span>
                  {' • '}
                  <span>{formatDateFullMonth(metadata.dateFrom)} - {formatDateFullMonth(metadata.dateTo)}</span>
               </p>
            </div>

            {/* Export Buttons (Hidden during print) */}
            <div className="flex items-center gap-2 print:hidden">
               <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={filteredEquipmentRecords.length === 0}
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

         {/* Equipment Infographics (1 row - 3 grids) */}
         <div ref={chartsContainerRef} className="space-y-6 bg-white p-2 sm:p-4 rounded-2xl">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr_1.4fr] gap-4 print:grid-cols-[1fr_1.1fr_1.4fr]">
               {/* Grid 1: Equipment By Charging Type (Pie Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.equipment.equipment_by_charging_type')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.charging_types.length === 0 || !charts.charging_types.some((c) => c.count > 0) ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.equipment.no_charging_type_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <PieChart>
                              <Pie
                                 data={charts.charging_types}
                                 cx="30%"
                                 cy="50%"
                                 innerRadius={24}
                                 outerRadius={38}
                                 paddingAngle={3}
                                 dataKey="count"
                                 nameKey="name"
                                 isAnimationActive={false}
                              >
                                 {charts.charging_types.map((entry, index) => (
                                    <Cell
                                       key={`charge-cell-${index}`}
                                       fill={CHARGING_TYPE_COLORS[entry.type] || '#003366'}
                                    />
                                 ))}
                              </Pie>
                              <Tooltip
                                 formatter={(val: any, _name: any, item: any) => [
                                    `${val} (${item.payload.percentage}%)`,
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
                                    maxHeight: '230px',
                                    overflowY: 'visible',
                                    paddingLeft: '6px',
                                    lineHeight: '26px',
                                 }}
                                 formatter={(val, entry: any) => {
                                    const item =
                                       charts.charging_types.find(
                                          (c) => c.name === val || c.type === val,
                                       ) || entry?.payload;
                                    const count = item?.count ?? 0;
                                    const pct = item?.percentage ?? 0;
                                    return (
                                       <span className="inline-flex items-center text-xs ml-0.5 py-1 leading-relaxed">
                                          <span className="w-[68px] font-medium text-primary text-xs pb-1" title={val}>
                                             {val}
                                          </span>
                                          <span className="font-bold text-primary tabular-nums text-right min-w-[16px] text-xs pb-1">
                                             {count}
                                          </span>
                                          <span className="text-secondary font-normal ml-1 tabular-nums text-right min-w-[34px] text-xs pb-1">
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

               {/* Grid 2: Equipment Status Breakdown (Pie Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.equipment.equipment_status_breakdown')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.equipment_status.length === 0 || !charts.equipment_status.some((s) => s.count > 0) ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.equipment.no_equipment_status_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <PieChart>
                              <Pie
                                 data={charts.equipment_status}
                                 cx="34%"
                                 cy="50%"
                                 innerRadius={25}
                                 outerRadius={40}
                                 paddingAngle={3}
                                 dataKey="count"
                                 nameKey="name"
                                 isAnimationActive={false}
                              >
                                 {charts.equipment_status.map((entry, index) => (
                                    <Cell
                                       key={`equip-status-${index}`}
                                       fill={EQUIPMENT_STATUS_COLORS[entry.status] || '#2e7d32'}
                                    />
                                 ))}
                              </Pie>
                              <Tooltip
                                 formatter={(val: any, _name: any, item: any) => [
                                    `${val} (${item.payload.percentage}%)`,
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
                                    maxHeight: '230px',
                                    overflowY: 'visible',
                                    paddingLeft: '6px',
                                    lineHeight: '26px',
                                 }}
                                 formatter={(val, entry: any) => {
                                    const item =
                                       charts.equipment_status.find(
                                          (s) => s.name === val || s.status === val,
                                       ) || entry?.payload;
                                    const count = item?.count ?? 0;
                                    const pct = item?.percentage ?? 0;
                                    return (
                                       <span className="inline-flex items-center text-[11px] sm:text-xs ml-0.5 py-1 leading-relaxed">
                                          <span className="w-[105px] font-medium text-primary text-[11px] pb-1" title={val}>
                                             {val}
                                          </span>
                                          <span className="font-bold text-primary tabular-nums text-right min-w-[16px] text-[11px] pb-1">
                                             {count}
                                          </span>
                                          <span className="text-secondary font-normal ml-1 tabular-nums text-right min-w-[34px] text-[11px] pb-1">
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

               {/* Grid 3: Most Frequently Used Equipment (Horizontal Bar Chart) */}
               <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                  <div className="mb-4">
                     <h3 className="text-sm font-bold text-primary">{t('reports.equipment.most_frequently_used_equipment')}</h3>
                  </div>
                  <div className="h-64 w-full">
                     {charts.most_used.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                           <Inbox size={32} className="opacity-40 text-primary mb-1" />
                           <p className="text-xs text-secondary">{t('reports.equipment.no_equipment_usage_data')}</p>
                        </div>
                     ) : (
                        <ResponsiveContainer width="100%" height="100%">
                           <BarChart
                              data={charts.most_used.slice(0, 5)}
                              layout="vertical"
                              margin={{ top: 5, right: 45, left: 10, bottom: 5 }}
                           >
                              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
                              <XAxis
                                 type="number"
                                 domain={[0, (dataMax: number) => (dataMax > 0 ? Math.ceil(dataMax * 1.25) + 1 : 5)]}
                                 tick={{ fontSize: 10, fill: '#718096' }}
                              />
                              <YAxis
                                 type="category"
                                 dataKey="name"
                                 width={125}
                                 tick={{ fontSize: 10, fill: '#003366' }}
                              />
                              <Tooltip
                                 cursor={{ fill: 'rgba(13, 71, 161, 0.05)' }}
                                 formatter={(value: any) => [t('reports.equipment.hours_value', { hours: Number(value).toFixed(1) }), t('reports.equipment.total_hours')]}
                                 contentStyle={{
                                    fontSize: '12px',
                                    borderRadius: '12px',
                                    borderColor: '#e0e0e0',
                                 }}
                              />
                              <Bar
                                 dataKey="hours"
                                 fill="#0d47a1"
                                 isAnimationActive={false}
                                 radius={[0, 6, 6, 0]}
                                 maxBarSize={22}
                              >
                                 <LabelList
                                    dataKey="hours"
                                    position="right"
                                    offset={8}
                                    fill="#0d47a1"
                                    fontSize={11}
                                    fontWeight={600}
                                    style={{ fontSize: '11px', fontWeight: 600, fill: '#0d47a1' }}
                                    formatter={(v: any) => (Number(v) > 0 ? t('reports.equipment.hours_short', { hours: Number(v).toFixed(1) }) : '')}
                                 />
                              </Bar>
                           </BarChart>
                        </ResponsiveContainer>
                     )}
                  </div>
               </div>
            </div>
         </div>

         {/* Equipment Records Table */}
         <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
            <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
               <div>
                  <h3 className="text-base font-bold text-primary">{t('reports.equipment.equipment_records')}</h3>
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
                     placeholder={t('reports.equipment.search_equipment_placeholder')}
                     className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
               </div>
            </div>

            {filteredEquipmentRecords.length === 0 ? (
               <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                  <Inbox size={32} className="opacity-40 text-primary mb-1" />
                  <p className="text-xs text-secondary">{t('reports.equipment.no_equipment_records')}</p>
               </div>
            ) : (
               <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                     <thead>
                        <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                           <th className="px-4 py-4">{t('equipment.common.equipment')}</th>
                           <th className="px-4 py-4">{t('reports.equipment.tag_no')}</th>
                           <th className="px-4 py-4">{t('common.laboratory')}</th>
                           <th className="px-4 py-4 text-center">{t('common.status')}</th>
                           <th className="px-4 py-4 text-center">{t('equipment.common.charging_type')}</th>
                           <th className="px-4 py-4 text-right">{t('reports.equipment.rate_internal')}</th>
                           <th className="px-4 py-4 text-right">{t('reports.equipment.rate_external')}</th>
                           <th className="px-4 py-4 text-center">{t('reports.common.total_bookings')}</th>
                           <th className="px-4 py-4 text-center">{t('reports.equipment.total_hours')}</th>
                        </tr>
                     </thead>
                     {/* On screen view (paginated) */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                        {paginatedEquipmentRecords.map((r) => (
                           <tr key={r.equipment_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[200px] truncate leading-snug">
                                 {r.equipment_name}
                              </td>
                              <td className="px-4 py-4 align-middle font-mono text-xs whitespace-nowrap font-semibold text-primary">
                                 {r.tag_number || '—'}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getEquipmentStatusBadgeStyle(
                                       r.status,
                                    )}`}
                                 >
                                    {formatEquipmentStatusLabel(r.status)}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getChargingTypeBadgeStyle(
                                       r.charging_type,
                                    )}`}
                                 >
                                    {reportLabel(t, r.charging_type, r.charging_type_label)}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.rate_internal).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.rate_external).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.total_bookings}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.total_hours.toFixed(1)}
                              </td>
                           </tr>
                        ))}
                     </tbody>

                     {/* Full print view across pages */}
                     <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                        {filteredEquipmentRecords.map((r) => (
                           <tr key={'print-' + r.equipment_id} className="hover:bg-slate-50/50 transition">
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[200px] truncate leading-snug">
                                 {r.equipment_name}
                              </td>
                              <td className="px-4 py-4 align-middle font-mono text-xs whitespace-nowrap font-semibold text-primary">
                                 {r.tag_number || '—'}
                              </td>
                              <td className="px-4 py-4 align-middle font-semibold text-primary max-w-[160px] truncate">
                                 {r.laboratory}
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getEquipmentStatusBadgeStyle(
                                       r.status,
                                    )}`}
                                 >
                                    {formatEquipmentStatusLabel(r.status)}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                 <span
                                    className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${getChargingTypeBadgeStyle(
                                       r.charging_type,
                                    )}`}
                                 >
                                    {reportLabel(t, r.charging_type, r.charging_type_label)}
                                 </span>
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.rate_internal).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-right font-semibold text-primary whitespace-nowrap">
                                 RM {Number(r.rate_external).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.total_bookings}
                              </td>
                              <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                 {r.total_hours.toFixed(1)}
                              </td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            )}

            {/* Pagination Footer (Hidden during print) */}
            {filteredEquipmentRecords.length > pageSize && (
               <div className="px-6 py-3.5 border-t border-light-gray bg-field/30 print:hidden">
                  <TablePagination
                     page={page}
                     pageSize={pageSize}
                     total={filteredEquipmentRecords.length}
                     onPageChange={setPage}
                     className="w-full"
                  />
               </div>
            )}
         </div>
      </div>
   );
};

export default EquipmentOverviewReportView;
