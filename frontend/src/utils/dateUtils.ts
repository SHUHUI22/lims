/**
 * Shared date/export utilities used across equipment history tab components.
 */

/** Format an ISO date string as a human-readable date (en-MY locale). */
export const formatDate = (val?: string | null): string => {
   if (!val) return '-';
   try {
      const date = new Date(val);
      if (isNaN(date.getTime())) return val;
      return date.toLocaleDateString('en-MY', {
         year: 'numeric',
         month: 'long',
         day: 'numeric',
      });
   } catch {
      return val;
   }
};

/** Format an ISO datetime string as a human-readable date + time (en-MY locale). */
export const formatDatetime = (val?: string | null): string => {
   if (!val) return '-';
   try {
      const date = new Date(val);
      if (isNaN(date.getTime())) return val;
      const pad = (n: number) => n.toString().padStart(2, '0');
      const datePart = date.toLocaleDateString('en-MY', {
         year: 'numeric',
         month: 'long',
         day: 'numeric',
      });
      const hours = date.getHours();
      const minutes = pad(date.getMinutes());
      const hour12 = hours % 12 === 0 ? 12 : hours % 12;
      const ampm = hours < 12 ? 'AM' : 'PM';
      return `${datePart}, ${pad(hour12)}:${minutes} ${ampm}`;
   } catch {
      return val;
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
