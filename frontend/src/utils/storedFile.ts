export type StoredFile = {
   file_url: string;
   original_name: string;
};

// a file name taken from the end of a URL; a malformed %-sequence is left as it is
const nameFromUrl = (url: string, fallbackName: string) => {
   const last = url.split('/').pop() || fallbackName;
   try {
      return decodeURIComponent(last);
   } catch {
      return last;
   }
};

const fromValue = (value: unknown, fallbackName: string): StoredFile | null => {
   if (typeof value === 'string') {
      const url = value.trim();
      return url ? { file_url: url, original_name: nameFromUrl(url, fallbackName) } : null;
   }
   if (value && typeof value === 'object') {
      const item = value as { file_url?: string; url?: string; original_name?: string; name?: string };
      const url = item.file_url || item.url;
      if (!url) return null;
      return { file_url: url, original_name: item.original_name || item.name || nameFromUrl(url, fallbackName) };
   }
   return null;
};

// Stored file references come as a JSON string ({ file_url, original_name } or an array of them),
// an object already parsed, or a plain URL. Returns every file found.
export const parseStoredFiles = (raw: unknown, fallbackName: string): StoredFile[] => {
   let value = raw;
   if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
         try {
            value = JSON.parse(trimmed);
         } catch {
            // not JSON after all: treat it as a plain URL
         }
      }
   }
   const items = Array.isArray(value) ? value : [value];
   return items.map((item) => fromValue(item, fallbackName)).filter((item): item is StoredFile => item !== null);
};

// The first (or only) file of a stored reference, or null when there is none
export const parseStoredFile = (raw: unknown, fallbackName: string): StoredFile | null =>
   parseStoredFiles(raw, fallbackName)[0] ?? null;
