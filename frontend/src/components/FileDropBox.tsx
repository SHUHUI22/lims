import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FileUp } from 'lucide-react';

type FileDropBoxProps = {
   /** Allowed file types, e.g. DOCUMENT_ACCEPT. */
   accept: string;
   /** Called with the picked files; not called when the picker is cancelled. */
   onFiles: (files: File[]) => void;
   multiple?: boolean;
   required?: boolean;
   disabled?: boolean;
   inputRef?: RefObject<HTMLInputElement | null>;
};

/** Dashed "Select or drop file here" box; click it or drop a file on it. */
export default function FileDropBox({
   accept,
   onFiles,
   multiple = false,
   required = false,
   disabled = false,
   inputRef,
}: FileDropBoxProps) {
   const { t } = useTranslation();

   return (
      <div className="relative flex cursor-pointer items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-light-gray bg-slate-50/50 px-4 py-5 transition hover:border-primary group">
         <FileUp
            size={20}
            className="shrink-0 text-secondary transition-colors group-hover:text-primary"
         />
         <span className="truncate text-sm font-semibold text-secondary transition-colors group-hover:text-primary">
            {t('common.select_or_drop_file')}
         </span>
         <input
            ref={inputRef}
            type="file"
            accept={accept}
            multiple={multiple}
            required={required}
            disabled={disabled}
            className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
            onChange={(e) => {
               const files = Array.from(e.target.files ?? []);
               // Empty it so picking the same file again after removing it still fires onChange
               e.target.value = '';
               if (files.length > 0) onFiles(files);
            }}
         />
      </div>
   );
}
