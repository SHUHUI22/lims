import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Paperclip, X } from 'lucide-react';

type FileRowProps = {
   /** File name shown in the row. */
   name: string;
   /** A file picked on this device: the name and the ↗ button open it in a new tab. */
   file?: File | null;
   /** A saved file's link, used when there is no picked file. */
   href?: string;
   /** Replaces opening in a new tab when the name is clicked, e.g. an image preview. */
   onOpen?: () => void;
   /** Shows the ↗ "open in new tab" button; on by default when there is something to open. */
   showOpenButton?: boolean;
   /** Replaces the paperclip, e.g. an image thumbnail. */
   leading?: ReactNode;
   /** Adds a remove (×) button. */
   onRemove?: () => void;
};

const openInNewTab = (file: File | null | undefined, href: string | undefined) => {
   if (file) {
      const url = URL.createObjectURL(file);
      window.open(url, '_blank');
      // The new tab has loaded it by then; free the memory
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
   } else if (href) {
      window.open(href, '_blank', 'noreferrer');
   }
};

/** A picked or saved file: icon, name and its actions. */
export default function FileRow({
   name,
   file,
   href,
   onOpen,
   showOpenButton = true,
   leading,
   onRemove,
}: FileRowProps) {
   const { t } = useTranslation();
   const canOpenInNewTab = Boolean(file || href);
   const handleNameClick = onOpen ?? (canOpenInNewTab ? () => openInNewTab(file, href) : undefined);

   return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-field/60 hover:bg-white hover:border-primary/40 px-3 py-2.5 text-xs text-primary transition shadow-2xs">
         <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            {leading ?? <Paperclip size={13} className="shrink-0 text-primary" />}
            {handleNameClick ? (
               <button
                  type="button"
                  onClick={handleNameClick}
                  className="font-medium truncate hover:underline hover:text-selected text-xs text-left block min-w-0 flex-1 cursor-pointer text-primary"
                  title={name}
               >
                  {name}
               </button>
            ) : (
               <span className="font-medium truncate text-xs text-primary min-w-0 flex-1" title={name}>
                  {name}
               </span>
            )}
         </div>
         <div className="flex items-center gap-1 shrink-0">
            {showOpenButton && canOpenInNewTab && (
               <button
                  type="button"
                  onClick={() => openInNewTab(file, href)}
                  className="text-secondary/70 hover:text-primary transition p-1 rounded hover:bg-light-gray/60 cursor-pointer"
                  title={t('common.open_file_new_tab')}
               >
                  <ExternalLink size={13} />
               </button>
            )}
            {onRemove && (
               <button
                  type="button"
                  onClick={onRemove}
                  className="text-secondary/70 hover:text-red transition p-1 rounded hover:bg-light-red/30 cursor-pointer ml-1"
                  title={t('common.remove_file')}
               >
                  <X size={13} />
               </button>
            )}
         </div>
      </div>
   );
}
