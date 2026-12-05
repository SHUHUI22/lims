/**
 * Shared date/export utilities with full bilingual support (Bahasa Melayu & English).
 */
import i18n from '../i18n';

export const MALAY_MONTHS_LONG = [
   'Januari',
   'Februari',
   'Mac',
   'April',
   'Mei',
   'Jun',
   'Julai',
   'Ogos',
   'September',
   'Oktober',
   'November',
   'Disember',
];

export const ENGLISH_MONTHS_LONG = [
   'January',
   'February',
   'March',
   'April',
   'May',
   'June',
   'July',
   'August',
   'September',
   'October',
   'November',
   'December',
];

export const MALAY_MONTHS_SHORT = [
   'Jan',
   'Feb',
   'Mac',
   'Apr',
   'Mei',
   'Jun',
   'Jul',
   'Ogo',
   'Sep',
   'Okt',
   'Nov',
   'Dis',
];

export const ENGLISH_MONTHS_SHORT = [
   'Jan',
   'Feb',
   'Mar',
   'Apr',
   'May',
   'Jun',
   'Jul',
   'Aug',
   'Sep',
   'Oct',
   'Nov',
   'Dec',
];

/** Check if current active language or provided code is Malay (ms/bm). */
export const isMalayLanguage = (lang?: string): boolean => {
   const active = (lang || i18n.language || 'en').toLowerCase();
   return active === 'ms' || active === 'bm' || active.startsWith('ms-') || active.startsWith('bm-');
};

/** Weekday name of a date in the active language ("Isnin" / "Monday"; short: "Isn" / "Mon"). */
export const formatWeekday = (date: Date, style: 'long' | 'short' = 'long', lang?: string): string =>
   date.toLocaleDateString(isMalayLanguage(lang) ? 'ms-MY' : 'en-US', { weekday: style });

/** Format an ISO date string or Date as a human-readable date, automatically localized to BM or EN. */
export const formatDate = (val?: string | null | Date, lang?: string): string => {
   if (!val) return '-';
   try {
      const date = val instanceof Date ? val : new Date(val);
      if (isNaN(date.getTime())) return typeof val === 'string' ? val : '-';
      const day = date.getDate();
      const monthIdx = date.getMonth();
      const year = date.getFullYear();
      const months = isMalayLanguage(lang) ? MALAY_MONTHS_LONG : ENGLISH_MONTHS_LONG;
      return `${day} ${months[monthIdx]} ${year}`;
   } catch {
      return typeof val === 'string' ? val : '-';
   }
};

/** Explicit helper to format date specifically in Bahasa Melayu (e.g. 15 Mac 2026). */
export const formatDateBm = (val?: string | null | Date): string => {
   return formatDate(val, 'ms');
};

/** Format an ISO datetime string or Date as a human-readable date + time, automatically localized to BM or EN. */
export const formatDatetime = (val?: string | null | Date, lang?: string): string => {
   if (!val) return '-';
   try {
      const date = val instanceof Date ? val : new Date(val);
      if (isNaN(date.getTime())) return typeof val === 'string' ? val : '-';
      const pad = (n: number) => n.toString().padStart(2, '0');
      const datePart = formatDate(date, lang);
      const hours = date.getHours();
      const minutes = pad(date.getMinutes());
      const hour12 = hours % 12 === 0 ? 12 : hours % 12;
      const ampm = hours < 12 ? 'AM' : 'PM';
      return `${datePart}, ${pad(hour12)}:${minutes} ${ampm}`;
   } catch {
      return typeof val === 'string' ? val : '-';
   }
};

/** Explicit helper to format datetime specifically in Bahasa Melayu. */
export const formatDatetimeBm = (val?: string | null | Date): string => {
   return formatDatetime(val, 'ms');
};

/** Format time part only (hh:mm AM/PM). */
export const formatTime = (val?: string | null | Date): string => {
   if (!val) return '';
   try {
      const date = val instanceof Date ? val : new Date(val);
      if (isNaN(date.getTime())) return '';
      const pad = (n: number) => n.toString().padStart(2, '0');
      const hours = date.getHours();
      const minutes = pad(date.getMinutes());
      const hour12 = hours % 12 === 0 ? 12 : hours % 12;
      const ampm = hours < 12 ? 'AM' : 'PM';
      return `${pad(hour12)}:${minutes} ${ampm}`;
   } catch {
      return '';
   }
};

/** Convert an ISO string to the value expected by a <input type="datetime-local"> element. */
export const toDatetimeLocal = (isoString?: string | null): string => {
   if (!isoString) return '';
   const date = new Date(isoString);
   if (isNaN(date.getTime())) return '';
   const pad = (n: number) => n.toString().padStart(2, '0');
   return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Filter an array of records by a date field within an optional [fromDate, toDate] range.
 * @param items     Array of records to filter.
 * @param getDate   Function that extracts the date string from a record (may return null/undefined).
 * @param fromDate  ISO date string for the start of the range (inclusive), or ''.
 * @param toDate    ISO date string for the end of the range (inclusive), or ''.
 */
export function filterByDateRange<T>(
   items: T[],
   getDate: (item: T) => string | null | undefined,
   fromDate: string,
   toDate: string
): T[] {
   return items.filter((item) => {
      const raw = getDate(item);
      if (!raw) return true;
      const itemDate = new Date(raw);
      if (isNaN(itemDate.getTime())) return true;
      const itemTime = itemDate.getTime();

      if (fromDate) {
         const from = new Date(fromDate);
         from.setHours(0, 0, 0, 0);
         if (itemTime < from.getTime()) return false;
      }

      if (toDate) {
         const to = new Date(toDate);
         to.setHours(23, 59, 59, 999);
         if (itemTime > to.getTime()) return false;
      }

      return true;
   });
}

/**
 * Trigger a browser CSV download.
 * @param filename  File name without extension.
 * @param headers   Column header labels.
 * @param rows      2-D array of cell values (strings).
 */
export const downloadCsv = (filename: string, headers: string[], rows: string[][]): void => {
   const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((row) => row.map((val) => `"${val ?? ''}"`).join(','))].join(
         '\n'
      );

   const encodedUri = encodeURI(csvContent);
   const link = document.createElement('a');
   link.setAttribute('href', encodedUri);
   link.setAttribute('download', `${filename}.csv`);
   document.body.appendChild(link);
   link.click();
   document.body.removeChild(link);
};
