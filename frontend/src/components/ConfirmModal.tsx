import React from 'react';

type ConfirmModalProps = {
   open: boolean;
   title?: string;
   message?: React.ReactNode;
   confirmLabel?: string;
   cancelLabel?: string;
   loading?: boolean;
   onCancel: () => void;
   onConfirm: () => void;
};

export default function ConfirmModal({
   open,
   title = 'Confirm',
   message,
   confirmLabel = 'Confirm',
   cancelLabel = 'Cancel',
   loading = false,
   onCancel,
   onConfirm,
}: ConfirmModalProps) {
   if (!open) return null;

   return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 px-4">
         <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4">
               <h3 className="text-lg font-semibold text-primary">{title}</h3>
            </div>

            {message && <div className="mb-6">{message}</div>}

            <div className="flex justify-end gap-3">
               <button
                  type="button"
                  onClick={onCancel}
                  disabled={loading}
                  className="rounded-xl bg-red border border-light-gray px-4 py-3 text-sm text-white font-medium transition hover:bg-red-max active:scale-95 cursor-pointer"
               >
                  {cancelLabel}
               </button>

               <button
                  type="button"
                  onClick={onConfirm}
                  disabled={loading}
                  className="rounded-xl bg-primary px-4 py-3 text-sm font-medium text-white transition hover:bg-selected active:scale-95 cursor-pointer"
               >
                  {loading ? `${confirmLabel}...` : confirmLabel}
               </button>
            </div>
         </div>
      </div>
   );
}
