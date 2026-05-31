import { useTranslation } from 'react-i18next';

type TablePaginationProps = {
   page: number;
   pageSize: number;
   total: number;
   onPrev: () => void;
   onNext: () => void;
};

export default function TablePagination({
   page,
   pageSize,
   total,
   onPrev,
   onNext,
}: TablePaginationProps) {
   const { t } = useTranslation();

   if (total <= pageSize) return null;

   const from = (page - 1) * pageSize + 1;
   const to = Math.min(page * pageSize, total);

   return (
      <div className="mt-4 flex justify-end">
         <div className="flex items-center gap-4 text-sm text-secondary">
            <div>{`Showing ${from} - ${to} of ${total}`}</div>
            <div className="flex items-center gap-2">
               <button
                  type="button"
                  onClick={onPrev}
                  disabled={page === 1}
                  className="bg-primary rounded-lg px-3 py-1 text-sm text-white border cursor-pointer hover:bg-selected active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary disabled:active:scale-100"
               >
                  {t('previous')}
               </button>
               <button
                  type="button"
                  onClick={onNext}
                  disabled={page * pageSize >= total}
                  className="bg-primary rounded-lg px-3 py-1 text-sm text-white border cursor-pointer hover:bg-selected active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary disabled:active:scale-100"
               >
                  {t('next')}
               </button>
            </div>
         </div>
      </div>
   );
}
