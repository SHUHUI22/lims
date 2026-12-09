import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';
import { errorTextToString, type ErrorText } from '../utils/apiMessage';

type InlineErrorProps = {
   /** A translated string, or an ErrorText (from getApiErrorText) translated here so it follows language changes. */
   message: string | ErrorText;
   /** Shows a "Try Again" link that calls this. */
   onRetry?: () => void;
   className?: string;
};

/** A compact error bar for a tab, small section or form. */
export default function InlineError({ message, onRetry, className = '' }: InlineErrorProps) {
   const { t } = useTranslation();

   return (
      <div
         role="alert"
         className={`flex items-center gap-2 rounded-xl border border-red/20 bg-red/10 p-3 text-sm font-semibold text-red ${className}`}
      >
         <AlertCircle size={18} className="shrink-0" />
         <span className="flex-1">{errorTextToString(t, message)}</span>
         {onRetry && (
            <button
               type="button"
               onClick={onRetry}
               className="shrink-0 cursor-pointer underline underline-offset-2 hover:text-red-max"
            >
               {t('common.try_again')}
            </button>
         )}
      </div>
   );
}
