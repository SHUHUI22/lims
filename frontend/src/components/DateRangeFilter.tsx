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
      <div className="relative flex items-center gap-2 rounded-xl border border-light-gray bg-white px-3 py-2 text-xs font-semibold text-secondary shadow-2xs">
         <input
            type="date"
            value={fromDate}
            onChange={(e) => onFromChange(e.target.value)}
            aria-label={t('common.start_date')}
            className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110 text-xs font-semibold"
         />
         <span className="text-secondary font-bold">-</span>
         <input
            type="date"
            value={toDate}
            onChange={(e) => onToChange(e.target.value)}
            aria-label={t('common.end_date')}
            className="bg-transparent outline-none text-primary focus:text-primary transition cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110 text-xs font-semibold"
         />
         {(fromDate || toDate) && (
            <button
               type="button"
               onClick={onClear}
               className="ml-1 font-bold text-red hover:text-red-max cursor-pointer text-xs shrink-0"
            >
               {t('common.clear', 'Clear')}
            </button>
         )}
      </div>
   );
}
