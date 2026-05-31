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
            className="rounded-xl border border-light-gray bg-red px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-max active:scale-95 cursor-pointer"
         >
            {t('cancel')}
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
