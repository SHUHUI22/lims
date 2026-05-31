import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type ExportCsvButtonProps = {
   onClick: () => void;
   disabled?: boolean;
};

export default function ExportCsvButton({ onClick, disabled = false }: ExportCsvButtonProps) {
   const { t } = useTranslation();

   return (
      <button
         type="button"
         onClick={onClick}
         disabled={disabled}
         className="inline-flex items-center gap-1.5 rounded-xl border border-light-gray bg-white px-4 py-2 text-sm font-semibold text-secondary shadow-sm hover:bg-field active:scale-95 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
         <Download size={14} />
         {t('export_csv')}
      </button>
   );
}
