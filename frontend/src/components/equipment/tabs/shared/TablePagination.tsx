import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type TablePaginationProps = {
   page: number;
   pageSize: number;
   total: number;
   onPrev?: () => void;
   onNext?: () => void;
   onPageChange?: (page: number) => void;
   className?: string;
};

function getPageNumbers(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
   if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
   }

   if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, 'ellipsis', totalPages];
   }

   if (currentPage >= totalPages - 3) {
      return [1, 'ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
   }

   return [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages];
}

export default function TablePagination({
   page,
   pageSize,
   total,
   onPrev,
   onNext,
   onPageChange,
   className = '',
}: TablePaginationProps) {
   const { t } = useTranslation();

   const totalPages = Math.ceil(total / pageSize);
   if (totalPages <= 1) return null;

   const from = (page - 1) * pageSize + 1;
   const to = Math.min(page * pageSize, total);

   const handlePrev = () => {
      if (page > 1) {
         if (onPageChange) onPageChange(page - 1);
         else onPrev?.();
      }
   };

   const handleNext = () => {
      if (page < totalPages) {
         if (onPageChange) onPageChange(page + 1);
         else onNext?.();
      }
   };

   const handlePageClick = (p: number) => {
      if (p === page) return;
      if (onPageChange) {
         onPageChange(p);
      } else if (p === page - 1) {
         onPrev?.();
      } else if (p === page + 1) {
         onNext?.();
      }
   };

   const pageNumbers = getPageNumbers(page, totalPages);

   return (
      <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-secondary ${className}`}>
         <div>
            {t('common.showing_pagination', {
               start: from,
               end: to,
               total,
            })}
         </div>

         <div className="flex items-center gap-1.5">
            <button
               type="button"
               onClick={handlePrev}
               disabled={page === 1}
               aria-label={t('common.previous')}
               title={t('common.previous')}
               className="h-7 w-7 rounded-lg border border-light-gray bg-white text-xs font-semibold text-primary hover:bg-light-gray transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center"
            >
               <ChevronLeft size={16} />
            </button>

            {pageNumbers.map((item, idx) => {
               if (item === 'ellipsis') {
                  return (
                     <span key={`ellipsis-${idx}`} className="px-1 text-xs text-secondary/60 select-none">
                        ...
                     </span>
                  );
               }

               const isActive = item === page;
               return (
                  <button
                     key={item}
                     type="button"
                     onClick={() => handlePageClick(item)}
                     aria-current={isActive ? 'page' : undefined}
                     className={`h-7 min-w-[28px] px-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center ${
                        isActive
                           ? 'bg-primary text-white shadow-xs'
                           : 'bg-white border border-light-gray text-primary hover:bg-light-gray'
                     }`}
                  >
                     {item}
                  </button>
               );
            })}

            <button
               type="button"
               onClick={handleNext}
               disabled={page >= totalPages}
               aria-label={t('common.next')}
               title={t('common.next')}
               className="h-7 w-7 rounded-lg border border-light-gray bg-white text-xs font-semibold text-primary hover:bg-light-gray transition disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center"
            >
               <ChevronRight size={16} />
            </button>
         </div>
      </div>
   );
}
