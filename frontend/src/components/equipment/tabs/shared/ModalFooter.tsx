import { useTranslation } from 'react-i18next';

type ModalFooterProps = {
   onCancel: () => void;
   submitLabel?: string;
   loading?: boolean;
};

export default function ModalFooter({ onCancel, submitLabel = 'save_changes', loading = false }: ModalFooterProps) {
   const { t } = useTranslation();

   return (
      <div className="flex justify-end items-center gap-3 p-5 border-t border-light-gray shrink-0 bg-field">
         <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 disabled:opacity-50"
         >
            {t('cancel', 'Cancel')}
         </button>
         <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-primary text-white hover:bg-selected text-sm font-bold rounded-lg cursor-pointer transition active:scale-95 shadow-xs disabled:opacity-50"
         >
            {loading ? t('saving', 'Saving...') : (() => {
               const translated = t(submitLabel);
               return translated === submitLabel ? (submitLabel === 'save_changes' ? 'Save Changes' : submitLabel === 'save' ? 'Save' : submitLabel) : translated;
            })()}
         </button>
      </div>
   );
}
