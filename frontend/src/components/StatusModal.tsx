import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle, AlertCircle } from 'lucide-react';

type StatusModalProps = {
   open: boolean;
   type: 'success' | 'error';
   title?: string;
   message: React.ReactNode;
   buttonLabel?: string;
   onClose: () => void;
};

export default function StatusModal({
   open,
   type,
   title,
   message,
   buttonLabel,
   onClose,
}: StatusModalProps) {
   const { t } = useTranslation();
   if (!open) return null;

   return createPortal(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
         <div className="w-full max-w-md bg-white rounded-2xl p-6 shadow-2xl relative text-center flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-200">
            {type === 'success' ? (
               <div className="h-16 w-16 bg-light-green text-green rounded-full flex items-center justify-center">
                  <CheckCircle size={36} />
               </div>
            ) : (
               <div className="h-16 w-16 bg-light-red text-red rounded-full flex items-center justify-center">
                  <AlertCircle size={36} />
               </div>
            )}

            <h3 className="text-xl font-bold text-primary">
               {title}
            </h3>
            
            <div className="text-sm text-secondary font-medium">
               {message}
            </div>

            <button
               type="button"
               onClick={onClose}
               className="mt-2 w-full py-2.5 bg-primary text-white font-bold rounded-xl shadow-md hover:bg-selected hover:shadow-lg transition active:scale-95 cursor-pointer text-sm"
            >
               {buttonLabel || (type === 'success' ? t('common.ok') : t('common.close'))}
            </button>
         </div>
      </div>,
      document.body
   );
}
