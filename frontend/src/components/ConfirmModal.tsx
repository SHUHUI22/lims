import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';

type ConfirmModalProps = {
   open: boolean;
   title?: React.ReactNode;
   message?: React.ReactNode;
   confirmLabel?: string;
   cancelLabel?: string;
   loading?: boolean;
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
   onConfirm,
   onCancel,
}: ConfirmModalProps) {
   const { t } = useTranslation();
   if (!open) return null;

   return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
         <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl relative text-center flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="h-16 w-16 bg-light-yellow text-yellow rounded-full flex items-center justify-center">
               <AlertCircle size={36} />
            </div>

            <h3 className="text-xl font-bold text-primary">
               {title || t('confirm')}
            </h3>
            
            {message && (
               <div className="text-sm text-secondary font-medium px-2">
                  {message}
               </div>
            )}

            <div className="flex gap-3 w-full mt-2">
               <button
                  type="button"
                  onClick={onCancel}
                  disabled={loading}
                  className="flex-1 py-2.5 border border-light-gray text-secondary hover:text-primary hover:bg-light-gray font-bold rounded-xl text-sm cursor-pointer transition active:scale-95 disabled:opacity-50"
               >
                  {cancelLabel || t('close')}
               </button>
               <button
                  type="button"
                  onClick={onConfirm}
                  disabled={loading}
                  className="flex-1 py-2.5 bg-primary text-white hover:bg-selected font-bold rounded-xl shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer text-sm disabled:opacity-50"
               >
                  {loading ? `${confirmLabel || t('confirm')}...` : (confirmLabel || t('confirm'))}
               </button>
            </div>
         </div>
      </div>
   );
}
