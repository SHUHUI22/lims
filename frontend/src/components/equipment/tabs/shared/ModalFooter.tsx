import { useTranslation } from 'react-i18next';

type ModalFooterProps = {
   onCancel: () => void;
   submitLabel?: string;
};

export default function ModalFooter({ onCancel, submitLabel = 'save_changes' }: ModalFooterProps) {
   const { t } = useTranslation();

   return (
      <div className="flex justify-end gap-3 pt-3 border-t border-light-gray">
         <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-secondary text-white hover:bg-light-gray hover:text-secondary text-sm font-bold rounded-lg cursor-pointer transition active:scale-95"
         >
            {t('close')}
         </button>
         <button
            type="submit"
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-selected active:scale-95 cursor-pointer"
         >
            {(() => {
               const translated = t(submitLabel);
               return translated === submitLabel ? submitLabel : translated;
            })()}
         </button>
      </div>
   );
}
