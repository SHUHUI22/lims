import { useTranslation } from 'react-i18next';

type DateRangeFilterProps = {
   fromDate: string;
   toDate: string;
   onFromChange: (value: string) => void;
   onToChange: (value: string) => void;
   onClear: () => void;
};

export default function DateRangeFilter({
   fromDate,
   toDate,
   onFromChange,
   onToChange,
   onClear,
}: DateRangeFilterProps) {
   const { t } = useTranslation();

   return (
      <div className="flex items-center gap-2 rounded-xl border border-light-gray bg-white px-3 py-1.5 text-sm text-secondary shadow-sm">
         <input
            type="date"
            value={fromDate}
            onChange={(e) => onFromChange(e.target.value)}
            className="bg-transparent outline-none cursor-pointer"
         />
         <span className="text-secondary">-</span>
         <input
            type="date"
            value={toDate}
            onChange={(e) => onToChange(e.target.value)}
            className="bg-transparent outline-none cursor-pointer"
         />
         {(fromDate || toDate) && (
            <button
               type="button"
               onClick={onClear}
               className="ml-2 font-bold text-red hover:text-red-max cursor-pointer"
            >
               {t('clear')}
            </button>
         )}
      </div>
   );
}
