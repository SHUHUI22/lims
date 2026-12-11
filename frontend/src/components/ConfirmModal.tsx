import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';

type ConfirmModalProps = {
   open: boolean;
   title?: React.ReactNode;
   message?: React.ReactNode;
   confirmLabel?: string;
   cancelLabel?: string;
   loading?: boolean;
   /** 'danger' is for deletes: title and button default to "Confirm Delete" / "Delete". */
   variant?: 'primary' | 'danger' | 'warning';
   /** 'wide' for a message with side-by-side details, e.g. a summary of figures. */
   size?: 'default' | 'wide';
   onConfirm: () => void;
   onCancel: () => void;
};

export default function ConfirmModal({
   open,
   title,
   message,
   confirmLabel,
   cancelLabel,
   loading = false,
   variant = 'warning',
   size = 'default',
   onConfirm,
   onCancel,
}: ConfirmModalProps) {
   const { t } = useTranslation();
   if (!open) return null;

   const isDelete = variant === 'danger';
   const titleText = title || t(isDelete ? 'common.confirm_delete' : 'common.confirm');
   const confirmText = confirmLabel || t(isDelete ? 'common.delete' : 'common.confirm');

   const iconColorClass =
      variant === 'danger'
         ? 'bg-light-red text-red'
         : variant === 'primary'
            ? 'bg-primary/10 text-primary'
            : 'bg-light-yellow text-yellow';

   const confirmBtnClass =
      variant === 'danger'
         ? 'bg-red hover:bg-[#b02222] text-white'
         : 'bg-primary text-white hover:bg-selected';

   return createPortal(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
         <div className={`w-full ${size === 'wide' ? 'max-w-xl' : 'max-w-md'} max-h-[90vh] bg-white rounded-2xl p-6 shadow-2xl relative text-center flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200`}>
            <div className={`h-16 w-16 shrink-0 ${iconColorClass} rounded-full flex items-center justify-center`}>
               <AlertCircle size={36} />
            </div>

            <h3 className="text-xl font-bold text-primary">
               {titleText}
            </h3>

            {/* Scrolls when taller than the screen, so the buttons stay visible */}
            {message && (
               <div className="w-full min-h-0 overflow-y-auto text-sm text-secondary font-medium px-2">
                  {message}
               </div>
            )}

            <div className="flex gap-3 w-full mt-2 shrink-0">
               <button
                  type="button"
                  onClick={onCancel}
                  disabled={loading}
                  className="flex-1 py-2.5 bg-secondary text-white hover:bg-gray-500 font-bold rounded-xl text-sm cursor-pointer transition active:scale-95 disabled:opacity-50"
               >
                  {cancelLabel || t('common.cancel')}
               </button>
               <button
                  type="button"
                  onClick={onConfirm}
                  disabled={loading}
                  className={`flex-1 py-2.5 ${confirmBtnClass} font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer text-sm disabled:opacity-50`}
               >
                  {loading ? `${confirmText}...` : confirmText}
               </button>
            </div>
         </div>
      </div>,
      document.body
   );
}
