import html2canvas from 'html2canvas';
import { strToU8, zipSync } from 'fflate';

export type ReportCategory = 'BOOKING' | 'EQUIPMENT' | 'CREDIT_REVENUE' | 'SURVEY' | 'STAR';
export type EquipmentReportType =
   | 'EQUIPMENT_OVERVIEW'
   | 'USAGE_LOGS'
   | 'MAINTENANCE_HISTORY'
   | 'CALIBRATION_HISTORY'
   | 'BREAKDOWN_HISTORY';

export type PeriodOption = 'LAST_30_DAYS' | 'LAST_6_MONTHS' | 'LAST_12_MONTHS' | 'CUSTOM';

export interface ActiveReportMeta {
   category: ReportCategory;
   equipmentType: EquipmentReportType;
   faculty: string;
   lab: string;
   equipment: string;
   period: PeriodOption;
   dateFrom: string;
   dateTo: string;
   cycleYear?: number;
}

const sanitizeFilenamePart = (value: string) =>
   value.replace(/[^a-zA-Z0-9-]+/g, '_').replace(/^_+|_+$/g, '');

const getExportDate = () => {
   const now = new Date();
   return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
};

export const buildReportExportFilename = (
   category: string,
   dateFrom: string,
   dateTo: string,
   extension: string,
   reportType?: string
) => {
   const parts = ['UM', 'LIMS', category, reportType, `${dateFrom}_to_${dateTo}`, getExportDate()]
      .filter((part): part is string => Boolean(part))
      .map(sanitizeFilenamePart);
   return `${parts.join('_')}.${extension.replace(/^\./, '')}`;
};

export const buildStarReportExportFilename = (cycleYear: number, extension: string, labName?: string) => {
   const reportName = labName
      ? `STAR_AuditReport_${sanitizeFilenamePart(labName)}_Cycle${cycleYear}`
      : `STAR_Cycle${cycleYear}`;
   return `UM_LIMS_${reportName}.${extension.replace(/^\./, '')}`;
};

export type SpreadsheetCell =
   | string
   | number
   | null
   | undefined
   | { text: string; href?: string; mergeDown?: number; mergeAcross?: number; index?: number };

export interface SpreadsheetExportSheet {
   name: string;
   headers?: string[];
   headerRows?: SpreadsheetCell[][];
   rows: SpreadsheetCell[][];
}

const escapeXml = (value: string) =>
   Array.from(value)
      .filter((character) => {
         const code = character.charCodeAt(0);
         return code === 9 || code === 10 || code === 13 || code >= 32;
      })
      .join('')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

const encodeExcelColumn = (columnIndex: number) => {
   let column = columnIndex + 1;
   let label = '';
   while (column > 0) {
      const remainder = (column - 1) % 26;
      label = String.fromCharCode(65 + remainder) + label;
      column = Math.floor((column - 1) / 26);
   }
   return label;
};

export const downloadXlsxWorkbook = (sheets: SpreadsheetExportSheet[], filename: string) => {
   const workbookRelationships = sheets
      .map(
         (_, index) =>
            `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
      )
      .join('');
   const workbookSheets = sheets
      .map(
         (sheet, index) =>
            `<sheet name="${escapeXml(sheet.name.slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
      )
      .join('');
   const contentTypes = sheets
      .map(
         (_, index) =>
            `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('');
   const headerStyles = `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`;

   const files: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8(
         `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${contentTypes}${headerStyles}</Types>`
      ),
      '_rels/.rels': strToU8(
         `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
      ),
      'xl/workbook.xml': strToU8(
         `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookSheets}</sheets></workbook>`
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
         `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${workbookRelationships}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
      ),
      'xl/styles.xml': strToU8(
         `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><color rgb="FF0563C1"/><u/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
      ),
   };

   sheets.forEach((sheet, sheetIndex) => {
      const headerRows = sheet.headerRows || (sheet.headers ? [sheet.headers] : []);
      const rows = [...headerRows, ...sheet.rows];
      const merges: string[] = [];
      const hyperlinks: { ref: string; target: string }[] = [];
      const columnWidths = new Map<number, number>();
      const rowXml = rows
         .map((row, rowIndex) => {
            let nextColumn = 0;
            const cells = row
               .map((cell, columnIndex) => {
                  if (cell === null || cell === undefined) {
                     nextColumn = Math.max(nextColumn, columnIndex + 1);
                     return '';
                  }
                  const cellInfo = typeof cell === 'object' ? cell : null;
                  const column = cellInfo?.index ? cellInfo.index - 1 : Math.max(columnIndex, nextColumn);
                  const reference = `${encodeExcelColumn(column)}${rowIndex + 1}`;
                  const value = cellInfo ? cellInfo.text : cell;
                  nextColumn = column + (cellInfo?.mergeAcross || 0) + 1;
                  const longestLine = String(value)
                     .split('\n')
                     .reduce((longest, line) => Math.max(longest, line.length), 0);
                  columnWidths.set(column, Math.min(60, Math.max(columnWidths.get(column) || 10, longestLine + 2)));

                  if (cellInfo?.mergeDown || cellInfo?.mergeAcross) {
                     const endReference = `${encodeExcelColumn(column + (cellInfo.mergeAcross || 0))}${rowIndex + 1 + (cellInfo.mergeDown || 0)}`;
                     merges.push(`<mergeCell ref="${reference}:${endReference}"/>`);
                  }
                  if (cellInfo?.href) hyperlinks.push({ ref: reference, target: cellInfo.href });
                  const styleIndex =
                     rowIndex < headerRows.length ? 1 : cellInfo?.href ? 2 : String(value).includes('\n') ? 3 : 0;
                  const style = styleIndex > 0 ? ` s="${styleIndex}"` : '';
                  return typeof value === 'number' && Number.isFinite(value)
                     ? `<c r="${reference}"${style}><v>${value}</v></c>`
                     : `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`;
               })
               .join('');
            return `<row r="${rowIndex + 1}">${cells}</row>`;
         })
         .join('');
      const columnsXml = [...columnWidths.entries()]
         .sort(([columnA], [columnB]) => columnA - columnB)
         .map(
            ([column, width]) =>
               `<col min="${column + 1}" max="${column + 1}" width="${width}" customWidth="1"/>`
         )
         .join('');
      const mergeXml = merges.length > 0 ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '';
      const hyperlinksXml =
         hyperlinks.length > 0
            ? `<hyperlinks>${hyperlinks
                 .map((link, index) => `<hyperlink ref="${link.ref}" r:id="rId${index + 1}"/>`)
                 .join('')}</hyperlinks>`
            : '';
      files[`xl/worksheets/sheet${sheetIndex + 1}.xml`] = strToU8(
         `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${columnsXml ? `<cols>${columnsXml}</cols>` : ''}<sheetData>${rowXml}</sheetData>${mergeXml}${hyperlinksXml}</worksheet>`
      );
      if (hyperlinks.length > 0) {
         files[`xl/worksheets/_rels/sheet${sheetIndex + 1}.xml.rels`] = strToU8(
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hyperlinks
               .map(
                  (link, index) =>
                     `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(link.target)}" TargetMode="External"/>`
               )
               .join('')}</Relationships>`
         );
      }
   });

   const workbook = zipSync(files);
   const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
   const link = document.createElement('a');
   link.href = url;
   link.download = filename;
   document.body.appendChild(link);
   link.click();
   document.body.removeChild(link);
   URL.revokeObjectURL(url);
};

export const formatDateFullMonth = (dateStr: string) => {
   if (!dateStr) return '—';
   const months: Record<string, string> = {
      jan: 'January', feb: 'February', mar: 'March', apr: 'April',
      may: 'May', jun: 'June', jul: 'July', aug: 'August',
      sep: 'September', oct: 'October', nov: 'November', dec: 'December'
   };
   const parts = dateStr.trim().split(/\s+/);
   if (parts.length === 3) {
      const monthKey = parts[1].toLowerCase().slice(0, 3);
      if (months[monthKey]) {
         return `${parts[0]} ${months[monthKey]} ${parts[2]}`;
      }
   }
   const ymd = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
   if (ymd) {
      const year = ymd[1];
      const monthIndex = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      const monthNames = [
         'January', 'February', 'March', 'April', 'May', 'June',
         'July', 'August', 'September', 'October', 'November', 'December'
      ];
      if (monthNames[monthIndex]) {
         return `${day} ${monthNames[monthIndex]} ${year}`;
      }
   }
   const d = new Date(dateStr);
   if (isNaN(d.getTime())) return dateStr;
   return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
   });
};

export const formatTime12H = (timeStr: string) => {
   if (!timeStr) return '—';
   if (/am|pm/i.test(timeStr)) return timeStr;
   return timeStr.replace(/(\d{1,2}):(\d{2})/g, (_, h, m) => {
      let hours = parseInt(h, 10);
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12;
      return `${String(hours).padStart(2, '0')}:${m} ${ampm}`;
   });
};

/**
 * Format a date string consistently for CSV exports as D-MMM-YY (e.g. 28-Oct-26)
 */
export const formatDateCsv = (dateStr: string | null | undefined): string => {
   if (!dateStr || dateStr === '—' || dateStr === '-') return '-';

   const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

   // 1. Matches YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
   const ymd = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
   if (ymd) {
      const year2 = ymd[1].slice(-2);
      const monthIdx = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      if (shortMonths[monthIdx]) {
         return `${day}-${shortMonths[monthIdx]}-${year2}`;
      }
   }

   // 2. Matches "28 October 2026" or "28 Oct 2026"
   const parts = String(dateStr).trim().split(/\s+/);
   if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const monthKey = parts[1].toLowerCase().slice(0, 3);
      const mIdx = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(monthKey);
      const year2 = parts[2].slice(-2);
      if (!isNaN(day) && mIdx !== -1) {
         return `${day}-${shortMonths[mIdx]}-${year2}`;
      }
   }

   // 3. Fallback to Date object
   const d = new Date(dateStr);
   if (isNaN(d.getTime())) return dateStr;
   const day = d.getDate();
   const month = shortMonths[d.getMonth()];
   const year2 = String(d.getFullYear()).slice(-2);
   return `${day}-${month}-${year2}`;
};

/**
 * Reusable color conversion utility that converts modern CSS color formats (oklch, oklab, color-mix)
 * into standard rgb/rgba strings using an offscreen canvas context.
 */
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;

const getSharedCanvasCtx = () => {
   if (typeof window === 'undefined') return null;
   if (!sharedCanvas && window.document) {
      sharedCanvas = window.document.createElement('canvas');
      sharedCanvas.width = 1;
      sharedCanvas.height = 1;
      sharedCtx = sharedCanvas.getContext('2d', { willReadFrequently: true });
   }
   return sharedCtx;
};

export const toRgbFromModernColor = (colorStr: string): string => {
   if (!colorStr || typeof colorStr !== 'string') return '#718096';
   const ctx = getSharedCanvasCtx();
   if (ctx) {
      try {
         ctx.clearRect(0, 0, 1, 1);
         ctx.fillStyle = '#718096';
         ctx.fillStyle = colorStr;
         ctx.fillRect(0, 0, 1, 1);
         const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
         return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(2)})`;
      } catch {
         return '#718096';
      }
   }
   return '#718096';
};

const replaceFunctionWithBalancedParens = (str: string, fnName: string, fallback: (callStr: string) => string): string => {
   let idx = str.indexOf(fnName + '(');
   while (idx !== -1) {
      let depth = 0;
      let endIdx = -1;
      for (let i = idx + fnName.length; i < str.length; i++) {
         if (str[i] === '(') depth++;
         else if (str[i] === ')') {
            depth--;
            if (depth === 0) {
               endIdx = i;
               break;
            }
         }
      }
      if (endIdx !== -1) {
         const fullCall = str.slice(idx, endIdx + 1);
         const replacement = fallback(fullCall);
         str = str.slice(0, idx) + replacement + str.slice(endIdx + 1);
         idx = str.indexOf(fnName + '(', idx + replacement.length);
      } else {
         break;
      }
   }
   return str;
};

export const sanitizeColorString = (val: string): string => {
   if (!val || typeof val !== 'string') return val;
   if (!val.includes('oklch') && !val.includes('oklab') && !val.includes('color-mix') && !val.includes('color(')) {
      return val;
   }
   let res = val;
   res = replaceFunctionWithBalancedParens(res, 'color-mix', () => '#718096');
   res = replaceFunctionWithBalancedParens(res, 'color', () => '#718096');
   res = replaceFunctionWithBalancedParens(res, 'oklab', (m) => toRgbFromModernColor(m));
   res = replaceFunctionWithBalancedParens(res, 'oklch', (m) => toRgbFromModernColor(m));
   return res;
};

/**
 * Wraps getComputedStyle to safely intercept any computed property accesses by html2canvas,
 * completely neutralizing oklab/oklch colors and box-shadows that crash html2canvas parser.
 * Note: uses (target as any)[prop] rather than Reflect.get with receiver to avoid
 * "TypeError: Illegal invocation" on native WebIDL CSSStyleDeclaration getters.
 */
export const wrapComputedStyle = (origGetComputedStyle: typeof window.getComputedStyle) => {
   return function (elt: Element, pseudoElt?: string | null): CSSStyleDeclaration {
      const origStyle = origGetComputedStyle(elt, pseudoElt);
      return new Proxy(origStyle, {
         get(target, prop) {
            if (prop === 'boxShadow' || prop === 'box-shadow' || prop === 'textShadow' || prop === 'text-shadow') {
               return 'none';
            }
            if (prop === 'getPropertyValue') {
               return (propertyName: string) => {
                  if (propertyName === 'box-shadow' || propertyName === 'text-shadow') {
                     return 'none';
                  }
                  const val = target.getPropertyValue(propertyName);
                  return sanitizeColorString(val);
               };
            }
            const val = (target as any)[prop];
            if (typeof val === 'string') {
               return sanitizeColorString(val);
            }
            if (typeof val === 'function') {
               return val.bind(target);
            }
            return val;
         },
      });
   };
};

/**
 * Sanitizes a cloned document before html2canvas rendering.
 * Converts modern color functions (oklch, oklab, color-mix) to standard RGB
 * to avoid html2canvas parser crashes, and removes shadow artifacts.
 */
export const sanitizeClonedDocForPdf = (clonedDoc: Document, clonedElement: HTMLElement) => {
   const style = clonedDoc.createElement('style');
   style.textContent = `
      *, *::before, *::after {
         box-shadow: none !important;
         text-shadow: none !important;
      }
      .truncate {
         overflow: visible !important;
         text-overflow: clip !important;
         line-height: 1.5 !important;
         padding-bottom: 5px !important;
      }
      .recharts-legend-wrapper, .recharts-legend-wrapper * {
         overflow: visible !important;
      }
      .recharts-legend-item {
         overflow: visible !important;
         line-height: 1.6 !important;
         padding-bottom: 4px !important;
      }
      .recharts-legend-item * {
         overflow: visible !important;
      }
      .next-cal-due-list {
         overflow: visible !important;
         height: auto !important;
         max-height: none !important;
      }
   `;
   clonedDoc.head.appendChild(style);

   // Intercept iframe defaultView getComputedStyle
   if (clonedDoc.defaultView) {
      clonedDoc.defaultView.getComputedStyle = wrapComputedStyle(
         clonedDoc.defaultView.getComputedStyle.bind(clonedDoc.defaultView)
      );
   }

   // Explicitly override root document and body colors so html2canvas initial parse never hits oklab
   if (clonedDoc.documentElement) {
      clonedDoc.documentElement.style.setProperty('background-color', '#ffffff', 'important');
      clonedDoc.documentElement.style.setProperty('color', '#1e293b', 'important');
      clonedDoc.documentElement.style.setProperty('box-shadow', 'none', 'important');
   }
   if (clonedDoc.body) {
      clonedDoc.body.style.setProperty('background-color', '#ffffff', 'important');
      clonedDoc.body.style.setProperty('color', '#1e293b', 'important');
      clonedDoc.body.style.setProperty('box-shadow', 'none', 'important');
   }

   try {
      const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
      for (const tag of styleTags) {
         if (tag.textContent && (tag.textContent.includes('oklab') || tag.textContent.includes('oklch') || tag.textContent.includes('color-mix'))) {
            tag.textContent = sanitizeColorString(tag.textContent);
         }
      }
   } catch {
      // ignore
   }

   const allDocNodes = Array.from(clonedDoc.querySelectorAll('*'));
   const elements = Array.from(new Set([clonedDoc.documentElement, clonedDoc.body, clonedElement, ...allDocNodes])).filter(Boolean) as HTMLElement[];
   const docView = clonedDoc.defaultView || window;

   const colorPropsKebab = [
      'color',
      'background-color',
      'border-color',
      'border-top-color',
      'border-right-color',
      'border-bottom-color',
      'border-left-color',
      'outline-color',
      'text-decoration-color',
      'caret-color',
      'accent-color',
      'fill',
      'stroke',
      'stop-color',
   ] as const;

   for (const el of elements) {
      if (el.style) {
         el.style.setProperty('box-shadow', 'none', 'important');
         el.style.setProperty('text-shadow', 'none', 'important');
      }

      // Check SVG presentation attributes
      for (const attr of ['fill', 'stroke', 'stop-color']) {
         const attrVal = el.getAttribute?.(attr);
         if (attrVal && (attrVal.includes('oklch') || attrVal.includes('oklab') || attrVal.includes('color-mix'))) {
            el.setAttribute(attr, sanitizeColorString(attrVal));
         }
      }

      const computed = docView.getComputedStyle(el);
      if (!computed) continue;

      for (const prop of colorPropsKebab) {
         const val = computed.getPropertyValue(prop);
         if (val && (val.includes('oklch') || val.includes('oklab') || val.includes('color-mix') || val.includes('color('))) {
            const safe = sanitizeColorString(val);
            el.style?.setProperty(prop, safe, 'important');
         }
      }
   }
};

/**
 * Safely captures a DOM element into a canvas using html2canvas by intercepting
 * computed styles and sanitizing modern color functions (oklab, oklch, color-mix)
 * and unsupported CSS constructs before html2canvas parses them.
 */
export const safeCaptureHtml2Canvas = async (
   element: HTMLElement,
   options: any = {}
): Promise<HTMLCanvasElement> => {
   const origGetComputedStyle = window.getComputedStyle;
   const wrapped = wrapComputedStyle(origGetComputedStyle.bind(window));
   try {
      window.getComputedStyle = wrapped;
      return await html2canvas(element, {
         scale: 2,
         useCORS: true,
         logging: false,
         backgroundColor: '#ffffff',
         ...options,
         onclone: (clonedDoc: Document, clonedElement: HTMLElement) => {
            sanitizeClonedDocForPdf(clonedDoc, clonedElement);
            if (options.onclone) {
               try {
                  options.onclone(clonedDoc, clonedElement);
               } catch (e) {
                  console.warn('onclone error:', e);
               }
            }
         },
      });
   } finally {
      window.getComputedStyle = origGetComputedStyle;
   }
};
