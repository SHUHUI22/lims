import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';
import { errorTextToString, type ErrorText } from '../utils/apiMessage';

type LoadErrorProps = {
   /** A translated string, or an ErrorText (from getApiErrorText) translated here so it follows language changes. */
   message: string | ErrorText;
   /** Shows a "Try Again" button that calls this. */
   onRetry?: () => void;
   /** Extra actions under the message, e.g. a "Back to list" button. */
   children?: ReactNode;
   /** Without the white card, for use inside a modal or an existing card. */
   bare?: boolean;
   className?: string;
};

/** Shown in place of a page, list or large section that failed to load. */
export default function LoadError({ message, onRetry, children, bare = false, className = '' }: LoadErrorProps) {
   const { t } = useTranslation();
   const frame = bare ? 'py-12' : 'min-h-[360px] rounded-2xl border border-light-gray bg-white p-8 shadow-sm';

   return (
      <div
         role="alert"
         className={`flex flex-col items-center justify-center gap-4 text-center ${frame} ${className}`}
      >
         <AlertCircle size={48} className="text-red" />
         <p className="max-w-2xl text-lg font-semibold text-red">{errorTextToString(t, message)}</p>
         {(onRetry || children) && (
            <div className="flex flex-wrap items-center justify-center gap-3">
               {onRetry && (
                  <button
                     type="button"
                     onClick={onRetry}
                     className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-selected active:scale-95"
                  >
                     {t('common.try_again')}
                  </button>
               )}
               {children}
            </div>
         )}
      </div>
   );
}
