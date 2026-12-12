import { useTranslation } from 'react-i18next';

type LoadingStateProps = {
   /** Without the white card, for use inside a modal or an existing card. */
   bare?: boolean;
   className?: string;
};

/** Shown in place of a page, list or large section while it loads. Same frame as LoadError, so the swap does not jump. */
export default function LoadingState({ bare = false, className = '' }: LoadingStateProps) {
   const { t } = useTranslation();
   const frame = bare ? 'py-12' : 'min-h-[360px] rounded-2xl border border-light-gray bg-white p-8 shadow-sm';

   return (
      <div
         role="status"
         className={`flex flex-col items-center justify-center gap-3 text-center ${frame} ${className}`}
      >
         <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
         <p className="text-sm font-medium text-secondary">{t('common.loading')}</p>
      </div>
   );
}
