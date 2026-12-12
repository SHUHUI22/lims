import type { FormEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useModalDismiss } from '../hooks/useModalDismiss';

type FormModalProps = {
   open: boolean;
   title: ReactNode;
   /** Short line under the title. */
   subtitle?: ReactNode;
   /** Panel width: 'lg' for short forms, 'xl' and '2xl' for wider ones. */
   size?: 'lg' | 'xl' | '2xl';
   /** Translated label of the submit button, e.g. "Save Changes". */
   submitLabel: string;
   /** 'danger' for a red submit button, e.g. Reject. */
   variant?: 'primary' | 'danger';
   /** While true the buttons are disabled and the modal cannot be closed. */
   loading?: boolean;
   /** Disables only the submit button, e.g. until a required choice is made. */
   submitDisabled?: boolean;
   /** Extra classes for the panel, e.g. a minimum height. */
   className?: string;
   /** Called on submit; the browser's own submit is already prevented. */
   onSubmit: (e: FormEvent<HTMLFormElement>) => void;
   onClose: () => void;
   children: ReactNode;
};

const SIZE_CLASS = { lg: 'max-w-lg', xl: 'max-w-xl', '2xl': 'max-w-2xl' } as const;

/**
 * Add / edit form in a modal: header, scrolling body and Cancel / Submit footer.
 * Escape and Cancel close it; a click outside closes it only while nothing has been typed,
 * so a stray click does not lose the input. Nothing closes it while it is saving.
 */
export default function FormModal({
   open,
   title,
   subtitle,
   size = 'lg',
   submitLabel,
   variant = 'primary',
   loading = false,
   submitDisabled = false,
   className = '',
   onSubmit,
   onClose,
   children,
}: FormModalProps) {
   const { t } = useTranslation();
   const { layerProps, markDirty } = useModalDismiss({ open, busy: loading, onClose });

   if (!open) return null;

   const submitClass =
      variant === 'danger' ? 'bg-red hover:bg-red-max' : 'bg-primary hover:bg-selected';

   return createPortal(
      <div
         {...layerProps}
         className="fixed inset-0 z-[100] flex items-center justify-center bg-primary/40 backdrop-blur-xs p-4"
      >
         <div
            role="dialog"
            aria-modal="true"
            className={`bg-white rounded-2xl w-full ${SIZE_CLASS[size]} shadow-xl overflow-hidden border border-light-gray flex flex-col relative animate-modal-in max-h-[90vh] ${className}`}
         >
            <div className="p-5 border-b border-light-gray bg-field shrink-0">
               <h2 className="text-xl font-bold text-primary">{title}</h2>
               {subtitle && <p className="text-xs text-secondary mt-1">{subtitle}</p>}
            </div>

            <form
               onSubmit={(e) => {
                  e.preventDefault();
                  onSubmit(e);
               }}
               onInput={markDirty}
               className="flex flex-col flex-1 min-h-0"
            >
               <div className="p-5 space-y-4 overflow-y-auto flex-1 thin-scrollbar">{children}</div>

               <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
                  <button
                     type="button"
                     onClick={onClose}
                     disabled={loading}
                     className="px-4 py-2 bg-secondary text-white hover:bg-gray-500 text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
                  >
                     {t('common.cancel')}
                  </button>
                  <button
                     type="submit"
                     disabled={loading || submitDisabled}
                     className={`px-4 py-2 ${submitClass} text-white text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                     {submitLabel}
                     {loading && '...'}
                  </button>
               </div>
            </form>
         </div>
      </div>,
      document.body
   );
}
