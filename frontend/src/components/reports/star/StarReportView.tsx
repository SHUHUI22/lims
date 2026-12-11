import { Fragment, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
   BarChart,
   Bar,
   XAxis,
   YAxis,
   CartesianGrid,
   Tooltip,
   ResponsiveContainer,
   PieChart,
   Pie,
   Cell,
   Legend,
   LabelList,
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
   ChevronDown,
   ChevronRight,
   ExternalLink,
   Inbox,
   Info,
   MessageSquare,
   Paperclip,
   Search,
} from 'lucide-react';
import { resolveAssetUrl } from '../../../services/auth.api';
import TablePagination from '../../equipment/tabs/shared/TablePagination';

import logo from '../../../assets/logo.png';
import {
   type ActiveReportMeta,
   buildStarReportExportFilename,
   downloadXlsxWorkbook,
   safeCaptureHtml2Canvas,
   type SpreadsheetExportSheet,
} from '../common/reportUtils';
import { formatDate as formatDateFullMonth } from '../../../utils/dateUtils';
import type {
   ReportFilterOptionsResponse,
   StarAllLabsRecordItem,
   StarAllLabsReportResponse,
   StarReportResponse,
   StarSingleLabReportResponse,
} from '../../../services/reports';
import { reportLabel, scItemText, starDecisionLabel, starElementName, starStatusLabel } from '../common/reportLabels';

interface StarReportViewProps {
   data: StarReportResponse;
   metadata: ActiveReportMeta;
   filterOptions: ReportFilterOptionsResponse | null;
}

// Format Date + Time e.g. "1 November 2026, 12:15 PM"
const formatDateTime = (dateStr: string | null | undefined): string => {
   if (!dateStr) return '-';
   const d = new Date(dateStr);
   if (isNaN(d.getTime())) return dateStr;
   const dateFormatted = formatDateFullMonth(d);
   const timeFormatted = d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
   });
   return `${dateFormatted}, ${timeFormatted}`;
};

const renderStarStatusBadge = (status: string, label: string = status) => {
   let colorClasses = 'border-slate-200 bg-slate-100 text-secondary';
   let bg = '#f1f5f9';
   let border = '#cbd5e1';
   let text = '#475569';

   if (status === 'Expired') {
      colorClasses = 'border-red/20 bg-light-red text-red';
      bg = '#fee2e2';
      border = '#fca5a5';
      text = '#b91c1c';
   } else if (status === 'Completed') {
      colorClasses = 'border-primary/20 bg-blue/80 text-primary';
      bg = '#e0f2fe';
      border = '#bae6fd';
      text = '#003366';
   } else if (status === 'Not Started') {
      colorClasses = 'border-slate-200 bg-slate-100 text-secondary';
      bg = '#f1f5f9';
      border = '#cbd5e1';
      text = '#475569';
   } else if (status.includes('Safety')) {
      colorClasses = 'border-orange/20 bg-light-orange text-orange';
      bg = '#ffedd5';
      border = '#fed7aa';
      text = '#c2410c';
   } else if (status.includes('Self') || status.includes('10-Element')) {
      colorClasses = 'border-purple/20 bg-light-purple text-purple';
      bg = '#f3e8ff';
      border = '#e9d5ff';
      text = '#7e22ce';
   } else if (status.includes('Verification')) {
      colorClasses = 'border-teal/20 bg-light-teal text-teal';
      bg = '#ccfbf1';
      border = '#99f6e4';
      text = '#0f766e';
   } else if (status.includes('Committee')) {
      colorClasses = 'border-green/20 bg-light-green text-green';
      bg = '#dcfce7';
      border = '#bbf7d0';
      text = '#15803d';
   }

   return (
      <span
         data-star-pdf-status-badge
         data-bg={bg}
         data-border={border}
         data-color={text}
         className={`inline-block font-bold rounded-full text-[11px] border whitespace-nowrap text-center align-middle shadow-2xs ${colorClasses}`}
         style={{
            display: 'inline-block',
            verticalAlign: 'middle',
            backgroundColor: bg,
            borderColor: border,
            color: text,
            fontSize: '11px',
            lineHeight: '16px',
            height: '22px',
            paddingTop: '2px',
            paddingBottom: '2px',
            paddingLeft: '10px',
            paddingRight: '10px',
            boxSizing: 'border-box',
         }}
      >
         {label}
      </span>
   );
};

// Pill styling matching Booking Records status pill
const renderStarStatusPill = (status: string, label: string = status) => {
   let colorClasses = 'border-slate-200 bg-slate-100 text-secondary';
   if (status === 'Expired') {
      colorClasses = 'border-red/20 bg-light-red text-red';
   } else if (status === 'Completed') {
      colorClasses = 'border-primary/20 bg-blue/80 text-primary';
   } else if (status === 'Not Started') {
      colorClasses = 'border-slate-200 bg-slate-100 text-secondary';
   } else if (status.includes('Safety')) {
      colorClasses = 'border-orange/20 bg-light-orange text-orange';
   } else if (status.includes('Self') || status.includes('10-Element')) {
      colorClasses = 'border-purple/20 bg-light-purple text-purple';
   } else if (status.includes('Verification')) {
      colorClasses = 'border-teal/20 bg-light-teal text-teal';
   } else if (status.includes('Committee')) {
      colorClasses = 'border-green/20 bg-light-green text-green';
   }

   return (
      <span
         className={`inline-flex items-center justify-center font-bold px-2.5 py-1 leading-none rounded-full text-[10px] border whitespace-nowrap shadow-2xs ${colorClasses}`}
      >
         {label}
      </span>
   );
};

const renderStarRatingBadge = (rating: string | number | null | undefined) => {
   if (!rating || rating === '-' || rating === '—') {
      return <span className="text-secondary font-medium">—</span>;
   }
   const num = Number(rating);
   if (isNaN(num)) {
      return <span className="text-secondary font-medium">—</span>;
   }
   return (
      <div className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-primary leading-none">
         <span>{num.toFixed(2)}</span>
         <span className="text-yellow text-xs font-bold select-none leading-none">★</span>
      </div>
   );
};

const drawPdfStar = (
   doc: any,
   cx: number,
   cy: number,
   r: number = 1.3,
   color: [number, number, number] = [217, 119, 6]
) => {
   const points: { x: number; y: number }[] = [];
   const spikes = 5;
   const innerR = r * 0.42;
   let rot = -Math.PI / 2;
   const step = Math.PI / spikes;

   for (let i = 0; i < spikes * 2; i++) {
      const radius = i % 2 === 0 ? r : innerR;
      points.push({
         x: cx + Math.cos(rot) * radius,
         y: cy + Math.sin(rot) * radius,
      });
      rot += step;
   }

   doc.setFillColor(...color);
   for (let i = 0; i < points.length; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      doc.triangle(cx, cy, p1.x, p1.y, p2.x, p2.y, 'F');
   }
};

const renderCellDash = (val: string | number | null | undefined) => {
   if (!val || val === '-' || val === '—') {
      return <span className="text-secondary font-medium">—</span>;
   }
   return val;
};

type TranslateFn = (key: string, options?: Record<string, any>) => string;

const renderEvidenceCell = (raw: any, t: TranslateFn) => {
   const files = parseEvidenceFiles(raw, t);
   if (files.length === 0) {
      return <span className="text-secondary font-medium">—</span>;
   }
   return (
      <div className="flex flex-col gap-1.5 min-w-[120px] max-w-[260px]">
         {files.map((file, fIdx) => (
            <a
               key={fIdx}
               href={resolveAssetUrl(file.file_url)}
               target="_blank"
               rel="noopener noreferrer"
               className="group inline-flex items-center gap-1.5 text-xs text-primary hover:text-selected hover:underline transition max-w-full"
               title={file.original_name}
            >
               <Paperclip size={12} className="text-secondary group-hover:text-primary shrink-0 transition" />
               <span className="truncate underline font-medium">{file.original_name}</span>
               <ExternalLink size={10} className="text-secondary/70 group-hover:text-primary shrink-0 transition" />
            </a>
         ))}
      </div>
   );
};

const getEvidenceFilename = (fileUrl: string, fallback: string) => {
   const path = fileUrl.split(/[?#]/, 1)[0].replace(/\\/g, '/');
   const encodedFilename = path.split('/').pop() || fallback;
   try {
      return decodeURIComponent(encodedFilename);
   } catch {
      return encodedFilename || fallback;
   }
};

const parseEvidenceFiles = (raw: any, t: TranslateFn): Array<{ file_url: string; original_name: string }> => {
   if (!raw) return [];
   if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed || trimmed === '-' || trimmed === '—') return [];
      if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
         try {
            const parsed = JSON.parse(trimmed);
            return parseEvidenceFiles(parsed, t);
         } catch {
            // ignore JSON error, treat as raw url string
         }
      }
      if (trimmed.startsWith('/') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || /\.(png|jpe?g|gif|webp|pdf|docx?|xlsx?)$/i.test(trimmed)) {
         const name = getEvidenceFilename(trimmed, t('reports.star.evidence_file'));
         return [{ file_url: trimmed, original_name: name }];
      }
      return [];
   }
   if (Array.isArray(raw)) {
      return raw
         .flatMap((item, idx) => {
            if (!item) return [];
            if (typeof item === 'string') {
               const clean = item.trim();
               if (!clean || clean === '-' || clean === '—') return [];
               if ((clean.startsWith('{') && clean.endsWith('}')) || (clean.startsWith('[') && clean.endsWith(']'))) {
                  try {
                     return parseEvidenceFiles(JSON.parse(clean), t);
                  } catch { }
               }
               const name = getEvidenceFilename(clean, t('reports.star.evidence_n', { n: idx + 1 }));
               return [{ file_url: clean, original_name: name }];
            }
            if (typeof item === 'object') {
               const url = item.file_url || item.url || '';
               if (!url) return [];
               const name =
                  item.original_name ||
                  item.name ||
                  item.filename ||
                  getEvidenceFilename(url, t('reports.star.evidence_n', { n: idx + 1 }));
               return [{ file_url: url, original_name: name }];
            }
            return [];
         })
         .filter((f): f is { file_url: string; original_name: string } => Boolean(f && f.file_url));
   }
   if (typeof raw === 'object') {
      const url = raw.file_url || raw.url || '';
      if (!url) return [];
      const name = raw.original_name || raw.name || raw.filename || getEvidenceFilename(url, t('reports.star.evidence_file'));
      return [{ file_url: url, original_name: name }];
   }
   return [];
};

const formatEvidenceForExport = (raw: any, t: TranslateFn): { text: string; href?: string; files: Array<{ file_url: string; original_name: string }> } => {
   const files = parseEvidenceFiles(raw, t);
   if (files.length === 0) return { text: '-', files: [] };
   const text = files.map((f, i) => f.original_name || t('reports.star.evidence_n', { n: i + 1 })).join('\n');
   const href = resolveAssetUrl(files[0].file_url);
   return { text, href, files };
};

const formatResponseTitleCase = (val: string | null | undefined, t: TranslateFn, fallback: string = '—') => {
   if (!val || val === '-' || val === '—') return fallback;
   const upper = val.toUpperCase().trim();
   if (upper === 'YES') return t('star.common.yes');
   if (upper === 'NO') return t('star.common.no');
   if (upper === 'N/A' || upper === 'NA') return t('common.not_applicable');
   return val.charAt(0).toUpperCase() + val.slice(1).toLowerCase();
};

const formatStatusTitleCase = (status: string | null | undefined, t: TranslateFn, fallback: string = '—') => {
   if (!status || status === '-' || status === '—') return fallback;
   const upper = status.toUpperCase().trim();
   if (upper === 'OPEN') return t('star.rtp.status_open');
   if (upper === 'COMPLETED') return t('common.status_completed');
   if (upper === 'VERIFIED') return t('star.common.status_verified');
   return status
      .replace(/_/g, ' ')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
};

// Colors matching RFAC Monitoring Dashboard Star Rating Distribution
const STAR_RATING_COLORS: Record<string, string> = {
   '6★': '#34d399', // emerald-400
   '5★': '#c084fc', // purple-400
   '4★': '#38bdf8', // sky-400
   '3★': '#fbbf24', // amber-400
   '2★': '#fb923c', // orange-400
   '1★': '#fb7185', // rose-400
};

export default function StarReportView({
   data,
   metadata,
   filterOptions,
}: StarReportViewProps) {
   const { t, i18n } = useTranslation();
   const [exportingPdf, setExportingPdf] = useState(false);
   const [exportingSpreadsheet, setExportingSpreadsheet] = useState(false);

   // Ref for capturing charts in PDF
   const chartsContainerRef = useRef<HTMLDivElement>(null);

   // Resolving names for display and exports
   const resolvedNames = useMemo(() => {
      let faculty = t('common.all_faculties');
      if (metadata.faculty !== 'ALL' && filterOptions?.faculties) {
         const f = filterOptions.faculties.find((item) => item.faculty_id === metadata.faculty);
         if (f) faculty = f.faculty_name;
      }
      let lab = t('lab.all_labs');
      if (metadata.lab !== 'ALL' && filterOptions?.laboratories) {
         const l = filterOptions.laboratories.find((item) => item.lab_id === metadata.lab);
         if (l) lab = l.lab_name;
      }
      const cycleYear = metadata.cycleYear || data.cycle_year || new Date().getFullYear();
      return { faculty, lab, cycleYear };
   }, [metadata, filterOptions, data, t]);

   // =========================================================================
   // STATE & PAGINATION: ALL LABS VIEW
   // =========================================================================
   const [allLabsSearch, setAllLabsSearch] = useState('');
   const [allLabsPage, setAllLabsPage] = useState(1);
   const allLabsPageSize = 10;

   const allLabsData = data.view_mode === 'ALL_LABS' ? (data as StarAllLabsReportResponse) : null;

   // Status chart labels in the active language
   const starStatusBreakdown = useMemo(
      () =>
         (allLabsData?.charts.star_status_breakdown ?? []).map((s) => ({
            ...s,
            label: reportLabel(t, s.status, s.label),
         })),
      [allLabsData, t]
   );

   const filteredAllLabsRecords = useMemo(() => {
      if (!allLabsData) return [];
      if (!allLabsSearch.trim()) return allLabsData.records;
      const q = allLabsSearch.toLowerCase().trim();
      return allLabsData.records.filter(
         (r) =>
            r.lab_name.toLowerCase().includes(q) ||
            r.faculty_name.toLowerCase().includes(q) ||
            r.current_stage_status.toLowerCase().includes(q) ||
            starStatusLabel(t, r.current_stage_status).toLowerCase().includes(q)
      );
   }, [allLabsData, allLabsSearch, t]);

   const paginatedAllLabsRecords = useMemo(() => {
      const start = (allLabsPage - 1) * allLabsPageSize;
      return filteredAllLabsRecords.slice(start, start + allLabsPageSize);
   }, [filteredAllLabsRecords, allLabsPage]);

   // =========================================================================
   // STATE & PAGINATION: SINGLE LAB VIEW
   // =========================================================================
   const singleLabData = data.view_mode === 'SINGLE_LAB' ? (data as StarSingleLabReportResponse) : null;
   const hasSpreadsheetData = data.view_mode === 'ALL_LABS'
      ? filteredAllLabsRecords.length > 0
      : Boolean(singleLabData?.lab_profile.has_active_cycle);
   const singleLabRatingHistory = singleLabData?.rating_history || [];

   // Table 1: Safety Compliance Pagination
   const [scPage, setScPage] = useState(1);
   const scPageSize = 10;
   const scItems = singleLabData?.safety_compliance?.items || [];
   const paginatedScItems = useMemo(() => {
      const start = (scPage - 1) * scPageSize;
      return scItems.slice(start, start + scPageSize);
   }, [scItems, scPage]);

   // Table 2: Checklist Audit Responses Filter & Pagination
   const [checklistElementFilter, setChecklistElementFilter] = useState('ALL');
   const [checklistResponseFilter, setChecklistResponseFilter] = useState('ALL');
   const [checklistPage, setChecklistPage] = useState(1);
   const [expandedChecklistItems, setExpandedChecklistItems] = useState<Set<string>>(new Set());

   const toggleChecklistExpand = (itemNo: string) => {
      setExpandedChecklistItems((prev) => {
         const next = new Set(prev);
         if (next.has(itemNo)) {
            next.delete(itemNo);
         } else {
            next.add(itemNo);
         }
         return next;
      });
   };
   const checklistPageSize = 10;
   const rawChecklistItems = singleLabData?.checklist_audit?.items || [];

   // Response statistics matching the Archived Self-Audit Attempt modal
   const checklistStats = useMemo(() => {
      let labYes = 0;
      let labNo = 0;
      let labNa = 0;
      let auditorDiscrepancies = 0;
      let auditorYes = 0;
      let auditorNo = 0;
      let auditorNa = 0;

      rawChecklistItems.forEach((it) => {
         const sAns = it.lab_self_audit?.toUpperCase();
         const vAns = it.auditor_assessment?.toUpperCase();

         if (sAns === 'YES') labYes++;
         else if (sAns === 'NO') labNo++;
         else if (sAns === 'N/A' || sAns === 'NA') labNa++;

         if (sAns && vAns && sAns !== vAns) {
            auditorDiscrepancies++;
         }

         if (vAns === 'YES') auditorYes++;
         else if (vAns === 'NO') auditorNo++;
         else if (vAns === 'N/A' || vAns === 'NA') auditorNa++;
      });

      return {
         labYes,
         labNo,
         labNa,
         auditorDiscrepancies,
         auditorYes,
         auditorNo,
         auditorNa,
      };
   }, [rawChecklistItems]);

   const filteredChecklistItems = useMemo(() => {
      let items = rawChecklistItems;
      if (checklistElementFilter !== 'ALL') {
         items = rawChecklistItems.filter((it) => it.element_code === checklistElementFilter);
      }

      if (checklistResponseFilter !== 'ALL') {
         if (checklistResponseFilter === 'LAB_YES') {
            items = items.filter((it) => it.lab_self_audit?.toUpperCase() === 'YES');
         } else if (checklistResponseFilter === 'LAB_NO') {
            items = items.filter((it) => it.lab_self_audit?.toUpperCase() === 'NO');
         } else if (checklistResponseFilter === 'LAB_NA') {
            items = items.filter((it) => {
               const ans = it.lab_self_audit?.toUpperCase();
               return ans === 'N/A' || ans === 'NA';
            });
         } else if (checklistResponseFilter === 'AUDITOR_REVISED') {
            items = items.filter((it) => {
               const sAns = it.lab_self_audit?.toUpperCase();
               const vAns = it.auditor_assessment?.toUpperCase();
               return Boolean(sAns && vAns && sAns !== vAns);
            });
         } else if (checklistResponseFilter === 'AUDITOR_YES') {
            items = items.filter((it) => it.auditor_assessment?.toUpperCase() === 'YES');
         } else if (checklistResponseFilter === 'AUDITOR_NO') {
            items = items.filter((it) => it.auditor_assessment?.toUpperCase() === 'NO');
         } else if (checklistResponseFilter === 'AUDITOR_NA') {
            items = items.filter((it) => {
               const ans = it.auditor_assessment?.toUpperCase();
               return ans === 'N/A' || ans === 'NA';
            });
         }
      }

      return [...items].sort((a, b) =>
         a.item_no.localeCompare(b.item_no, undefined, { numeric: true, sensitivity: 'base' })
      );
   }, [rawChecklistItems, checklistElementFilter, checklistResponseFilter]);

   const paginatedChecklistItems = useMemo(() => {
      const start = (checklistPage - 1) * checklistPageSize;
      return filteredChecklistItems.slice(start, start + checklistPageSize);
   }, [filteredChecklistItems, checklistPage]);

   // Dynamic Row Span calculation for Table 2 (Element & Sub-Element span across items AND their expanded rows)
   const spannedChecklistPageItems = useMemo(() => {
      const items = paginatedChecklistItems;
      const getItemDetailsInfo = (it: typeof items[0]) => {
         const selfEvidenceList = parseEvidenceFiles(it.self_audit_evidence, t);
         const auditorEvidenceList = parseEvidenceFiles(it.auditor_evidence, t);
         const hasSelfRemark = Boolean(
            it.self_audit_remark &&
            it.self_audit_remark.trim() &&
            it.self_audit_remark !== '-' &&
            it.self_audit_remark !== '—'
         );
         const hasAuditorRemark = Boolean(
            it.auditor_remark &&
            it.auditor_remark.trim() &&
            it.auditor_remark !== '-' &&
            it.auditor_remark !== '—'
         );
         const hasDetails =
            hasSelfRemark ||
            selfEvidenceList.length > 0 ||
            hasAuditorRemark ||
            auditorEvidenceList.length > 0;
         const isExpanded = hasDetails && expandedChecklistItems.has(it.item_no);
         return {
            selfEvidenceList,
            auditorEvidenceList,
            hasSelfRemark,
            hasAuditorRemark,
            hasDetails,
            isExpanded,
            rowCount: isExpanded ? 2 : 1,
         };
      };

      const result: (typeof items[0] & {
         elementRowSpan: number;
         subElementRowSpan: number;
         itemRowSpan: number;
         selfEvidenceList: ReturnType<typeof parseEvidenceFiles>;
         auditorEvidenceList: ReturnType<typeof parseEvidenceFiles>;
         hasSelfRemark: boolean;
         hasAuditorRemark: boolean;
         hasDetails: boolean;
         isExpanded: boolean;
      })[] = [];

      for (let i = 0; i < items.length; i++) {
         const info = getItemDetailsInfo(items[i]);
         const itemWithSpans = {
            ...items[i],
            elementRowSpan: 0,
            subElementRowSpan: 0,
            itemRowSpan: info.rowCount,
            ...info,
         };

         // Element Row Span (sums row count of all items in this element block)
         if (i === 0 || items[i].element_code !== items[i - 1].element_code) {
            let spanSum = 0;
            let idx = i;
            while (idx < items.length && items[idx].element_code === items[i].element_code) {
               spanSum += getItemDetailsInfo(items[idx]).rowCount;
               idx++;
            }
            itemWithSpans.elementRowSpan = spanSum;
         }

         // Sub-Element Row Span (sums row count of all items in this sub-element block)
         if (
            i === 0 ||
            items[i].element_code !== items[i - 1].element_code ||
            items[i].sub_element_title !== items[i - 1].sub_element_title
         ) {
            let spanSum = 0;
            let idx = i;
            while (
               idx < items.length &&
               items[idx].element_code === items[i].element_code &&
               items[idx].sub_element_title === items[i].sub_element_title
            ) {
               spanSum += getItemDetailsInfo(items[idx]).rowCount;
               idx++;
            }
            itemWithSpans.subElementRowSpan = spanSum;
         }

         result.push(itemWithSpans);
      }

      return result;
   }, [paginatedChecklistItems, expandedChecklistItems, t]);


   // Table 3: RTP Pagination
   const [rtpPage, setRtpPage] = useState(1);
   const rtpPageSize = 10;
   const rtpItems = singleLabData?.rtps?.items || [];
   const paginatedRtpItems = useMemo(() => {
      const start = (rtpPage - 1) * rtpPageSize;
      return rtpItems.slice(start, start + rtpPageSize);
   }, [rtpItems, rtpPage]);

   const auditSummaryTotals = useMemo(() => {
      const elements = singleLabData?.audit_summary?.elements || [];
      let selfTotalOriginal = 0;
      let selfNa = 0;
      let selfAfterNa = 0;
      let selfYes = 0;
      let verTotalOriginal = 0;
      let verNa = 0;
      let verAfterNa = 0;
      let verYes = 0;

      let hasSelf = false;
      let hasVer = false;

      elements.forEach((el) => {
         const sOrig = Number(el.self_audit.total_original_list);
         if (!isNaN(sOrig)) selfTotalOriginal += sOrig;
         const sNa = Number(el.self_audit.num_of_na);
         if (!isNaN(sNa)) {
            selfNa += sNa;
            hasSelf = true;
         }
         const sAft = Number(el.self_audit.total_after_na);
         if (!isNaN(sAft)) selfAfterNa += sAft;
         const sY = Number(el.self_audit.num_yes);
         if (!isNaN(sY)) selfYes += sY;

         const vOrig = Number(el.audit_verification.total_original_list);
         if (!isNaN(vOrig)) verTotalOriginal += vOrig;
         const vNa = Number(el.audit_verification.num_of_na);
         if (!isNaN(vNa)) {
            verNa += vNa;
            hasVer = true;
         }
         const vAft = Number(el.audit_verification.total_after_na);
         if (!isNaN(vAft)) verAfterNa += vAft;
         const vY = Number(el.audit_verification.num_yes);
         if (!isNaN(vY)) verYes += vY;
      });

      return {
         selfTotalOriginal: selfTotalOriginal || 158,
         selfNa: hasSelf ? selfNa : '—',
         selfAfterNa: hasSelf ? selfAfterNa : '—',
         selfYes: hasSelf ? selfYes : '—',
         verTotalOriginal: verTotalOriginal || 158,
         verNa: hasVer ? verNa : '—',
         verAfterNa: hasVer ? verAfterNa : '—',
         verYes: hasVer ? verYes : '—',
      };
   }, [singleLabData?.audit_summary?.elements]);

   // =========================================================================
   // EXPORT SPREADSHEET
   // =========================================================================
   const handleExportSpreadsheet = () => {
      if (data.view_mode === 'ALL_LABS' && allLabsData) {
         if (filteredAllLabsRecords.length === 0) return;
         const headers = [
            t('common.laboratory'),
            t('common.faculty'),
            t('reports.star.cycle_year'),
            t('reports.star.current_stage_status'),
            t('reports.star.proposed_rating'),
            t('star.common.final_awarded_rating'),
            t('reports.star.award_date'),
            t('common.valid_until'),
         ];

         const rows = filteredAllLabsRecords.map((r) => [
            r.lab_name,
            r.faculty_name,
            r.cycle_year,
            starStatusLabel(t, r.current_stage_status),
            r.proposed_rating,
            r.final_awarded_rating,
            r.award_date ? formatDateFullMonth(r.award_date) : '-',
            r.valid_until ? formatDateFullMonth(r.valid_until) : '-',
         ]);

         downloadXlsxWorkbook(
            [{ name: t('reports.star.sheet_star_records'), headers, rows }],
            buildStarReportExportFilename(resolvedNames.cycleYear, 'xlsx')
         );
         return;
      }

      if (data.view_mode === 'SINGLE_LAB' && singleLabData) {
         setExportingSpreadsheet(true);
         try {
            // Multi-tab workbook with the exact 5 tabs requested:
            // 1. Safety Compliance
            // 2. Checklist Audit Responses
            // 3. Audit Summary (10 Elements)
            // 4. Corrective Action Plans (RTP)
            // 5. Committee Decision
            const sheets: SpreadsheetExportSheet[] = [
               {
                  name: t('star.stages.stage_1_name'),
                  headers: [
                     t('star.table.no'),
                     t('star.table.sc_item'),
                     t('star.table.evaluation'),
                     t('star.common.evidence'),
                     t('common.remark'),
                  ],
                  rows: singleLabData.safety_compliance.items.map((it) => [
                     it.no,
                     scItemText(it, i18n.language),
                     it.evaluation,
                     formatEvidenceForExport(it.evidence_url, t),
                     it.remark || '-',
                  ]),
               },
               {
                  name: t('reports.star.checklist_audit_responses'),
                  headers: [
                     t('star.common.element'),
                     t('reports.star.item_no'),
                     t('star.table.sub_element'),
                     t('star.table.checklist_item'),
                     t('star.common.lab_self_audit'),
                     t('reports.star.self_audit_remark'),
                     t('reports.star.self_audit_evidence'),
                     t('star.common.auditor_assessment'),
                     t('reports.star.auditor_remark'),
                     t('reports.star.auditor_evidence'),
                  ],
                  rows: singleLabData.checklist_audit.items.map((it, idx, arr) => {
                     const isElementStart = idx === 0 || arr[idx - 1].element_code !== it.element_code;
                     let elementCount = 1;
                     if (isElementStart) {
                        for (let i = idx + 1; i < arr.length && arr[i].element_code === it.element_code; i++) {
                           elementCount++;
                        }
                     }

                     const isSubElementStart =
                        idx === 0 ||
                        arr[idx - 1].element_code !== it.element_code ||
                        arr[idx - 1].sub_element_title !== it.sub_element_title;
                     let subElementCount = 1;
                     if (isSubElementStart) {
                        for (
                           let i = idx + 1;
                           i < arr.length &&
                           arr[i].element_code === it.element_code &&
                           arr[i].sub_element_title === it.sub_element_title;
                           i++
                        ) {
                           subElementCount++;
                        }
                     }

                     const elementCell = isElementStart
                        ? {
                           text: `${it.element_code} - ${starElementName(t, it.element_code, it.element_name)}`,
                           mergeDown: elementCount - 1,
                        }
                        : null;

                     const subElementCell = isSubElementStart
                        ? {
                           text: it.sub_element_title,
                           mergeDown: subElementCount - 1,
                        }
                        : null;

                     return [
                        elementCell,
                        it.item_no,
                        subElementCell,
                        it.checklist_item,
                        formatResponseTitleCase(it.lab_self_audit, t, '-'),
                        it.self_audit_remark || '-',
                        formatEvidenceForExport(it.self_audit_evidence, t),
                        formatResponseTitleCase(it.auditor_assessment, t, '-'),
                        it.auditor_remark || '-',
                        formatEvidenceForExport(it.auditor_evidence, t),
                     ];
                  }),
               },
               {
                  name: t('reports.star.audit_summary_sheet'),
                  headerRows: [
                     [
                        { text: t('star.common.element'), mergeDown: 1 },
                        { text: t('star.common.weightage'), mergeDown: 1 },
                        { text: t('star.stages.stage_2_name'), mergeAcross: 6 },
                        { text: t('reports.star.audit_verification'), mergeAcross: 6 },
                     ],
                     [
                        { text: t('star.common.total_original_list'), index: 3 },
                        { text: t('common.not_applicable') },
                        { text: t('star.common.total_after_na') },
                        { text: t('star.common.yes') },
                        { text: t('star.common.pct_yes') },
                        { text: t('star.common.rating') },
                        { text: t('star.common.contribution_rating') },
                        { text: t('star.common.total_original_list') },
                        { text: t('common.not_applicable') },
                        { text: t('star.common.total_after_na') },
                        { text: t('star.common.yes') },
                        { text: t('star.common.pct_yes') },
                        { text: t('star.common.rating') },
                        { text: t('star.common.contribution_rating') },
                     ],
                  ],
                  rows: [
                     ...singleLabData.audit_summary.elements.map((el) => [
                        `${el.element_code} - ${starElementName(t, el.element_code, el.element_name)}`,
                        el.weightage_display,
                        el.self_audit.total_original_list ?? '-',
                        el.self_audit.num_of_na ?? '-',
                        el.self_audit.total_after_na ?? '-',
                        el.self_audit.num_yes ?? '-',
                        el.self_audit.percentage_yes,
                        el.self_audit.rating,
                        el.self_audit.contribution_rating,
                        el.audit_verification.total_original_list ?? '-',
                        el.audit_verification.num_of_na ?? '-',
                        el.audit_verification.total_after_na ?? '-',
                        el.audit_verification.num_yes ?? '-',
                        el.audit_verification.percentage_yes,
                        el.audit_verification.rating,
                        el.audit_verification.contribution_rating,
                     ]),
                     [
                        t('star.common.total'),
                        '100%',
                        auditSummaryTotals.selfTotalOriginal,
                        auditSummaryTotals.selfNa,
                        auditSummaryTotals.selfAfterNa,
                        auditSummaryTotals.selfYes,
                        '-',
                        '-',
                        singleLabData.audit_summary.final_self_star_rating,
                        auditSummaryTotals.verTotalOriginal,
                        auditSummaryTotals.verNa,
                        auditSummaryTotals.verAfterNa,
                        auditSummaryTotals.verYes,
                        '-',
                        '-',
                        singleLabData.audit_summary.final_verified_star_rating,
                     ],
                     [
                        { text: t('star.common.final_star_rating'), mergeAcross: 1 },
                        {
                           text: singleLabData.audit_summary.final_self_star_rating !== '-'
                              ? `${singleLabData.audit_summary.final_self_star_rating} ★`
                              : '—',
                           mergeAcross: 6,
                        },
                        {
                           text: singleLabData.audit_summary.final_verified_star_rating !== '-'
                              ? `${singleLabData.audit_summary.final_verified_star_rating} ★`
                              : '—',
                           mergeAcross: 6,
                        },
                     ],
                  ],
               },
               {
                  name: t('star.rtp.banner_title'),
                  headers: [
                     t('star.table.code_source'),
                     t('common.issue_description'),
                     t('star.rtp.corrective_action'),
                     t('common.assigned_pic'),
                     t('reports.star.target_date'),
                     t('reports.star.completed_date'),
                     t('reports.star.fix_evidence'),
                     t('common.remark'),
                     t('common.status'),
                  ],
                  rows: singleLabData.rtps.items.map((r) => [
                     r.ref_and_source,
                     r.issue,
                     r.corrective_action,
                     r.assigned_pic,
                     r.target_date ? formatDateFullMonth(r.target_date) : '-',
                     r.completed_date ? formatDateFullMonth(r.completed_date) : '-',
                     formatEvidenceForExport(r.fix_evidence, t),
                     r.remark || '-',
                     formatStatusTitleCase(r.status, t, '-'),
                  ]),
               },
               {
                  name: t('star.stages.stage_4_name'),
                  headers: [t('reports.star.field'), t('reports.star.value')],
                  rows: [
                     [t('common.laboratory'), singleLabData.lab_profile.lab_name],
                     [t('common.faculty'), singleLabData.lab_profile.faculty_name],
                     [t('common.department'), singleLabData.lab_profile.department_name],
                     [t('common.location'), singleLabData.lab_profile.location],
                     [t('reports.common.audit_cycle_year'), singleLabData.lab_profile.cycle_year],
                     [t('reports.star.current_status'), starStatusLabel(t, singleLabData.lab_profile.current_status_badge)],
                     [t('star.common.decision'), starDecisionLabel(t, singleLabData.committee_decision.decision, singleLabData.committee_decision.decision_label) || '-'],
                     [t('star.common.proposed_star_rating'), singleLabData.committee_decision.proposed_star_rating ? `${singleLabData.committee_decision.proposed_star_rating} ★` : '-'],
                     [t('star.common.final_awarded_rating'), singleLabData.committee_decision.final_awarded_rating ? `${singleLabData.committee_decision.final_awarded_rating} ★` : '-'],
                     [t('star.common.valid_from'), singleLabData.committee_decision.valid_from ? formatDateFullMonth(singleLabData.committee_decision.valid_from) : '-'],
                     [t('common.valid_until'), singleLabData.committee_decision.valid_until ? formatDateFullMonth(singleLabData.committee_decision.valid_until) : '-'],
                     [t('star.common.meeting_date'), singleLabData.committee_decision.meeting_date ? formatDateFullMonth(singleLabData.committee_decision.meeting_date) : '-'],
                     [t('star.common.meeting_minutes_notes'), parseEvidenceFiles(singleLabData.committee_decision.meeting_minutes, t).length > 0 ? formatEvidenceForExport(singleLabData.committee_decision.meeting_minutes, t) : (singleLabData.committee_decision.meeting_minutes || '-')],
                     [t('star.common.recorded_by'), singleLabData.committee_decision.recorded_by_name || '-'],
                     [t('star.common.recorded_at'), singleLabData.committee_decision.recorded_at ? formatDateTime(singleLabData.committee_decision.recorded_at) : '-'],
                  ],
               },
            ];

            downloadXlsxWorkbook(
               sheets,
               buildStarReportExportFilename(
                  resolvedNames.cycleYear,
                  'xlsx',
                  singleLabData.lab_profile.lab_name
               )
            );
         } finally {
            setExportingSpreadsheet(false);
         }
      }
   };

   // =========================================================================
   // EXPORT TO PDF
   // =========================================================================
   const handleExportPdf = async () => {
      try {
         setExportingPdf(true);
         const doc = new jsPDF('landscape', 'mm', 'a4');
         const pageWidth = doc.internal.pageSize.getWidth();
         const pageHeight = doc.internal.pageSize.getHeight();
         const margin = 12;

         // Load Logo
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
            logoWidth = 48;
         }

         // Title
         doc.setDrawColor(210, 215, 225);
         doc.setLineWidth(0.4);
         doc.line(margin + logoWidth + 5, 11, margin + logoWidth + 5, 23);

         doc.setFontSize(15);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(
            data.view_mode === 'ALL_LABS' ? t('reports.star.star_monitoring_report') : t('reports.star.star_audit_report'),
            margin + logoWidth + 9,
            18.5
         );

         // Generated On
         doc.setFontSize(8.5);
         doc.setTextColor(113, 128, 150);
         doc.setFont('helvetica', 'normal');
         doc.text(t('reports.common.generated_on'), pageWidth - margin, 15, { align: 'right' });
         doc.setFontSize(9.5);
         doc.setTextColor(0, 51, 102);
         doc.setFont('helvetica', 'bold');
         doc.text(
            formatDateFullMonth(new Date()),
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
         const paramText = `${t('common.faculty')}: ${resolvedNames.faculty}   |   ${t('common.laboratory')}: ${resolvedNames.lab}   |   ${t('reports.common.audit_cycle_year')}: ${resolvedNames.cycleYear}`;
         doc.text(paramText, margin + 4, 33.5);

         await new Promise((resolve) => setTimeout(resolve, 100));

         // Capture Infographics Section
         if (chartsContainerRef.current) {
            try {
               const canvas = await safeCaptureHtml2Canvas(chartsContainerRef.current, {
                  onclone: (clonedDoc: Document, clonedElement: HTMLElement) => {
                     // 1. Convert Status Badge to high-DPI canvas to guarantee vertically centered text and row alignment
                     const statusBadge = clonedElement.querySelector<HTMLElement>('[data-star-pdf-status-badge]');

                     if (statusBadge) {
                        const text = statusBadge.textContent?.trim() || '';
                        const bg = statusBadge.getAttribute('data-bg') || '#e0f2fe';
                        const border = statusBadge.getAttribute('data-border') || '#bae6fd';
                        const color = statusBadge.getAttribute('data-color') || '#003366';

                        const cvs = clonedDoc.createElement('canvas');
                        const dpr = 2;
                        const ctx = cvs.getContext('2d');
                        if (ctx) {
                           const font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
                           ctx.font = font;
                           const textMetrics = ctx.measureText(text);
                           const textWidth = Math.ceil(textMetrics.width);
                           const badgeW = Math.max(textWidth + 22, 60);
                           const badgeH = 22;

                           cvs.width = badgeW * dpr;
                           cvs.height = badgeH * dpr;
                           cvs.style.width = `${badgeW}px`;
                           cvs.style.height = `${badgeH}px`;
                           cvs.style.display = 'inline-block';
                           cvs.style.verticalAlign = 'middle';

                           ctx.scale(dpr, dpr);

                           // Draw capsule shape
                           const r = badgeH / 2;
                           ctx.beginPath();
                           if (typeof (ctx as any).roundRect === 'function') {
                              (ctx as any).roundRect(0.5, 0.5, badgeW - 1, badgeH - 1, r);
                           } else {
                              ctx.arc(r + 0.5, r + 0.5, r - 0.5, Math.PI / 2, (3 * Math.PI) / 2);
                              ctx.arc(badgeW - r - 0.5, r + 0.5, r - 0.5, (3 * Math.PI) / 2, Math.PI / 2);
                              ctx.closePath();
                           }
                           ctx.fillStyle = bg;
                           ctx.fill();
                           ctx.strokeStyle = border;
                           ctx.lineWidth = 1;
                           ctx.stroke();

                           // Text strictly centered vertically and horizontally
                           ctx.font = font;
                           ctx.fillStyle = color;
                           ctx.textAlign = 'center';
                           ctx.textBaseline = 'middle';
                           ctx.fillText(text, badgeW / 2, badgeH / 2);

                           statusBadge.innerHTML = '';
                           statusBadge.appendChild(cvs);
                           statusBadge.style.border = 'none';
                           statusBadge.style.background = 'transparent';
                           statusBadge.style.padding = '0';
                           statusBadge.style.margin = '0';
                           statusBadge.style.lineHeight = '0';
                           statusBadge.style.display = 'inline-block';
                           statusBadge.style.verticalAlign = 'middle';
                           statusBadge.style.boxShadow = 'none';
                        }

                        const parentTd = statusBadge.closest('td');
                        if (parentTd) {
                           parentTd.style.setProperty('vertical-align', 'middle', 'important');
                           parentTd.style.setProperty('padding-top', '0', 'important');
                           parentTd.style.setProperty('padding-bottom', '0', 'important');
                        }
                        const nameTd = parentTd?.previousElementSibling as HTMLElement | null;
                        if (nameTd) {
                           nameTd.style.setProperty('vertical-align', 'middle', 'important');
                        }
                     }

                     // 2. Convert Info Icon + Disclaimer text into a unified high-DPI canvas to guarantee exact row alignment
                     clonedElement.querySelectorAll<HTMLElement>('[data-star-pdf-info]').forEach((infoEl) => {
                        const cvs = clonedDoc.createElement('canvas');
                        const dpr = 2;
                        const ctx = cvs.getContext('2d');
                        if (ctx) {
                           const infoText = t('reports.star.activate_all_filters_note');
                           const font = 'normal 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
                           ctx.font = font;
                           const textMetrics = ctx.measureText(infoText);
                           const textW = Math.ceil(textMetrics.width);
                           const iconW = 12;
                           const gap = 5;
                           const totalW = iconW + gap + textW + 4;
                           const totalH = 16;

                           cvs.width = totalW * dpr;
                           cvs.height = totalH * dpr;
                           cvs.style.width = `${totalW}px`;
                           cvs.style.height = `${totalH}px`;
                           cvs.style.display = 'block';

                           ctx.scale(dpr, dpr);
                           const midY = totalH / 2;
                           const color = '#718096'; // slate-500 / text-secondary

                           // Draw Info icon circle
                           const cx = 5.5;
                           const cy = midY;
                           const r = 4.75;
                           ctx.strokeStyle = color;
                           ctx.lineWidth = 1.1;
                           ctx.beginPath();
                           ctx.arc(cx, cy, r, 0, Math.PI * 2);
                           ctx.stroke();

                           // 'i' dot
                           ctx.fillStyle = color;
                           ctx.beginPath();
                           ctx.arc(cx, cy - 2.1, 0.75, 0, Math.PI * 2);
                           ctx.fill();

                           // 'i' stem
                           ctx.beginPath();
                           ctx.lineWidth = 1.1;
                           ctx.moveTo(cx, cy - 0.6);
                           ctx.lineTo(cx, cy + 2.4);
                           ctx.stroke();

                           // Text aligned on the identical vertical midpoint
                           ctx.font = font;
                           ctx.fillStyle = color;
                           ctx.textAlign = 'left';
                           ctx.textBaseline = 'middle';
                           ctx.fillText(infoText, iconW + gap, midY);

                           infoEl.innerHTML = '';
                           infoEl.appendChild(cvs);
                           infoEl.style.border = 'none';
                           infoEl.style.padding = '0';
                           infoEl.style.margin = '0';
                           infoEl.style.background = 'transparent';
                           infoEl.style.display = 'block';
                        }
                     });
                  },
               });

               const imgData = canvas.toDataURL('image/png');
               const availableWidth = pageWidth - margin * 2;
               const availableHeight = pageHeight - 40 - margin;
               const imgWidth = availableWidth;
               const imgHeight = (canvas.height * imgWidth) / canvas.width;
               const finalHeight = Math.min(imgHeight, availableHeight);
               const finalWidth = (canvas.width * finalHeight) / canvas.height;
               const offsetX = margin + (availableWidth - finalWidth) / 2;

               doc.addImage(imgData, 'PNG', offsetX, 39, finalWidth, finalHeight);
            } catch (chartErr) {
               console.error('Failed to capture charts with html2canvas:', chartErr);
            }
         }

         // ===================================================================
         // ALL LABS: Records Table on Page 2+
         // ===================================================================
         if (data.view_mode === 'ALL_LABS' && allLabsData && allLabsData.records.length > 0) {
            doc.addPage('a4', 'landscape');

            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(0, 51, 102);
            doc.text(t('reports.star.laboratory_star_records'), margin, 16);

            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(113, 128, 150);
            doc.text(t('reports.common.records_matching_filter', { count: allLabsData.records.length }), margin, 21);

            const tableHeaders = [
               t('common.laboratory'),
               t('common.faculty'),
               t('reports.star.cycle_year'),
               t('reports.star.current_stage_status'),
               t('reports.star.proposed_rating'),
               t('star.common.final_awarded_rating'),
               t('reports.star.award_date'),
               t('common.valid_until'),
            ];

            const tableData = allLabsData.records.map((r) => [
               r.lab_name,
               r.faculty_name,
               String(r.cycle_year),
               starStatusLabel(t, r.current_stage_status),
               r.proposed_rating && r.proposed_rating !== '-' && r.proposed_rating !== '—' && !isNaN(Number(r.proposed_rating))
                  ? Number(r.proposed_rating).toFixed(2)
                  : '—',
               r.final_awarded_rating && r.final_awarded_rating !== '-' && r.final_awarded_rating !== '—' && !isNaN(Number(r.final_awarded_rating))
                  ? Number(r.final_awarded_rating).toFixed(2)
                  : '—',
               r.award_date ? formatDateFullMonth(r.award_date) : '—',
               r.valid_until ? formatDateFullMonth(r.valid_until) : '—',
            ]);

            autoTable(doc, {
               head: [tableHeaders],
               body: tableData,
               startY: 25,
               theme: 'grid',
               tableWidth: 273,
               margin: { top: 25, right: margin, bottom: 15, left: margin },
               styles: {
                  fontSize: 7,
                  textColor: [30, 41, 59],
                  cellPadding: 2,
                  lineWidth: 0.1,
                  lineColor: [226, 232, 240],
                  valign: 'middle',
               },
               headStyles: {
                  fillColor: [0, 51, 102],
                  textColor: 255,
                  fontSize: 7,
                  fontStyle: 'bold',
                  lineWidth: 0.1,
                  lineColor: [255, 255, 255],
               },
               alternateRowStyles: {
                  fillColor: [248, 250, 252],
               },
               columnStyles: {
                  0: { cellWidth: 50, fontStyle: 'bold' },
                  1: { cellWidth: 45 },
                  2: { cellWidth: 20, halign: 'center' },
                  3: { cellWidth: 42 },
                  4: { cellWidth: 26, halign: 'center' },
                  5: { cellWidth: 26, halign: 'center' },
                  6: { cellWidth: 32 },
                  7: { cellWidth: 32 },
               },
               didParseCell: (hookData) => {
                  if (hookData.section === 'body' && (hookData.column.index === 4 || hookData.column.index === 5)) {
                     const val = hookData.cell.raw;
                     if (val && val !== '-' && val !== '—' && !isNaN(Number(val))) {
                        hookData.cell.styles.fontStyle = 'bold';
                     } else {
                        hookData.cell.styles.fontStyle = 'normal';
                     }
                  }
               },
               didDrawCell: (hookData) => {
                  if (hookData.section === 'body' && (hookData.column.index === 4 || hookData.column.index === 5)) {
                     const val = hookData.cell.raw;
                     if (val && val !== '-' && val !== '—' && !isNaN(Number(val))) {
                        const textW = doc.getTextWidth(String(val));
                        const starX = hookData.cell.x + (hookData.cell.width + textW) / 2 + 1.8;
                        const starY = hookData.cell.y + hookData.cell.height / 2;
                        drawPdfStar(doc, starX, starY, 1.2, [217, 119, 6]);
                     }
                  }
               },
            });
         }

         // ===================================================================
         // SINGLE LAB: Audit Tables on Page 2+
         // ===================================================================
         if (data.view_mode === 'SINGLE_LAB' && singleLabData) {
            // Page 2: Safety Compliance
            if (singleLabData.safety_compliance.is_reached) {
               doc.addPage('a4', 'landscape');
               doc.setFontSize(13);
               doc.setFont('helvetica', 'bold');
               doc.setTextColor(0, 51, 102);
               doc.text(t('star.stages.stage_1_name'), margin, 16);

               doc.setFontSize(8.5);
               doc.setFont('helvetica', 'normal');
               doc.setTextColor(113, 128, 150);
               doc.text(
                  singleLabData.safety_compliance.submitted_at
                     ? t('common.submitted_on', { date: formatDateTime(singleLabData.safety_compliance.submitted_at) })
                     : t('reports.star.mandatory_safety_items'),
                  margin,
                  21
               );

               const scHeaders = [
                  t('star.table.no'),
                  t('reports.star.safety_compliance_item_req'),
                  t('star.table.evaluation'),
                  t('star.common.evidence'),
                  t('common.remark'),
               ];
               const scRows = singleLabData.safety_compliance.items.map((it) => {
                  const files = parseEvidenceFiles(it.evidence_url, t);
                  const evidenceCell: any = files.length > 0
                     ? {
                        content: files.map((f, i) => f.original_name || t('reports.star.evidence_n', { n: i + 1 })).join('\n'),
                        files: files.map((f) => ({ ...f, fullUrl: resolveAssetUrl(f.file_url) })),
                        link: resolveAssetUrl(files[0].file_url),
                        styles: { textColor: [5, 99, 193] as [number, number, number], fontStyle: 'bold' },
                     }
                     : '—';
                  return [
                     String(it.no),
                     scItemText(it, i18n.language),
                     it.evaluation,
                     evidenceCell,
                     it.remark || '—',
                  ];
               });

               autoTable(doc, {
                  head: [scHeaders],
                  body: scRows,
                  startY: 25,
                  theme: 'grid',
                  tableWidth: 273,
                  margin: { top: 25, right: margin, bottom: 15, left: margin },
                  styles: {
                     fontSize: 7,
                     textColor: [30, 41, 59],
                     cellPadding: 2,
                     lineWidth: 0.1,
                     lineColor: [226, 232, 240],
                     valign: 'middle',
                  },
                  headStyles: {
                     fillColor: [0, 51, 102],
                     textColor: 255,
                     fontSize: 7,
                     fontStyle: 'bold',
                     lineWidth: 0.1,
                     lineColor: [255, 255, 255],
                  },
                  alternateRowStyles: {
                     fillColor: [248, 250, 252],
                  },
                  columnStyles: {
                     0: { cellWidth: 12, halign: 'center' },
                     1: { cellWidth: 125 },
                     2: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
                     3: { cellWidth: 54 },
                     4: { cellWidth: 54 },
                  },
                  didDrawCell: (hookData) => {
                     if (hookData.section === 'body') {
                        const raw = hookData.cell.raw as any;
                        if (raw && typeof raw === 'object' && Array.isArray(raw.files) && raw.files.length > 0) {
                           const totalFiles = raw.files.length;
                           const lineH = hookData.cell.height / totalFiles;
                           raw.files.forEach((f: any, idx: number) => {
                              if (f.fullUrl) {
                                 doc.link(hookData.cell.x, hookData.cell.y + (idx * lineH), hookData.cell.width, lineH, { url: f.fullUrl });
                              }
                           });
                        } else if (raw && typeof raw === 'object' && raw.link) {
                           doc.link(hookData.cell.x, hookData.cell.y, hookData.cell.width, hookData.cell.height, { url: raw.link });
                        }
                     }
                  },
               });
            }

            // Page 3+: Checklist Audit Responses (158 items)
            if (singleLabData.checklist_audit.is_reached) {
               doc.addPage('a4', 'landscape');
               doc.setFontSize(13);
               doc.setFont('helvetica', 'bold');
               doc.setTextColor(0, 51, 102);
               doc.text(t('reports.star.checklist_audit_responses'), margin, 16);

               const clSub1 = singleLabData.checklist_audit.self_audit_submitted_at
                  ? t('reports.star.self_audit_submitted_on', { date: formatDateTime(singleLabData.checklist_audit.self_audit_submitted_at) })
                  : t('reports.star.self_audit_in_progress');
               const clSub2 = singleLabData.checklist_audit.verification_submitted_at
                  ? `${t('reports.star.audit_verification_submitted_on', { date: formatDateTime(singleLabData.checklist_audit.verification_submitted_at) })}${singleLabData.checklist_audit.auditor_name ? ` ${t('reports.star.assigned_auditor_prefix', { name: `${singleLabData.checklist_audit.auditor_name}${singleLabData.checklist_audit.auditor_email ? ` (${singleLabData.checklist_audit.auditor_email})` : ''}` })}` : ''}`
                  : '';

               doc.setFontSize(8);
               doc.setFont('helvetica', 'normal');
               doc.setTextColor(113, 128, 150);
               if (clSub2) {
                  doc.text(clSub1, margin, 20);
                  doc.text(clSub2, margin, 24);
               } else {
                  doc.text(clSub1, margin, 21);
               }

               const clHeaderRow1: any[] = [
                  { content: t('star.common.element'), rowSpan: 2, styles: { valign: 'middle' } },
                  { content: t('reports.star.item_no'), rowSpan: 2, styles: { valign: 'middle', halign: 'center' } },
                  { content: t('star.table.sub_element'), rowSpan: 2, styles: { valign: 'middle' } },
                  { content: t('reports.star.checklist_item_requirement'), rowSpan: 2, styles: { valign: 'middle' } },
                  { content: t('star.common.lab_self_audit'), colSpan: 3, styles: { halign: 'center' } },
                  { content: t('star.common.auditor_assessment'), colSpan: 3, styles: { halign: 'center' } },
               ];
               const clHeaderRow2 = [
                  t('star.table.response'),
                  t('common.remark'),
                  t('star.common.evidence'),
                  t('star.table.response'),
                  t('common.remark'),
                  t('star.common.evidence'),
               ];

               const clRows = singleLabData.checklist_audit.items.map((it, idx, arr) => {
                  const isElemStart = idx === 0 || arr[idx - 1].element_code !== it.element_code;
                  const isElemEnd = idx === arr.length - 1 || arr[idx + 1].element_code !== it.element_code;

                  const isSubStart =
                     idx === 0 ||
                     arr[idx - 1].element_code !== it.element_code ||
                     arr[idx - 1].sub_element_title !== it.sub_element_title;
                  const isSubEnd =
                     idx === arr.length - 1 ||
                     arr[idx + 1].element_code !== it.element_code ||
                     arr[idx + 1].sub_element_title !== it.sub_element_title;

                  const sFiles = parseEvidenceFiles(it.self_audit_evidence, t);
                  const sEvidenceCell: any = sFiles.length > 0
                     ? {
                        content: sFiles.map((f, i) => f.original_name || t('reports.star.evidence_n', { n: i + 1 })).join('\n'),
                        files: sFiles.map((f) => ({ ...f, fullUrl: resolveAssetUrl(f.file_url) })),
                        link: resolveAssetUrl(sFiles[0].file_url),
                        styles: { textColor: [5, 99, 193] as [number, number, number], fontStyle: 'bold' },
                     }
                     : '—';

                  const aFiles = parseEvidenceFiles(it.auditor_evidence, t);
                  const aEvidenceCell: any = aFiles.length > 0
                     ? {
                        content: aFiles.map((f, i) => f.original_name || t('reports.star.evidence_n', { n: i + 1 })).join('\n'),
                        files: aFiles.map((f) => ({ ...f, fullUrl: resolveAssetUrl(f.file_url) })),
                        link: resolveAssetUrl(aFiles[0].file_url),
                        styles: { textColor: [5, 99, 193] as [number, number, number], fontStyle: 'bold' },
                     }
                     : '—';

                  const elemCell = {
                     content: isElemStart ? `${it.element_code} - ${starElementName(t, it.element_code, it.element_name)}` : '',
                     styles: {
                        fillColor: [255, 255, 255],
                        lineWidth: {
                           top: isElemStart ? 0.1 : 0,
                           bottom: isElemEnd ? 0.1 : 0,
                           left: 0.1,
                           right: 0.1,
                        },
                        fontStyle: 'bold',
                        valign: 'top',
                     },
                  };

                  const subCell = {
                     content: isSubStart ? it.sub_element_title : '',
                     styles: {
                        fillColor: [255, 255, 255],
                        lineWidth: {
                           top: isSubStart ? 0.1 : 0,
                           bottom: isSubEnd ? 0.1 : 0,
                           left: 0.1,
                           right: 0.1,
                        },
                        fontStyle: 'bold',
                        valign: 'top',
                     },
                  };

                  return [
                     elemCell,
                     it.item_no,
                     subCell,
                     it.checklist_item,
                     formatResponseTitleCase(it.lab_self_audit, t, '—'),
                     it.self_audit_remark || '—',
                     sEvidenceCell,
                     formatResponseTitleCase(it.auditor_assessment, t, '—'),
                     it.auditor_remark || '—',
                     aEvidenceCell,
                  ];
               });

               autoTable(doc, {
                  head: [clHeaderRow1, clHeaderRow2],
                  body: clRows,
                  startY: clSub2 ? 27 : 25,
                  theme: 'grid',
                  tableWidth: 273,
                  margin: { top: clSub2 ? 27 : 25, right: margin, bottom: 15, left: margin },
                  styles: {
                     fontSize: 6,
                     textColor: [30, 41, 59],
                     cellPadding: 1.5,
                     lineWidth: 0.1,
                     lineColor: [226, 232, 240],
                     valign: 'middle',
                  },
                  headStyles: {
                     fillColor: [0, 51, 102],
                     textColor: 255,
                     fontSize: 6,
                     fontStyle: 'bold',
                     lineWidth: 0.1,
                     lineColor: [255, 255, 255],
                  },
                  alternateRowStyles: {
                     fillColor: [248, 250, 252],
                  },
                  columnStyles: {
                     0: { cellWidth: 24, fontStyle: 'bold' },
                     1: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
                     2: { cellWidth: 28, fontStyle: 'bold' },
                     3: { cellWidth: 57 },
                     4: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
                     5: { cellWidth: 35 },
                     6: { cellWidth: 35 },
                     7: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
                     8: { cellWidth: 27 },
                     9: { cellWidth: 27 },
                  },
                  didDrawCell: (hookData) => {
                     if (hookData.section === 'body') {
                        const raw = hookData.cell.raw as any;
                        if (raw && typeof raw === 'object' && Array.isArray(raw.files) && raw.files.length > 0) {
                           const totalFiles = raw.files.length;
                           const lineH = hookData.cell.height / totalFiles;
                           raw.files.forEach((f: any, idx: number) => {
                              if (f.fullUrl) {
                                 doc.link(hookData.cell.x, hookData.cell.y + (idx * lineH), hookData.cell.width, lineH, { url: f.fullUrl });
                              }
                           });
                        } else if (raw && typeof raw === 'object' && raw.link) {
                           doc.link(hookData.cell.x, hookData.cell.y, hookData.cell.width, hookData.cell.height, { url: raw.link });
                        }
                     }
                  },
               });
            }

            // Page: Corrective Action Plans (RTP)
            if (singleLabData.rtps.is_reached && singleLabData.rtps.items.length > 0) {
               doc.addPage('a4', 'landscape');
               doc.setFontSize(13);
               doc.setFont('helvetica', 'bold');
               doc.setTextColor(0, 51, 102);
               doc.text(t('star.rtp.banner_title'), margin, 16);

               doc.setFontSize(8.5);
               doc.setFont('helvetica', 'normal');
               doc.setTextColor(113, 128, 150);
               doc.text(t('reports.star.corrective_action_plans_subtitle'), margin, 21);

               const rtpHeaders = [
                  t('star.table.code_source'),
                  t('common.issue_description'),
                  t('star.rtp.corrective_action'),
                  t('common.assigned_pic'),
                  t('reports.star.target_date'),
                  t('reports.star.completed_date'),
                  t('reports.star.fix_evidence'),
                  t('common.remark'),
                  t('common.status'),
               ];
               const rtpRows = singleLabData.rtps.items.map((r) => {
                  const files = parseEvidenceFiles(r.fix_evidence, t);
                  const evidenceCell: any = files.length > 0
                     ? {
                        content: files.map((f, i) => f.original_name || t('reports.star.evidence_n', { n: i + 1 })).join('\n'),
                        files: files.map((f) => ({ ...f, fullUrl: resolveAssetUrl(f.file_url) })),
                        link: resolveAssetUrl(files[0].file_url),
                        styles: { textColor: [5, 99, 193] as [number, number, number], fontStyle: 'bold' },
                     }
                     : '—';
                  return [
                     r.ref_and_source,
                     r.issue,
                     r.corrective_action,
                     r.assigned_pic,
                     r.target_date ? formatDateFullMonth(r.target_date) : '—',
                     r.completed_date ? formatDateFullMonth(r.completed_date) : '—',
                     evidenceCell,
                     r.remark || '—',
                     formatStatusTitleCase(r.status, t, '—'),
                  ];
               });

               autoTable(doc, {
                  head: [rtpHeaders],
                  body: rtpRows,
                  startY: 25,
                  theme: 'grid',
                  tableWidth: 273,
                  margin: { top: 25, right: margin, bottom: 15, left: margin },
                  styles: {
                     fontSize: 6.5,
                     textColor: [30, 41, 59],
                     cellPadding: 2,
                     lineWidth: 0.1,
                     lineColor: [226, 232, 240],
                     valign: 'middle',
                  },
                  headStyles: {
                     fillColor: [0, 51, 102],
                     textColor: 255,
                     fontSize: 6.5,
                     fontStyle: 'bold',
                     lineWidth: 0.1,
                     lineColor: [255, 255, 255],
                  },
                  alternateRowStyles: {
                     fillColor: [248, 250, 252],
                  },
                  columnStyles: {
                     0: { cellWidth: 20, fontStyle: 'bold' },
                     1: { cellWidth: 45 },
                     2: { cellWidth: 45 },
                     3: { cellWidth: 30 },
                     4: { cellWidth: 25, halign: 'center' },
                     5: { cellWidth: 25, halign: 'center' },
                     6: { cellWidth: 35 },
                     7: { cellWidth: 30 },
                     8: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
                  },
                  didDrawCell: (hookData) => {
                     if (hookData.section === 'body') {
                        const raw = hookData.cell.raw as any;
                        if (raw && typeof raw === 'object' && Array.isArray(raw.files) && raw.files.length > 0) {
                           const totalFiles = raw.files.length;
                           const lineH = hookData.cell.height / totalFiles;
                           raw.files.forEach((f: any, idx: number) => {
                              if (f.fullUrl) {
                                 doc.link(hookData.cell.x, hookData.cell.y + (idx * lineH), hookData.cell.width, lineH, { url: f.fullUrl });
                              }
                           });
                        } else if (raw && typeof raw === 'object' && raw.link) {
                           doc.link(hookData.cell.x, hookData.cell.y, hookData.cell.width, hookData.cell.height, { url: raw.link });
                        }
                     }
                  },
               });
            }

            // Next Page: Audit Summary
            if (singleLabData.audit_summary.is_reached) {
               doc.addPage('a4', 'landscape');
               doc.setFontSize(13);
               doc.setFont('helvetica', 'bold');
               doc.setTextColor(0, 51, 102);
               doc.text(t('reports.star.audit_summary_sheet'), margin, 16);

               doc.setFontSize(8.5);
               doc.setFont('helvetica', 'normal');
               doc.setTextColor(113, 128, 150);
               doc.text(t('reports.star.audit_summary_subtitle'), margin, 21);

               const summaryRow1: any[] = [
                  { content: t('star.common.element'), rowSpan: 2, styles: { valign: 'middle', fontStyle: 'bold' } },
                  { content: t('star.common.weightage'), rowSpan: 2, styles: { valign: 'middle', halign: 'center', fontStyle: 'bold' } },
                  { content: t('star.stages.stage_2_name'), colSpan: 7, styles: { halign: 'center', fontStyle: 'bold' } },
                  { content: t('reports.star.audit_verification'), colSpan: 7, styles: { halign: 'center', fontStyle: 'bold' } },
               ];
               const summaryRow2 = [
                  t('star.common.total_original_list'), t('common.not_applicable'), t('star.common.total_after_na'), t('star.common.yes'), t('star.common.pct_yes'), t('star.common.rating'), t('star.common.contribution_rating'),
                  t('star.common.total_original_list'), t('common.not_applicable'), t('star.common.total_after_na'), t('star.common.yes'), t('star.common.pct_yes'), t('star.common.rating'), t('star.common.contribution_rating'),
               ];

               const summaryData: any[][] = singleLabData.audit_summary.elements.map((el) => [
                  `${el.element_code} - ${starElementName(t, el.element_code, el.element_name)}`,
                  el.weightage_display,
                  String(el.self_audit.total_original_list ?? '-'),
                  String(el.self_audit.num_of_na ?? '-'),
                  String(el.self_audit.total_after_na ?? '-'),
                  String(el.self_audit.num_yes ?? '-'),
                  el.self_audit.percentage_yes,
                  String(el.self_audit.rating),
                  el.self_audit.contribution_rating,
                  String(el.audit_verification.total_original_list ?? '-'),
                  String(el.audit_verification.num_of_na ?? '-'),
                  String(el.audit_verification.total_after_na ?? '-'),
                  String(el.audit_verification.num_yes ?? '-'),
                  el.audit_verification.percentage_yes,
                  String(el.audit_verification.rating),
                  el.audit_verification.contribution_rating,
               ]);

               summaryData.push([
                  t('star.common.total'),
                  '100%',
                  String(auditSummaryTotals.selfTotalOriginal),
                  String(auditSummaryTotals.selfNa),
                  String(auditSummaryTotals.selfAfterNa),
                  String(auditSummaryTotals.selfYes),
                  '—',
                  '—',
                  singleLabData.audit_summary.final_self_star_rating,
                  String(auditSummaryTotals.verTotalOriginal),
                  String(auditSummaryTotals.verNa),
                  String(auditSummaryTotals.verAfterNa),
                  String(auditSummaryTotals.verYes),
                  '—',
                  '—',
                  singleLabData.audit_summary.final_verified_star_rating,
               ]);

               summaryData.push([
                  {
                     content: t('star.common.final_star_rating'),
                     colSpan: 2,
                     styles: { fontStyle: 'bold', halign: 'left', fillColor: [241, 245, 249] },
                  },
                  {
                     content: singleLabData.audit_summary.final_self_star_rating !== '-' ? String(singleLabData.audit_summary.final_self_star_rating) : '—',
                     colSpan: 7,
                     styles: { fontStyle: 'bold', halign: 'center', textColor: [126, 34, 206], fillColor: [241, 245, 249] },
                  },
                  {
                     content: singleLabData.audit_summary.final_verified_star_rating !== '-' ? String(singleLabData.audit_summary.final_verified_star_rating) : '—',
                     colSpan: 7,
                     styles: { fontStyle: 'bold', halign: 'center', textColor: [15, 118, 110], fillColor: [241, 245, 249] },
                  },
               ]);

               const auditSummaryColStyles: Record<number, any> = {
                  0: { cellWidth: 43, halign: 'left' },
                  1: { cellWidth: 16, halign: 'center' },
               };
               for (let c = 2; c <= 15; c++) {
                  auditSummaryColStyles[c] = { halign: 'center' };
               }

               autoTable(doc, {
                  head: [summaryRow1, summaryRow2],
                  body: summaryData,
                  startY: 25,
                  theme: 'grid',
                  tableWidth: 273,
                  margin: { top: 25, right: margin, bottom: 15, left: margin },
                  styles: {
                     fontSize: 7,
                     textColor: [30, 41, 59],
                     cellPadding: 1.5,
                     lineWidth: 0.1,
                     lineColor: [226, 232, 240],
                     valign: 'middle',
                  },
                  headStyles: {
                     fillColor: [0, 51, 102],
                     textColor: 255,
                     fontSize: 5.8,
                     fontStyle: 'bold',
                     lineWidth: 0.1,
                     lineColor: [255, 255, 255],
                     halign: 'center',
                  },
                  columnStyles: auditSummaryColStyles,
                  alternateRowStyles: {
                     fillColor: [248, 250, 252],
                  },
                  didParseCell: (hookData) => {
                     if (hookData.section === 'body') {
                        if (hookData.row.index === summaryData.length - 2) {
                           hookData.cell.styles.fontStyle = 'bold';
                           if (hookData.column.index === 8) {
                              hookData.cell.styles.textColor = [126, 34, 206];
                           } else if (hookData.column.index === 15) {
                              hookData.cell.styles.textColor = [15, 118, 110];
                           }
                        }
                     }
                  },
                  didDrawCell: (hookData) => {
                     if (hookData.section === 'body' && hookData.row.index === summaryData.length - 1) {
                        if (hookData.column.index === 2 || hookData.column.index === 9) {
                           const raw = hookData.cell.raw;
                           const val = typeof raw === 'object' && raw ? (raw as any).content : raw;
                           if (val && val !== '—' && !isNaN(Number(val))) {
                              const textW = doc.getTextWidth(String(val));
                              const starX = hookData.cell.x + (hookData.cell.width + textW) / 2 + 1.8;
                              const starY = hookData.cell.y + hookData.cell.height / 2;
                              drawPdfStar(doc, starX, starY, 1.3, [217, 119, 6]);
                           }
                        }
                     }
                  },
               });
            }

            // Section 5: Committee Decision
            if (singleLabData.committee_decision.is_reached) {
               doc.addPage('a4', 'landscape');
               doc.setFontSize(13);
               doc.setFont('helvetica', 'bold');
               doc.setTextColor(0, 51, 102);
               doc.text(t('star.stages.stage_4_name'), margin, 16);

               doc.setFontSize(8.5);
               doc.setFont('helvetica', 'normal');
               doc.setTextColor(113, 128, 150);
               doc.text(t('reports.star.committee_decision_subtitle'), margin, 21);

               const minutesFiles = parseEvidenceFiles(singleLabData.committee_decision.meeting_minutes, t);
               const minutesCell: any = minutesFiles.length > 0
                  ? {
                     content: minutesFiles.map((f, i) => f.original_name || t('reports.star.evidence_n', { n: i + 1 })).join('\n'),
                     files: minutesFiles.map((f) => ({ ...f, fullUrl: resolveAssetUrl(f.file_url) })),
                     link: resolveAssetUrl(minutesFiles[0].file_url),
                     styles: { textColor: [5, 99, 193] as [number, number, number], fontStyle: 'bold' },
                  }
                  : (singleLabData.committee_decision.meeting_minutes || '—');

               const cdRows = [
                  [t('star.common.decision'), starDecisionLabel(t, singleLabData.committee_decision.decision, singleLabData.committee_decision.decision_label) || '—'],
                  [t('star.common.proposed_star_rating'), singleLabData.committee_decision.proposed_star_rating ? `${singleLabData.committee_decision.proposed_star_rating}   ` : '—'],
                  [t('star.common.final_awarded_rating'), singleLabData.committee_decision.final_awarded_rating ? `${singleLabData.committee_decision.final_awarded_rating}   ` : '—'],
                  [t('star.common.validity_period'), singleLabData.committee_decision.valid_from && singleLabData.committee_decision.valid_until ? `${formatDateFullMonth(singleLabData.committee_decision.valid_from)} — ${formatDateFullMonth(singleLabData.committee_decision.valid_until)}` : '—'],
                  [t('star.common.meeting_date'), singleLabData.committee_decision.meeting_date ? formatDateFullMonth(singleLabData.committee_decision.meeting_date) : '—'],
                  [t('star.common.meeting_minutes_notes'), minutesCell],
                  [t('star.common.recorded_by'), singleLabData.committee_decision.recorded_by_name || '—'],
                  [t('star.common.recorded_at'), singleLabData.committee_decision.recorded_at ? formatDateTime(singleLabData.committee_decision.recorded_at) : '—'],
               ];

               autoTable(doc, {
                  head: [[t('reports.star.item_parameter'), t('reports.star.details')]],
                  body: cdRows,
                  startY: 25,
                  theme: 'grid',
                  tableWidth: 273,
                  margin: { top: 25, right: margin, bottom: 15, left: margin },
                  styles: {
                     fontSize: 8,
                     textColor: [30, 41, 59],
                     cellPadding: 3,
                     lineWidth: 0.1,
                     lineColor: [226, 232, 240],
                     valign: 'middle',
                  },
                  headStyles: {
                     fillColor: [0, 51, 102],
                     textColor: 255,
                     fontSize: 8,
                     fontStyle: 'bold',
                  },
                  alternateRowStyles: {
                     fillColor: [248, 250, 252],
                  },
                  columnStyles: {
                     0: { cellWidth: 70, fontStyle: 'bold' },
                     1: { cellWidth: 203 },
                  },
                  didDrawCell: (hookData) => {
                     if (hookData.section === 'body') {
                        if ((hookData.row.index === 1 || hookData.row.index === 2) && hookData.column.index === 1) {
                           const rawVal = hookData.cell.raw;
                           const cleanStr = String(rawVal ?? '').trim();
                           if (cleanStr && cleanStr !== '—' && !isNaN(Number(cleanStr))) {
                              doc.setFont('helvetica', 'normal');
                              doc.setFontSize(8);
                              const paddingLeft = typeof hookData.cell.padding === 'function' ? hookData.cell.padding('left') : 3;
                              const textW = doc.getTextWidth(cleanStr);
                              const starX = hookData.cell.x + paddingLeft + textW + 3;
                              const starY = hookData.cell.y + hookData.cell.height / 2;
                              drawPdfStar(doc, starX, starY, 1.2, [217, 119, 6]);
                           }
                        }
                        if (hookData.row.index === 5 && hookData.column.index === 1) {
                           const raw = hookData.cell.raw as any;
                           if (raw && typeof raw === 'object' && Array.isArray(raw.files) && raw.files.length > 0) {
                              const totalFiles = raw.files.length;
                              const lineH = hookData.cell.height / totalFiles;
                              raw.files.forEach((f: any, idx: number) => {
                                 if (f.fullUrl) {
                                    doc.link(hookData.cell.x, hookData.cell.y + (idx * lineH), hookData.cell.width, lineH, { url: f.fullUrl });
                                 }
                              });
                           } else if (raw && typeof raw === 'object' && raw.link) {
                              doc.link(hookData.cell.x, hookData.cell.y, hookData.cell.width, hookData.cell.height, { url: raw.link });
                           }
                        }
                     }
                  },
               });
            }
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
            buildStarReportExportFilename(
               resolvedNames.cycleYear,
               'pdf',
               data.view_mode === 'SINGLE_LAB' ? singleLabData?.lab_profile.lab_name : undefined
            )
         );
      } catch (err) {
         console.error('Failed to generate STAR PDF report:', err);
      } finally {
         setExportingPdf(false);
      }
   };

   // Helper: Render response badge
   const renderResponseBadge = (val: string | null | undefined) => {
      if (!val || val === '-' || val === '—') return <span className="text-secondary font-medium">—</span>;
      const upper = val.toUpperCase();
      if (upper === 'YES') {
         return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-light-green text-green border border-green/20">
               {t('star.common.yes')}
            </span>
         );
      }
      if (upper === 'NO') {
         return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-light-red text-red border border-red/20">
               {t('star.common.no')}
            </span>
         );
      }
      if (upper === 'N/A' || upper === 'NA') {
         return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-secondary border border-slate-200">
               {t('common.not_applicable')}
            </span>
         );
      }
      return <span>{val}</span>;
   };

   // Helper: Render status badge
   const renderRtpBadge = (status: string | null | undefined) => {
      if (!status || status === '-' || status === '—') return <span className="text-secondary font-medium">—</span>;
      const upper = status.toUpperCase();
      if (upper === 'OPEN') {
         return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-light-orange text-orange border border-orange/20">
               {t('star.rtp.status_open')}
            </span>
         );
      }
      if (upper === 'COMPLETED') {
         return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-light-teal text-teal border border-teal/20">
               {t('common.status_completed')}
            </span>
         );
      }
      if (upper === 'VERIFIED') {
         return (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-light-green text-green border border-green/20">
               {t('star.common.status_verified')}
            </span>
         );
      }
      return (
         <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-secondary border border-slate-200">
            {status}
         </span>
      );
   };

   // Helper: Render empty state inside section/table card
   const renderEmptyState = () => (
      <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
         <Inbox size={32} className="opacity-40 text-primary mb-1" />
         <p className="text-xs text-secondary">{t('reports.star.no_audit_data')}</p>
      </div>
   );

   return (
      <div className="space-y-6">
         {/* Report Banner & Export Controls */}
         <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-light-gray shadow-xs">
            <div>
               <h2 className="text-base font-extrabold text-primary">
                  {data.view_mode === 'ALL_LABS' ? t('reports.star.star_monitoring_report') : t('reports.star.star_audit_report')}
               </h2>
               <p className="text-xs text-secondary mt-0.5">
                  <span>{resolvedNames.faculty}</span>
                  {' • '}
                  <span>{resolvedNames.lab}</span>
                  {' • '}
                  <span>{resolvedNames.cycleYear}</span>
               </p>
            </div>

            {/* Export Buttons (Hidden during print) */}
            <div className="flex items-center gap-2 print:hidden">
               <button
                  type="button"
                  onClick={handleExportSpreadsheet}
                  disabled={exportingSpreadsheet || !hasSpreadsheetData}
                  className="inline-flex items-center rounded-xl bg-teal hover:bg-green px-3.5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  title={t('reports.common.download_excel_tooltip')}
               >
                  <span>{t('reports.common.export_excel')}{exportingSpreadsheet && '...'}</span>
               </button>
               <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exportingPdf}
                  className="inline-flex items-center rounded-xl bg-red hover:bg-red-max px-3.5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                  title={t('reports.common.export_pdf')}
               >
                  <span>{t('reports.common.export_pdf')}{exportingPdf && '...'}</span>
               </button>
            </div>
         </div>

         {/* =================================================================== */}
         {/* VIEW MODE 1: ALL LABORATORIES */}
         {/* =================================================================== */}
         {data.view_mode === 'ALL_LABS' && allLabsData && (
            <div className="space-y-6">
               {/* Notice: No Cards in All Labs mode */}

               {/* Infographics Row 1 (Captured for PDF) */}
               <div ref={chartsContainerRef} className="space-y-6 bg-white p-2 sm:p-4 rounded-2xl">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                     {/* 1st row left: Laboratory Star Rating Distribution */}
                     <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                        <div>
                           <div className="flex items-center justify-between">
                              <h3 className="text-sm font-bold text-primary">{t('reports.star.laboratory_star_rating_dist')}</h3>
                           </div>
                        </div>
                        <div className="h-64 w-full mt-3">
                           <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                 data={allLabsData.charts.star_rating_distribution}
                                 margin={{ top: 22, right: 15, left: -15, bottom: 5 }}
                              >
                                 <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                                 <XAxis dataKey="star" tick={{ fontSize: 11, fill: '#003366', fontWeight: 600 }} />
                                 <YAxis
                                    allowDecimals={false}
                                    domain={[0, (dataMax: number) => Math.max(dataMax + 1, 1)]}
                                    tick={{ fontSize: 10, fill: '#718096' }}
                                 />
                                 <Tooltip
                                    cursor={{ fill: 'rgba(0, 51, 102, 0.04)' }}
                                    formatter={(value: any, _: any, props: any) => [
                                       Number(value) !== 1
                                          ? t('star.common.laboratories_count', { count: Number(value) })
                                          : t('star.common.laboratory_count', { count: Number(value) }),
                                       props.payload.label || t('reports.star.rating_range'),
                                    ]}
                                    contentStyle={{
                                       fontSize: '12px',
                                       borderRadius: '12px',
                                       borderColor: '#e0e0e0',
                                       boxShadow: 'none',
                                    }}
                                 />
                                 <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                                    <LabelList
                                       dataKey="count"
                                       position="top"
                                       offset={8}
                                       fill="#003366"
                                       fontSize={11}
                                       fontWeight={600}
                                       style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                                       formatter={(v: any) => (v !== undefined && v !== null ? String(v) : '')}
                                    />
                                    {allLabsData.charts.star_rating_distribution.map((entry, index) => (
                                       <Cell
                                          key={`star-dist-cell-${index}`}
                                          fill={entry.color || STAR_RATING_COLORS[entry.star] || '#34d399'}
                                       />
                                    ))}
                                 </Bar>
                                 <Legend
                                    verticalAlign="bottom"
                                    align="center"
                                    content={() => (
                                       <div className="flex flex-wrap items-center justify-center gap-3 pt-2 text-[10px] font-medium text-primary">
                                          {allLabsData.charts.star_rating_distribution.map((item) => (
                                             <div key={item.star} className="inline-flex items-center gap-1.5 leading-none">
                                                <span
                                                   className="text-xs leading-none select-none"
                                                   style={{
                                                      color:
                                                         item.color || STAR_RATING_COLORS[item.star] || '#34d399',
                                                   }}
                                                >
                                                   ●
                                                </span>
                                                <span className="leading-none">{item.label}</span>
                                             </div>
                                          ))}
                                       </div>
                                    )}
                                 />
                              </BarChart>
                           </ResponsiveContainer>
                        </div>
                     </div>

                     {/* 1st row right: STAR Status Breakdown (Donut Chart matching Booking Status Breakdown) */}
                     <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs flex flex-col justify-between">
                        <div>
                           <div className="flex items-center justify-between">
                              <h3 className="text-sm font-bold text-primary">{t('reports.star.star_status_breakdown')}</h3>
                           </div>
                           <div className="mt-1">
                              <div
                                 data-star-pdf-info
                                 className="flex items-center gap-1.5 text-[10px] text-secondary mt-1"
                              >
                                 <Info size={11} className="shrink-0" />
                                 <span>{t('reports.star.activate_all_filters_note')}</span>
                              </div>
                           </div>
                        </div>

                        <div className="h-64 w-full mt-2">
                           {starStatusBreakdown.length === 0 ||
                           !starStatusBreakdown.some((s) => s.count > 0) ? (
                              <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                                 <Inbox size={32} className="opacity-40 text-primary mb-1" />
                                 <p className="text-xs text-secondary">{t('reports.star.no_star_status_data')}</p>
                              </div>
                           ) : (
                              <ResponsiveContainer width="100%" height="100%">
                                 <PieChart>
                                 <Pie
                                    data={starStatusBreakdown}
                                    dataKey="count"
                                    nameKey="label"
                                    cx="32%"
                                    cy="50%"
                                    innerRadius={45}
                                    outerRadius={75}
                                    paddingAngle={2}
                                    isAnimationActive={false}
                                 >
                                    {starStatusBreakdown.map((entry, index) => (
                                       <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                 </Pie>
                                 <Tooltip
                                    formatter={(val: any, _name: any, item: any) => {
                                       const total =
                                          starStatusBreakdown.reduce(
                                             (sum, s) => sum + s.count,
                                             0
                                          ) || 1;
                                       const pct = Math.round((Number(val) / total) * 100);
                                       return [`${val} (${pct}%)`, item?.payload?.label || item?.name];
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
                                       maxHeight: '230px',
                                       overflowY: 'visible',
                                       paddingLeft: '10px',
                                       lineHeight: '26px',
                                    }}
                                    formatter={(val, entry: any) => {
                                       const item =
                                          starStatusBreakdown.find(
                                             (s) => s.label === val || s.status === val
                                          ) || entry?.payload;
                                       const total =
                                          starStatusBreakdown.reduce(
                                             (sum, s) => sum + s.count,
                                             0
                                          ) || 1;
                                       const count = item?.count ?? 0;
                                       const pct = Math.round((count / total) * 100);
                                       return (
                                          <span className="inline-flex items-center text-xs ml-1.5 py-1 leading-relaxed">
                                             <span className="w-24 sm:w-28 font-medium text-primary pb-1 truncate" title={val}>
                                                {val}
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
                  </div>
               </div>

               {/* Table: Laboratory STAR Records */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
                  <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
                     <div>
                        <h3 className="text-base font-bold text-primary">{t('reports.star.laboratory_star_records')}</h3>
                     </div>

                     {/* Inline Table Search (Hidden during print) */}
                     <div className="relative min-w-[300px] print:hidden">
                        <input
                           type="text"
                           value={allLabsSearch}
                           onChange={(e) => {
                              setAllLabsSearch(e.target.value);
                              setAllLabsPage(1);
                           }}
                           placeholder={t('reports.star.search_star_placeholder')}
                           className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-light-gray bg-white placeholder:text-secondary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                        />
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                     </div>
                  </div>

                  {filteredAllLabsRecords.length === 0 ? (
                     <div className="p-8 text-center flex flex-col items-center justify-center text-secondary min-h-[160px]">
                        <Inbox size={32} className="opacity-40 text-primary mb-1" />
                        <p className="text-xs text-secondary">{t('reports.star.no_lab_star_records')}</p>
                     </div>
                  ) : (
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th className="px-4 py-4">{t('common.laboratory')}</th>
                                 <th className="px-4 py-4">{t('common.faculty')}</th>
                                 <th className="px-4 py-4 text-center">{t('reports.star.cycle_year')}</th>
                                 <th className="px-4 py-4 text-center">{t('reports.star.current_stage_status')}</th>
                                 <th className="px-4 py-4 text-center">{t('reports.star.proposed_rating')}</th>
                                 <th className="px-4 py-4 text-center">{t('star.common.final_awarded_rating')}</th>
                                 <th className="px-4 py-4">{t('reports.star.award_date')}</th>
                                 <th className="px-4 py-4">{t('common.valid_until')}</th>
                              </tr>
                           </thead>
                           {/* On screen view (paginated) */}
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary print:hidden">
                              {paginatedAllLabsRecords.map((r: StarAllLabsRecordItem) => (
                                 <tr key={r.lab_id} className="hover:bg-slate-50/50 transition">
                                    <td className="px-4 py-4 align-middle font-semibold text-primary">
                                       {r.lab_name}
                                    </td>
                                    <td className="px-4 py-4 align-middle font-semibold text-primary">
                                       {r.faculty_name}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                       {r.cycle_year}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {renderStarStatusPill(r.current_stage_status, starStatusLabel(t, r.current_stage_status))}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {renderStarRatingBadge(r.proposed_rating)}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {renderStarRatingBadge(r.final_awarded_rating)}
                                    </td>
                                    <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                       {r.award_date ? formatDateFullMonth(r.award_date) : <span className="text-secondary font-medium">—</span>}
                                    </td>
                                    <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                       {r.valid_until ? formatDateFullMonth(r.valid_until) : <span className="text-secondary font-medium">—</span>}
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                           {/* Full print view across pages */}
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary hidden print:table-row-group">
                              {filteredAllLabsRecords.map((r: StarAllLabsRecordItem) => (
                                 <tr key={'print-' + r.lab_id} className="hover:bg-slate-50/50 transition">
                                    <td className="px-4 py-4 align-middle font-semibold text-primary whitespace-nowrap">
                                       {r.lab_name}
                                    </td>
                                    <td className="px-4 py-4 align-middle font-semibold text-primary">
                                       {r.faculty_name}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center font-semibold text-primary whitespace-nowrap">
                                       {r.cycle_year}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {renderStarStatusPill(r.current_stage_status, starStatusLabel(t, r.current_stage_status))}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {renderStarRatingBadge(r.proposed_rating)}
                                    </td>
                                    <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                                       {renderStarRatingBadge(r.final_awarded_rating)}
                                    </td>
                                    <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                       {r.award_date ? formatDateFullMonth(r.award_date) : <span className="text-secondary font-medium">—</span>}
                                    </td>
                                    <td className="px-4 py-4 align-middle whitespace-nowrap font-semibold text-primary">
                                       {r.valid_until ? formatDateFullMonth(r.valid_until) : <span className="text-secondary font-medium">—</span>}
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                        </table>
                     </div>
                  )}

                  {/* Pagination Footer (Hidden during print) */}
                  {filteredAllLabsRecords.length > allLabsPageSize && (
                     <div className="px-6 py-3.5 border-t border-light-gray bg-field/30 print:hidden">
                        <TablePagination
                           page={allLabsPage}
                           pageSize={allLabsPageSize}
                           total={filteredAllLabsRecords.length}
                           onPageChange={setAllLabsPage}
                           className="w-full"
                        />
                     </div>
                  )}
               </div>
            </div>
         )}

         {/* =================================================================== */}
         {/* VIEW MODE 2: SPECIFIC LABORATORY */}
         {/* =================================================================== */}
         {data.view_mode === 'SINGLE_LAB' && singleLabData && (
            <div className="space-y-6">
               {/* Visual Container (Profile & History Chart) captured for PDF Cover */}
               <div ref={chartsContainerRef} className="space-y-6 bg-white p-2 sm:p-4 rounded-2xl">
                  {/* Top Card: Compact Summary Header for Selected Lab */}
                  <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                     <div className="border-b border-light-gray pb-4">
                        <table style={{ borderCollapse: 'collapse', margin: 0, padding: 0 }}>
                           <tbody>
                              <tr>
                                 <td style={{ verticalAlign: 'middle', padding: '0 12px 0 0' }}>
                                    <h2 className="text-xl font-black text-primary leading-tight m-0" style={{ margin: 0, lineHeight: 1.2 }}>
                                       {singleLabData.lab_profile.lab_name}
                                    </h2>
                                 </td>
                                 <td style={{ verticalAlign: 'middle', padding: 0 }}>
                                    {renderStarStatusBadge(
                                       singleLabData.lab_profile.current_status_badge,
                                       starStatusLabel(t, singleLabData.lab_profile.current_status_badge)
                                    )}
                                 </td>
                              </tr>
                           </tbody>
                        </table>
                        <p className="text-xs text-secondary mt-1">
                           {singleLabData.lab_profile.faculty_name}
                           {singleLabData.lab_profile.department_name && singleLabData.lab_profile.department_name !== '-'
                              ? ` • ${singleLabData.lab_profile.department_name}`
                              : ''}
                           {singleLabData.lab_profile.location && singleLabData.lab_profile.location !== '-'
                              ? ` • ${singleLabData.lab_profile.location}`
                              : ''}
                        </p>
                     </div>

                     {/* Key Metrics Row */}
                     <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
                        {!singleLabData.lab_profile.has_active_cycle && singleLabData.lab_profile.previous_accreditation ? (
                           <>
                              {/* Card 1: Audit Not Initiated */}
                              <div className="rounded-xl border border-light-gray bg-slate-50 p-3.5">
                                 <p className="text-xs font-semibold text-secondary">{t('reports.star.audit_not_initiated')}</p>
                                 <p className="text-xs font-bold text-primary mt-1.5 leading-snug">
                                    {t('reports.star.no_audit_started', { year: singleLabData.lab_profile.cycle_year })}
                                 </p>
                              </div>

                              {/* Card 2: Previous Awarded Rating */}
                              <div className="rounded-xl border border-light-gray bg-slate-50 p-3.5">
                                 <p className="text-xs font-semibold text-secondary">{t('reports.star.previous_awarded_rating')}</p>
                                 <div className="mt-1.5 flex items-center gap-1.5 leading-none">
                                    <span className="text-base font-bold text-primary leading-none">
                                       {Number(singleLabData.lab_profile.previous_accreditation.awarded_rating).toFixed(2)}
                                    </span>
                                    <span className="text-yellow text-sm font-bold select-none leading-none">★</span>
                                 </div>
                              </div>

                              {/* Card 3: Previous Validity Period */}
                              <div className="rounded-xl border border-light-gray bg-slate-50 p-3.5">
                                 <p className="text-xs font-semibold text-secondary">{t('reports.star.previous_validity_period')}</p>
                                 <p className="text-xs font-bold text-primary mt-1.5 leading-snug">
                                    {singleLabData.lab_profile.previous_accreditation.valid_from && singleLabData.lab_profile.previous_accreditation.valid_until
                                       ? `${formatDateFullMonth(singleLabData.lab_profile.previous_accreditation.valid_from)} ${t('star.common.to_connector')} ${formatDateFullMonth(singleLabData.lab_profile.previous_accreditation.valid_until)}`
                                       : <span className="text-secondary font-medium">—</span>}
                                 </p>
                              </div>
                           </>
                        ) : (
                           <>
                              {/* Card 1: Proposed Star Rating */}
                              <div className="rounded-xl border border-light-gray bg-slate-50 p-3.5">
                                 <p className="text-xs font-semibold text-secondary">{t('star.common.proposed_star_rating')}</p>
                                 <div className="mt-1.5">
                                    {singleLabData.lab_profile.proposed_star_rating && singleLabData.lab_profile.proposed_star_rating !== '-' ? (
                                       <div className="flex items-center gap-1.5 leading-none">
                                          <span className="text-base font-bold text-primary leading-none">
                                             {Number(singleLabData.lab_profile.proposed_star_rating).toFixed(2)}
                                          </span>
                                          <span className="text-yellow text-sm font-bold select-none leading-none">★</span>
                                       </div>
                                    ) : (
                                       <span className="text-secondary font-medium">—</span>
                                    )}
                                 </div>
                              </div>

                              {/* Card 2: Final Awarded Rating */}
                              <div className="rounded-xl border border-light-gray bg-slate-50 p-3.5">
                                 <p className="text-xs font-semibold text-secondary">{t('star.common.final_awarded_rating')}</p>
                                 <div className="mt-1.5">
                                    {singleLabData.lab_profile.final_awarded_rating && singleLabData.lab_profile.final_awarded_rating !== '-' ? (
                                       <div className="flex items-center gap-1.5 leading-none">
                                          <span className="text-base font-bold text-primary leading-none">
                                             {Number(singleLabData.lab_profile.final_awarded_rating).toFixed(2)}
                                          </span>
                                          <span className="text-yellow text-sm font-bold select-none leading-none">★</span>
                                       </div>
                                    ) : (
                                       <span className="text-secondary font-medium">—</span>
                                    )}
                                 </div>
                              </div>

                              {/* Card 3: Validity Period */}
                              <div className="rounded-xl border border-light-gray bg-slate-50 p-3.5">
                                 <p className="text-xs font-semibold text-secondary">{t('star.common.validity_period')}</p>
                                 <p className="text-xs font-bold text-primary mt-1.5 leading-snug">
                                    {singleLabData.lab_profile.valid_from && singleLabData.lab_profile.valid_until
                                       ? `${formatDateFullMonth(singleLabData.lab_profile.valid_from)} ${t('star.common.to_connector')} ${formatDateFullMonth(singleLabData.lab_profile.valid_until)}`
                                       : <span className="text-secondary font-medium">—</span>}
                                 </p>
                              </div>
                           </>
                        )}
                     </div>
                  </div>

                  {/* 1st row: STAR Rating History (Bar Chart) */}
                  <div className="rounded-2xl border border-light-gray bg-white p-5 shadow-xs">
                     <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                        <div>
                           <h3 className="text-sm font-bold text-primary">{t('reports.star.star_rating_history')}</h3>
                        </div>
                        <div
                           data-star-pdf-info
                           className="flex items-center gap-1.5 text-[10px] text-secondary self-start sm:self-center"
                        >
                           <Info size={11} className="shrink-0" />
                           <span>{t('reports.star.activate_all_filters_note')}</span>
                        </div>
                     </div>

                     <div className="h-56 w-full mt-2">
                        {singleLabRatingHistory.length === 0 ? (
                           <div className="h-full flex flex-col items-center justify-center text-secondary p-4">
                              <Inbox size={32} className="opacity-40 text-primary mb-1" />
                              <p className="text-xs text-secondary">{t('reports.star.no_historical_ratings')}</p>
                           </div>
                        ) : (
                           <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                 data={singleLabRatingHistory}
                                 margin={{ top: 22, right: 15, left: -15, bottom: 5 }}
                              >
                                 <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                                 <XAxis dataKey="cycle_year" tick={{ fontSize: 11, fill: '#003366', fontWeight: 600 }} />
                                 <YAxis domain={[0, 6]} ticks={[1, 2, 3, 4, 5, 6]} tick={{ fontSize: 10, fill: '#718096' }} />
                                 <Tooltip
                                    formatter={(value: any) => [`${Number(value).toFixed(2)} ★`, t('reports.star.awarded_rating')]}
                                    contentStyle={{
                                       fontSize: '12px',
                                       borderRadius: '12px',
                                       borderColor: '#e0e0e0',
                                       boxShadow: 'none',
                                    }}
                                 />
                                 <Bar dataKey="final_awarded_rating" fill="#d97706" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                                    <LabelList
                                       dataKey="final_awarded_rating"
                                       position="top"
                                       offset={8}
                                       fill="#003366"
                                       fontSize={11}
                                       fontWeight={600}
                                       style={{ fontSize: '11px', fontWeight: 600, fill: '#003366' }}
                                       formatter={(v: any) =>
                                          v !== undefined && v !== null && !isNaN(Number(v)) && Number(v) > 0
                                             ? `${Number(v).toFixed(2)} ★`
                                             : ''
                                       }
                                    />
                                 </Bar>
                              </BarChart>
                           </ResponsiveContainer>
                        )}
                     </div>
                  </div>
               </div>

               {/* Table 1: Safety Compliance */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
                  <div className="p-4 sm:p-5 border-b border-light-gray flex flex-wrap items-center justify-between gap-3">
                     <div>
                        <h3 className="text-base font-bold text-primary">{t('star.stages.stage_1_name')}</h3>
                        {singleLabData.safety_compliance.is_reached && singleLabData.safety_compliance.items.length > 0 && (
                           <p className="text-xs text-secondary mt-0.5">
                              {singleLabData.safety_compliance.submitted_at
                                 ? t('common.submitted_on', { date: formatDateTime(singleLabData.safety_compliance.submitted_at) })
                                 : t('reports.star.mandatory_safety_items')}
                           </p>
                        )}
                     </div>
                  </div>

                  {!singleLabData.safety_compliance.is_reached || singleLabData.safety_compliance.items.length === 0 ? (
                     renderEmptyState()
                  ) : (
                     <>
                        <div className="overflow-x-auto">
                           <table className="w-full text-left border-collapse">
                              <thead>
                                 <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                    <th className="px-4 py-4 text-center w-14 border-r border-light-gray">{t('star.table.no')}</th>
                                    <th className="px-4 py-4 border-r border-light-gray">{t('star.table.sc_item')}</th>
                                    <th className="px-4 py-4 text-center whitespace-nowrap border-r border-light-gray">{t('star.table.evaluation')}</th>
                                    <th className="px-4 py-4 whitespace-nowrap border-r border-light-gray">{t('star.common.evidence')}</th>
                                    <th className="px-4 py-4">{t('common.remark')}</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                                 {paginatedScItems.map((it) => (
                                    <tr key={it.sc_code} className="hover:bg-slate-50/50 transition">
                                       <td className="px-4 py-4 text-center font-bold text-primary align-middle border-r border-light-gray">
                                          {it.no}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {scItemText(it, i18n.language)}
                                       </td>
                                       <td className="px-4 py-4 text-center whitespace-nowrap align-middle border-r border-light-gray">
                                          {it.is_violate === null ? (
                                             <span className="text-secondary">-</span>
                                          ) : (
                                             <span
                                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${it.is_violate
                                                   ? 'bg-light-red text-red border border-red/20'
                                                   : 'bg-light-green text-green border border-green/20'
                                                   }`}
                                             >
                                                {it.is_violate ? t('star.common.violation') : t('star.common.no_violation')}
                                             </span>
                                          )}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {renderEvidenceCell(it.evidence_url, t)}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug">
                                          {renderCellDash(it.remark)}
                                       </td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                        </div>

                        {/* SC Pagination */}
                        {scItems.length > scPageSize && (
                           <div className="px-6 py-3.5 border-t border-light-gray bg-field/30 print:hidden">
                              <TablePagination
                                 page={scPage}
                                 pageSize={scPageSize}
                                 total={scItems.length}
                                 onPageChange={setScPage}
                                 className="w-full"
                              />
                           </div>
                        )}
                     </>
                  )}
               </div>

               {/* Table 2: Checklist Audit Responses (158 items) */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
                  <div className="p-4 sm:p-5 border-b border-light-gray flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                     <div>
                        <h3 className="text-base font-bold text-primary">{t('reports.star.checklist_audit_responses')}</h3>
                        {singleLabData.checklist_audit.is_reached && singleLabData.checklist_audit.items.length > 0 && (
                           <div className="text-xs text-secondary mt-1 space-y-0.5">
                              <p>
                                 {singleLabData.checklist_audit.self_audit_submitted_at
                                    ? t('reports.star.self_audit_submitted_on', { date: formatDateTime(singleLabData.checklist_audit.self_audit_submitted_at) })
                                    : t('reports.star.self_audit_in_progress')}
                              </p>
                              {singleLabData.checklist_audit.verification_submitted_at && (
                                 <p>
                                    {t('reports.star.audit_verification_submitted_on', { date: formatDateTime(singleLabData.checklist_audit.verification_submitted_at) })}
                                    {singleLabData.checklist_audit.auditor_name
                                       ? ` ${t('reports.star.assigned_auditor_prefix', { name: `${singleLabData.checklist_audit.auditor_name}${singleLabData.checklist_audit.auditor_email ? ` (${singleLabData.checklist_audit.auditor_email})` : ''}` })}`
                                       : ''}
                                 </p>
                              )}
                           </div>
                        )}
                     </div>

                     {/* Element & Response filter dropdowns - show only if stage is reached and has items */}
                     {singleLabData.checklist_audit.is_reached && singleLabData.checklist_audit.items.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                           <div className="relative">
                              <select
                                 value={checklistElementFilter}
                                 onChange={(e) => {
                                    setChecklistElementFilter(e.target.value);
                                    setChecklistPage(1);
                                 }}
                                 className="w-full sm:w-auto appearance-none rounded-xl border border-light-gray bg-white px-3 py-2 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                              >
                                 <option value="ALL">{t('reports.star.all_elements')}</option>
                                 <option value="A">{t('star.common.element')} A: {t('star.elements.a_name')}</option>
                                 <option value="B">{t('star.common.element')} B: {t('star.elements.b_name')}</option>
                                 <option value="C">{t('star.common.element')} C: {t('star.elements.c_name')}</option>
                                 <option value="D">{t('star.common.element')} D: {t('star.elements.d_name')}</option>
                                 <option value="E">{t('star.common.element')} E: {t('star.elements.e_name')}</option>
                                 <option value="F">{t('star.common.element')} F: {t('star.elements.f_name')}</option>
                                 <option value="G">{t('star.common.element')} G: {t('star.elements.g_name')}</option>
                                 <option value="H">{t('star.common.element')} H: {t('star.elements.h_name')}</option>
                                 <option value="I">{t('star.common.element')} I: {t('star.elements.i_name')}</option>
                                 <option value="J">{t('star.common.element')} J: {t('star.elements.j_name')}</option>
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>

                           <div className="relative">
                              <select
                                 value={checklistResponseFilter}
                                 onChange={(e) => {
                                    setChecklistResponseFilter(e.target.value);
                                    setChecklistPage(1);
                                 }}
                                 className="w-full sm:w-auto appearance-none rounded-xl border border-light-gray bg-white px-3 py-2 text-xs font-semibold text-primary focus:outline-none focus:border-primary shadow-2xs cursor-pointer pr-8"
                              >
                                 <option value="ALL">{t('star.common.all_responses')}</option>
                                 <optgroup label={t('star.common.lab_self_audit')}>
                                    <option value="LAB_YES">{t('star.common.lab_yes_count', { count: checklistStats.labYes })}</option>
                                    <option value="LAB_NO">{t('star.common.lab_no_count', { count: checklistStats.labNo })}</option>
                                    <option value="LAB_NA">{t('star.common.lab_na_count', { count: checklistStats.labNa })}</option>
                                 </optgroup>
                                 <optgroup label={t('star.common.auditor_assessment')}>
                                    <option value="AUDITOR_REVISED">{t('star.common.auditor_revised_count', { count: checklistStats.auditorDiscrepancies })}</option>
                                    <option value="AUDITOR_YES">{t('star.common.auditor_yes_count', { count: checklistStats.auditorYes })}</option>
                                    <option value="AUDITOR_NO">{t('star.common.auditor_no_count', { count: checklistStats.auditorNo })}</option>
                                    <option value="AUDITOR_NA">{t('star.common.auditor_na_count', { count: checklistStats.auditorNa })}</option>
                                 </optgroup>
                              </select>
                              <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
                           </div>

                           {/* Reset Filters */}
                           {(checklistElementFilter !== 'ALL' || checklistResponseFilter !== 'ALL') && (
                              <button
                                 type="button"
                                 onClick={() => {
                                    setChecklistElementFilter('ALL');
                                    setChecklistResponseFilter('ALL');
                                    setChecklistPage(1);
                                 }}
                                 className="bg-primary hover:bg-selected text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition active:scale-95 cursor-pointer shrink-0"
                              >
                                 {t('common.reset')}
                              </button>
                           )}
                        </div>
                     )}
                  </div>

                  {!singleLabData.checklist_audit.is_reached || filteredChecklistItems.length === 0 ? (
                     renderEmptyState()
                  ) : (
                     <>
                        <div className="overflow-x-auto">
                           <table className="w-full text-left border-collapse">
                              <thead>
                                 <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                    <th className="px-4 py-4 w-44 border-r border-light-gray">{t('star.common.element')}</th>
                                    <th className="px-4 py-4 text-center w-24 border-r border-light-gray">{t('reports.star.item_no')}</th>
                                    <th className="px-4 py-4 w-40 border-r border-light-gray">{t('star.table.sub_element')}</th>
                                    <th className="px-4 py-4 border-r border-light-gray">{t('star.table.checklist_item')}</th>
                                    <th className="px-4 py-4 text-center whitespace-nowrap border-r border-light-gray">{t('star.common.lab_self_audit')}</th>
                                    <th className="px-4 py-4 text-center whitespace-nowrap">{t('star.common.auditor_assessment')}</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                                 {spannedChecklistPageItems.map((it) => (
                                    <Fragment key={it.item_no}>
                                       <tr
                                          className={`transition ${it.hasDetails ? 'cursor-pointer hover:bg-slate-50' : 'hover:bg-slate-50/50'
                                             } ${it.isExpanded ? 'bg-slate-50/70' : ''}`}
                                          onClick={() => {
                                             if (it.hasDetails) toggleChecklistExpand(it.item_no);
                                          }}
                                       >
                                          {it.elementRowSpan > 0 && (
                                             <td
                                                rowSpan={it.elementRowSpan}
                                                className="px-4 py-4 font-bold text-primary align-top border-r border-light-gray bg-slate-50/40"
                                             >
                                                {it.element_code} - {starElementName(t, it.element_code, it.element_name)}
                                             </td>
                                          )}
                                          <td
                                             rowSpan={it.itemRowSpan}
                                             className="px-3 py-4 text-center font-bold text-primary align-top border-r border-light-gray whitespace-nowrap bg-white"
                                          >
                                             <div className="inline-flex items-center justify-center gap-1.5">
                                                {it.hasDetails && (
                                                   <button
                                                      type="button"
                                                      onClick={(e) => {
                                                         e.stopPropagation();
                                                         toggleChecklistExpand(it.item_no);
                                                      }}
                                                      className="inline-flex items-center justify-center p-0.5 rounded text-secondary hover:text-primary hover:bg-slate-200/60 transition cursor-pointer"
                                                      title={it.isExpanded ? t('reports.star.collapse_remarks_evidence') : t('reports.star.expand_remarks_evidence')}
                                                   >
                                                      <ChevronRight
                                                         size={13}
                                                         className={`transition-transform duration-200 ${it.isExpanded ? 'rotate-90 text-primary' : 'text-secondary'
                                                            }`}
                                                      />
                                                   </button>
                                                )}
                                                <span>{it.item_no}</span>
                                             </div>
                                          </td>
                                          {it.subElementRowSpan > 0 && (
                                             <td
                                                rowSpan={it.subElementRowSpan}
                                                className="px-4 py-4 font-semibold text-primary leading-snug align-top border-r border-light-gray bg-slate-50/20"
                                             >
                                                {it.sub_element_title}
                                             </td>
                                          )}
                                          <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                             {it.checklist_item}
                                          </td>
                                          <td className="px-4 py-4 text-center whitespace-nowrap align-middle border-r border-light-gray">
                                             {renderResponseBadge(it.lab_self_audit)}
                                          </td>
                                          <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                             {renderResponseBadge(it.auditor_assessment)}
                                          </td>
                                       </tr>

                                       {/* Expandable Split Panel */}
                                       {it.isExpanded && (
                                          <tr key={`${it.item_no}-details`} className="bg-slate-50/70 border-b border-light-gray">
                                             <td colSpan={3} className="p-4 sm:p-5 border-r border-light-gray bg-slate-50/40">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                   {/* Left Panel: Lab Self-Audit */}
                                                   <div className="rounded-xl border border-light-gray bg-white p-3.5 shadow-2xs space-y-2.5">
                                                      <div className="flex items-center justify-between pb-2 border-b border-light-gray/60">
                                                         <div className="flex items-center gap-1.5">
                                                            <span className="text-xs font-bold text-primary">{t('star.common.lab_self_audit')}</span>
                                                            <span className="text-[10px] text-secondary font-medium">{t('reports.star.item_number_label', { no: it.item_no })}</span>
                                                         </div>
                                                         {renderResponseBadge(it.lab_self_audit)}
                                                      </div>

                                                      {/* Evidence */}
                                                      {it.selfEvidenceList.length > 0 && (
                                                         <div className="space-y-1">
                                                            <span className="text-[10.5px] font-semibold text-secondary block">
                                                               {t('reports.star.attached_evidence')}
                                                            </span>
                                                            <div className="flex flex-wrap gap-1.5">
                                                               {it.selfEvidenceList.map((file, fIdx) => (
                                                                  <a
                                                                     key={fIdx}
                                                                     href={resolveAssetUrl(file.file_url)}
                                                                     target="_blank"
                                                                     rel="noopener noreferrer"
                                                                     onClick={(e) => e.stopPropagation()}
                                                                     className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-light-gray bg-white text-[11px] font-medium text-primary hover:text-selected hover:border-primary/40 hover:shadow-xs transition shadow-2xs max-w-[220px]"
                                                                     title={file.original_name}
                                                                  >
                                                                     <Paperclip size={11} className="text-secondary group-hover:text-primary shrink-0 transition" />
                                                                     <span className="truncate group-hover:underline">{file.original_name || t('reports.star.evidence_n', { n: fIdx + 1 })}</span>
                                                                     <ExternalLink size={11} className="text-secondary/70 group-hover:text-primary shrink-0 transition" />
                                                                  </a>
                                                               ))}
                                                            </div>
                                                         </div>
                                                      )}

                                                      {/* Remark */}
                                                      {it.hasSelfRemark ? (
                                                         <div className="text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs">
                                                            <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                               <MessageSquare size={11} className="text-slate-600" />
                                                               <span>{t('star.common.remark_label')}</span>
                                                            </div>
                                                            <p className="text-secondary pl-3">{it.self_audit_remark}</p>
                                                         </div>
                                                      ) : (
                                                         it.selfEvidenceList.length === 0 && (
                                                            <p className="text-[11px] text-secondary/60 italic py-1">{t('reports.star.no_remarks_self_audit')}</p>
                                                         )
                                                      )}
                                                   </div>

                                                   {/* Right Panel: Auditor Verification */}
                                                   <div className="rounded-xl border border-light-gray bg-white p-3.5 shadow-2xs space-y-2.5">
                                                      <div className="flex items-center justify-between pb-2 border-b border-light-gray/60">
                                                         <div className="flex items-center gap-1.5">
                                                            <span className="text-xs font-bold text-primary">{t('star.common.auditor_assessment')}</span>
                                                            <span className="text-[10px] text-secondary font-medium">{t('reports.star.item_number_label', { no: it.item_no })}</span>
                                                         </div>
                                                         {renderResponseBadge(it.auditor_assessment)}
                                                      </div>

                                                      {/* Evidence */}
                                                      {it.auditorEvidenceList.length > 0 && (
                                                         <div className="space-y-1">
                                                            <span className="text-[10.5px] font-semibold text-secondary block">
                                                               {t('reports.star.attached_evidence')}
                                                            </span>
                                                            <div className="flex flex-wrap gap-1.5">
                                                               {it.auditorEvidenceList.map((file, fIdx) => (
                                                                  <a
                                                                     key={fIdx}
                                                                     href={resolveAssetUrl(file.file_url)}
                                                                     target="_blank"
                                                                     rel="noopener noreferrer"
                                                                     onClick={(e) => e.stopPropagation()}
                                                                     className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-light-gray bg-white text-[11px] font-medium text-primary hover:text-selected hover:border-primary/40 hover:shadow-xs transition shadow-2xs max-w-[220px]"
                                                                     title={file.original_name}
                                                                  >
                                                                     <Paperclip size={11} className="text-secondary group-hover:text-primary shrink-0 transition" />
                                                                     <span className="truncate group-hover:underline">{file.original_name || t('reports.star.evidence_n', { n: fIdx + 1 })}</span>
                                                                     <ExternalLink size={11} className="text-secondary/70 group-hover:text-primary shrink-0 transition" />
                                                                  </a>
                                                               ))}
                                                            </div>
                                                         </div>
                                                      )}

                                                      {/* Remark */}
                                                      {it.hasAuditorRemark ? (
                                                         <div className="text-[11px] text-secondary leading-snug break-words bg-slate-50/80 border border-slate-200/80 border-l-2 border-l-slate-400 p-2 rounded-r-lg shadow-2xs">
                                                            <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                                               <MessageSquare size={11} className="text-slate-600" />
                                                               <span>{t('star.common.remark_label')}</span>
                                                            </div>
                                                            <p className="text-secondary pl-3">{it.auditor_remark}</p>
                                                         </div>
                                                      ) : (
                                                         it.auditorEvidenceList.length === 0 && (
                                                            <p className="text-[11px] text-secondary/60 italic py-1">{t('reports.star.no_remarks_auditor')}</p>
                                                         )
                                                      )}
                                                   </div>
                                                </div>
                                             </td>
                                          </tr>
                                       )}
                                    </Fragment>
                                 ))}
                              </tbody>
                           </table>
                        </div>

                        {/* Checklist Pagination */}
                        {filteredChecklistItems.length > checklistPageSize && (
                           <div className="px-6 py-3.5 border-t border-light-gray bg-field/30 print:hidden">
                              <TablePagination
                                 page={checklistPage}
                                 pageSize={checklistPageSize}
                                 total={filteredChecklistItems.length}
                                 onPageChange={setChecklistPage}
                                 className="w-full"
                              />
                           </div>
                        )}
                     </>
                  )}
               </div>

               {/* Table 3: Corrective Action Plans (RTP) */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
                  <div className="p-4 sm:p-5 border-b border-light-gray">
                     <h3 className="text-base font-bold text-primary">{t('star.rtp.banner_title')}</h3>
                     {singleLabData.rtps.is_reached && singleLabData.rtps.items.length > 0 && (
                        <p className="text-xs text-secondary mt-0.5">
                           {t('reports.star.corrective_action_plans_subtitle')}
                        </p>
                     )}
                  </div>

                  {!singleLabData.rtps.is_reached || singleLabData.rtps.items.length === 0 ? (
                     renderEmptyState()
                  ) : (
                     <>
                        <div className="overflow-x-auto">
                           <table className="w-full text-left border-collapse">
                              <thead>
                                 <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                    <th className="px-4 py-4 whitespace-nowrap border-r border-light-gray">{t('star.table.code_source')}</th>
                                    <th className="px-4 py-4 min-w-[160px] border-r border-light-gray">{t('common.issue')}</th>
                                    <th className="px-4 py-4 min-w-[160px] border-r border-light-gray">{t('star.rtp.corrective_action')}</th>
                                    <th className="px-4 py-4 whitespace-nowrap border-r border-light-gray">{t('common.assigned_pic')}</th>
                                    <th className="px-4 py-4 whitespace-nowrap border-r border-light-gray">{t('reports.star.target_date')}</th>
                                    <th className="px-4 py-4 whitespace-nowrap border-r border-light-gray">{t('reports.star.completed_date')}</th>
                                    <th className="px-4 py-4 whitespace-nowrap border-r border-light-gray">{t('reports.star.fix_evidence')}</th>
                                    <th className="px-4 py-4 border-r border-light-gray">{t('common.remark')}</th>
                                    <th className="px-4 py-4 text-center whitespace-nowrap">{t('common.status')}</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                                 {paginatedRtpItems.map((r) => (
                                    <tr key={r.rtp_id} className="hover:bg-slate-50/50 transition">
                                       <td className="px-4 py-4 font-bold text-primary whitespace-nowrap align-middle border-r border-light-gray">
                                          {r.ref_and_source}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {renderCellDash(r.issue)}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {renderCellDash(r.corrective_action)}
                                       </td>
                                       <td className="px-4 py-4 whitespace-nowrap align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {renderCellDash(r.assigned_pic)}
                                       </td>
                                       <td className="px-4 py-4 whitespace-nowrap align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {r.target_date ? formatDateFullMonth(r.target_date) : <span className="text-secondary font-medium">—</span>}
                                       </td>
                                       <td className="px-4 py-4 whitespace-nowrap align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {r.completed_date ? formatDateFullMonth(r.completed_date) : <span className="text-secondary font-medium">—</span>}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {renderEvidenceCell(r.fix_evidence, t)}
                                       </td>
                                       <td className="px-4 py-4 align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                          {renderCellDash(r.remark)}
                                       </td>
                                       <td className="px-4 py-4 text-center whitespace-nowrap align-middle">
                                          {renderRtpBadge(r.status)}
                                       </td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                        </div>

                        {/* RTP Pagination */}
                        {rtpItems.length > rtpPageSize && (
                           <div className="px-6 py-3.5 border-t border-light-gray bg-field/30 print:hidden">
                              <TablePagination
                                 page={rtpPage}
                                 pageSize={rtpPageSize}
                                 total={rtpItems.length}
                                 onPageChange={setRtpPage}
                                 className="w-full"
                              />
                           </div>
                        )}
                     </>
                  )}
               </div>

               {/* Table 4: Audit summary - Self-Audit vs Audit-Verification */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
                  <div className="p-4 sm:p-5 border-b border-light-gray">
                     <h3 className="text-base font-bold text-primary">{t('reports.star.audit_summary')}</h3>
                     {singleLabData.audit_summary.is_reached && singleLabData.audit_summary.elements.length > 0 && (
                        <p className="text-xs text-secondary mt-0.5">
                           {t('reports.star.audit_summary_subtitle')}
                        </p>
                     )}
                  </div>

                  {!singleLabData.audit_summary.is_reached || singleLabData.audit_summary.elements.length === 0 ? (
                     renderEmptyState()
                  ) : (
                     <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                           <thead>
                              <tr className="bg-field border-b border-light-gray text-xs font-extrabold text-secondary">
                                 <th rowSpan={2} className="px-4 py-4 align-middle border-r border-light-gray">
                                    {t('star.common.element')}
                                 </th>
                                 <th rowSpan={2} className="px-4 py-4 text-center align-middle border-r border-light-gray">
                                    {t('star.common.weightage')}
                                 </th>
                                 <th colSpan={7} className="px-4 py-2 text-center bg-purple/10 text-purple border-r border-light-gray border-b border-light-gray">
                                    {t('star.stages.stage_2_name')}
                                 </th>
                                 <th colSpan={7} className="px-4 py-2 text-center bg-teal/10 text-teal border-b border-light-gray">
                                    {t('reports.star.audit_verification')}
                                 </th>
                              </tr>
                              <tr className="bg-field text-secondary text-[10px] border-b border-light-gray">
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.total_original_list')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('common.not_applicable')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.total_after_na')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.yes')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.pct_yes')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.rating')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.contribution_rating')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.total_original_list')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('common.not_applicable')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.total_after_na')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.yes')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.pct_yes')}</th>
                                 <th className="px-2.5 py-3 text-center border-r border-light-gray font-semibold">{t('star.common.rating')}</th>
                                 <th className="px-2.5 py-3 text-center font-semibold">{t('star.common.contribution_rating')}</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-light-gray/60 text-xs text-primary">
                              {singleLabData.audit_summary.elements.map((el) => (
                                 <tr key={el.element_code} className="hover:bg-slate-50/50 transition">
                                    <td className="px-4 py-4 font-bold text-primary align-middle border-r border-light-gray whitespace-nowrap">
                                       {el.element_code} - {starElementName(t, el.element_code, el.element_name)}
                                    </td>
                                    <td className="px-4 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {el.weightage_display}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.self_audit.total_original_list)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.self_audit.num_of_na)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.self_audit.total_after_na)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.self_audit.num_yes)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.self_audit.percentage_yes)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center font-bold align-middle border-r border-light-gray">
                                       {renderCellDash(el.self_audit.rating)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center font-bold text-purple align-middle border-r border-light-gray">
                                       {renderCellDash(el.self_audit.contribution_rating)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.audit_verification.total_original_list)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.audit_verification.num_of_na)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.audit_verification.total_after_na)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.audit_verification.num_yes)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center align-middle font-semibold text-primary leading-snug border-r border-light-gray">
                                       {renderCellDash(el.audit_verification.percentage_yes)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center font-bold align-middle border-r border-light-gray">
                                       {renderCellDash(el.audit_verification.rating)}
                                    </td>
                                    <td className="px-2.5 py-4 text-center font-bold text-teal align-middle">
                                       {renderCellDash(el.audit_verification.contribution_rating)}
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                           <tfoot>
                              {/* Total row before Final Star Rating */}
                              <tr className="bg-field/90 font-bold text-primary border-t-2 border-primary/20 text-xs">
                                 <td className="px-4 py-3 font-extrabold text-primary align-middle border-r border-light-gray">
                                    {t('star.common.total')}
                                 </td>
                                 <td className="px-4 py-3 text-center align-middle font-bold text-primary leading-snug border-r border-light-gray">
                                    100%
                                 </td>
                                 {/* Self-Audit Totals */}
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {auditSummaryTotals.selfTotalOriginal}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {renderCellDash(auditSummaryTotals.selfNa)}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {renderCellDash(auditSummaryTotals.selfAfterNa)}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {renderCellDash(auditSummaryTotals.selfYes)}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-medium border-r border-light-gray">
                                    <span className="text-secondary font-medium">—</span>
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-medium border-r border-light-gray">
                                    <span className="text-secondary font-medium">—</span>
                                 </td>
                                 <td className="px-2.5 py-3 text-center font-bold text-purple align-middle border-r border-light-gray">
                                    {renderCellDash(singleLabData.audit_summary.final_self_star_rating)}
                                 </td>
                                 {/* Audit-Verification Totals */}
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {auditSummaryTotals.verTotalOriginal}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {renderCellDash(auditSummaryTotals.verNa)}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {renderCellDash(auditSummaryTotals.verAfterNa)}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-bold text-primary border-r border-light-gray">
                                    {renderCellDash(auditSummaryTotals.verYes)}
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-medium border-r border-light-gray">
                                    <span className="text-secondary font-medium">—</span>
                                 </td>
                                 <td className="px-2.5 py-3 text-center align-middle font-medium border-r border-light-gray">
                                    <span className="text-secondary font-medium">—</span>
                                 </td>
                                 <td className="px-2.5 py-3 text-center font-bold text-teal align-middle">
                                    {renderCellDash(singleLabData.audit_summary.final_verified_star_rating)}
                                 </td>
                              </tr>

                              {/* Final Star Rating Row */}
                              <tr className="bg-primary/5 font-black text-primary border-t border-light-gray text-xs">
                                 <td colSpan={2} className="px-4 py-4 text-left font-extrabold text-primary align-middle border-r border-light-gray">
                                    {t('star.common.final_star_rating')}
                                 </td>
                                 <td colSpan={7} className="px-2.5 py-4 text-center text-sm font-black text-purple align-middle border-r border-light-gray">
                                    {singleLabData.audit_summary.final_self_star_rating !== '-'
                                       ? `${singleLabData.audit_summary.final_self_star_rating} ★`
                                       : <span className="text-secondary font-medium">—</span>}
                                 </td>
                                 <td colSpan={7} className="px-2.5 py-4 text-center text-sm font-black text-teal align-middle">
                                    {singleLabData.audit_summary.final_verified_star_rating !== '-'
                                       ? `${singleLabData.audit_summary.final_verified_star_rating} ★`
                                       : <span className="text-secondary font-medium">—</span>}
                                 </td>
                              </tr>
                           </tfoot>
                        </table>
                     </div>
                  )}
               </div>

               {/* Section 5: Committee Decision */}
               <div className="rounded-2xl border border-light-gray bg-white shadow-sm overflow-hidden print-page-break print:border-none print:shadow-none">
                  <div className="p-4 sm:p-5 border-b border-light-gray flex items-center justify-between gap-3">
                     <div>
                        <h3 className="text-base font-bold text-primary">{t('star.stages.stage_4_name')}</h3>
                        {singleLabData.committee_decision.is_reached && (
                           <p className="text-xs text-secondary mt-0.5">
                              {t('reports.star.committee_decision_subtitle')}
                           </p>
                        )}
                     </div>
                  </div>

                  {!singleLabData.committee_decision.is_reached ? (
                     renderEmptyState()
                  ) : (
                     <div className="p-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('star.common.decision')}</p>
                              <p className="font-bold text-primary mt-1 text-sm">
                                 {starDecisionLabel(t, singleLabData.committee_decision.decision, singleLabData.committee_decision.decision_label) || <span className="text-secondary font-medium">—</span>}
                              </p>
                           </div>
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('star.common.proposed_star_rating')}</p>
                              <p className="font-black text-primary mt-1 text-sm">
                                 {singleLabData.committee_decision.proposed_star_rating && singleLabData.committee_decision.proposed_star_rating !== '-'
                                    ? `${singleLabData.committee_decision.proposed_star_rating} ★`
                                    : <span className="text-secondary font-medium">—</span>}
                              </p>
                           </div>
                           <div className="rounded-xl border border-amber-200/60 p-3 bg-amber-50/50">
                              <p className="font-semibold text-amber-800">{t('star.common.final_awarded_rating')}</p>
                              <p className="font-black text-[#d97706] mt-1 text-base">
                                 {singleLabData.committee_decision.final_awarded_rating && singleLabData.committee_decision.final_awarded_rating !== '-'
                                    ? `${singleLabData.committee_decision.final_awarded_rating} ★`
                                    : <span className="text-secondary font-medium">—</span>}
                              </p>
                           </div>
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('star.common.meeting_date')}</p>
                              <p className="font-bold text-primary mt-1">
                                 {singleLabData.committee_decision.meeting_date
                                    ? formatDateFullMonth(singleLabData.committee_decision.meeting_date)
                                    : <span className="text-secondary font-medium">—</span>}
                              </p>
                           </div>
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('star.common.valid_from')}</p>
                              <p className="font-bold text-primary mt-1">
                                 {singleLabData.committee_decision.valid_from
                                    ? formatDateFullMonth(singleLabData.committee_decision.valid_from)
                                    : <span className="text-secondary font-medium">—</span>}
                              </p>
                           </div>
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('common.valid_until')}</p>
                              <p className="font-bold text-primary mt-1">
                                 {singleLabData.committee_decision.valid_until
                                    ? formatDateFullMonth(singleLabData.committee_decision.valid_until)
                                    : <span className="text-secondary font-medium">—</span>}
                              </p>
                           </div>
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('star.common.meeting_minutes_notes')}</p>
                              {parseEvidenceFiles(singleLabData.committee_decision.meeting_minutes, t).length > 0 ? (
                                 <div className="mt-1">
                                    {renderEvidenceCell(singleLabData.committee_decision.meeting_minutes, t)}
                                 </div>
                              ) : (
                                 <p className="font-bold text-primary mt-1 truncate" title={singleLabData.committee_decision.meeting_minutes || ''}>
                                    {singleLabData.committee_decision.meeting_minutes || <span className="text-secondary font-medium">—</span>}
                                 </p>
                              )}
                           </div>
                           <div className="rounded-xl border border-light-gray p-3 bg-slate-50">
                              <p className="font-semibold text-secondary">{t('star.common.recorded_by')}</p>
                              <p className="font-bold text-primary mt-1">
                                 {singleLabData.committee_decision.recorded_by_name ? (
                                    <>
                                       {singleLabData.committee_decision.recorded_by_name}
                                       {singleLabData.committee_decision.recorded_by_email
                                          ? ` (${singleLabData.committee_decision.recorded_by_email})`
                                          : ''}
                                    </>
                                 ) : (
                                    <span className="text-secondary font-medium">—</span>
                                 )}
                              </p>
                              <p className="text-[11px] text-secondary mt-0.5">
                                 {formatDateTime(singleLabData.committee_decision.recorded_at)}
                              </p>
                           </div>
                        </div>
                     </div>
                  )}
               </div>
            </div>
         )}
      </div>
   );
}
