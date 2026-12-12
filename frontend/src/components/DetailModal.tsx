import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { LucideIcon } from 'lucide-react';
import { useModalDismiss } from '../hooks/useModalDismiss';

type DetailModalProps = {
   open: boolean;
   icon: LucideIcon;
   title: ReactNode;
   /** Shown beside the title, e.g. a status badge. */
   titleExtra?: ReactNode;
   /** A bar pinned under the header, e.g. attempt tabs. */
   toolbar?: ReactNode;
   /** Panel width: '7xl' for wide tables and reports, '3xl' for a short summary. */
   size?: '3xl' | '7xl';
   /** Extra footer buttons, shown before Close. */
   actions?: ReactNode;
   onClose: () => void;
   /** The body; DetailModal scrolls it and adds the padding. */
   children: ReactNode;
};

const SIZE_CLASS = { '3xl': 'max-w-3xl', '7xl': 'max-w-7xl' } as const;

/**
 * Read-only popup: header with icon and title, a scrolling body, and a Close footer.
 * Escape, Close or a click outside closes it. It is rendered in place (not in a portal), so a
 * popup opened from inside it and rendered after it is the topmost one for Escape.
 */
export default function DetailModal({
   open,
   icon: Icon,
   title,
   titleExtra,
   toolbar,
   size = '7xl',
   actions,
   onClose,
   children,
}: DetailModalProps) {
   const { t } = useTranslation();
   const { layerProps } = useModalDismiss({ open, onClose });

   if (!open) return null;

   return (
      <div
         {...layerProps}
         className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      >
         <div
            role="dialog"
            aria-modal="true"
            className={`w-full ${SIZE_CLASS[size]} max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-xl overflow-hidden border border-light-gray animate-modal-in`}
         >
            <div className="p-5 border-b border-light-gray bg-field flex items-center gap-2.5 shrink-0">
               <div className="h-7 w-7 rounded-lg bg-primary text-white flex items-center justify-center shadow-xs shrink-0">
                  <Icon size={15} />
               </div>
               <h2 className="text-xl font-bold text-primary">{title}</h2>
               {titleExtra}
            </div>

            {toolbar}

            <div className="flex-1 overflow-y-auto p-5 space-y-4 thin-scrollbar">{children}</div>

            <div className="p-5 border-t border-light-gray bg-field flex flex-wrap items-center justify-end gap-2.5 shrink-0">
               {actions}
               <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-primary hover:bg-selected text-white text-sm font-bold rounded-lg transition cursor-pointer shadow-xs active:scale-95"
               >
                  {t('common.close')}
               </button>
            </div>
         </div>
      </div>
   );
}
