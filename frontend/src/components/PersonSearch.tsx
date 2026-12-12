import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { SEARCH_INPUT_CLASS } from '../utils/formStyles';
import InlineError from './InlineError';
import type { ErrorText } from '../utils/apiMessage';

export type PersonOption<T> = {
   key: string;
   name: string;
   /** Second line, e.g. "Faculty • Department". */
   details?: string;
   email: string;
   /** Shown greyed out and cannot be picked, e.g. already assigned. */
   disabled?: boolean;
   data: T;
};

type PersonSearchProps<T> = {
   query: string;
   onQueryChange: (query: string) => void;
   open: boolean;
   onOpenChange: (open: boolean) => void;
   options: PersonOption<T>[];
   onSelect: (person: T) => void;
   placeholder: string;
   /** Shown in the list when there are no options. */
   emptyText: string;
   /** Right-hand hint on hover, e.g. "Assign"; defaults to "Select". */
   actionLabel?: string;
   /** Right-hand text on a disabled option, e.g. "Assigned". */
   disabledLabel?: string;
   /** While true the list shows "Searching...". */
   loading?: boolean;
   /** A failed load: shown under the box with a retry, and the list stays closed. */
   error?: string | ErrorText | null;
   onRetry?: () => void;
   /** Called by the clear button after the query is emptied. */
   onClear?: () => void;
   inputRef?: RefObject<HTMLInputElement | null>;
   /** Extra classes for the box, e.g. a fixed height. */
   inputClassName?: string;
   /** Rendered inside the box wrapper, e.g. a HiddenRequiredInput. */
   children?: ReactNode;
   /** Rendered between the box and the list, e.g. a filter checkbox. */
   belowInput?: ReactNode;
};

/**
 * Search box with a dropdown list of people to pick from. The page owns the query, the open
 * state and the filtering; this draws the box, the list and closes it on a click outside.
 */
export default function PersonSearch<T>({
   query,
   onQueryChange,
   open,
   onOpenChange,
   options,
   onSelect,
   placeholder,
   emptyText,
   actionLabel,
   disabledLabel,
   loading = false,
   error,
   onRetry,
   onClear,
   inputRef,
   inputClassName = '',
   children,
   belowInput,
}: PersonSearchProps<T>) {
   const { t } = useTranslation();
   const wrapperRef = useRef<HTMLDivElement>(null);
   const ownInputRef = useRef<HTMLInputElement>(null);
   const boxRef = inputRef ?? ownInputRef;

   useEffect(() => {
      if (!open) return;
      const handleMouseDown = (event: MouseEvent) => {
         if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
            onOpenChange(false);
         }
      };
      document.addEventListener('mousedown', handleMouseDown);
      return () => document.removeEventListener('mousedown', handleMouseDown);
   }, [open, onOpenChange]);

   return (
      <div ref={wrapperRef} className="relative">
         <div className="relative">
            <Search
               size={16}
               className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
            />
            <input
               ref={boxRef}
               type="text"
               value={query}
               onChange={(e) => {
                  onQueryChange(e.target.value);
                  onOpenChange(true);
               }}
               onFocus={() => onOpenChange(true)}
               // Enter here only searches; it must not submit the surrounding form
               onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
               }}
               placeholder={placeholder}
               className={`${SEARCH_INPUT_CLASS} ${inputClassName}`}
            />
            {query && (
               <button
                  type="button"
                  onClick={() => {
                     onQueryChange('');
                     onClear?.();
                     boxRef.current?.focus();
                  }}
                  aria-label={t('common.clear')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-secondary hover:text-primary transition cursor-pointer"
               >
                  <X size={14} />
               </button>
            )}
            {children}
         </div>

         {belowInput}

         {error && <InlineError message={error} onRetry={onRetry} className="mt-2" />}

         {open && !error && (
            <div className="absolute z-30 mt-1.5 w-full bg-white rounded-xl border border-light-gray shadow-xl max-h-64 overflow-y-auto divide-y divide-light-gray thin-scrollbar">
               {loading ? (
                  <div className="p-4 text-center text-xs text-secondary font-medium">
                     {t('common.searching')}
                  </div>
               ) : options.length > 0 ? (
                  options.map((option) => (
                     <button
                        key={option.key}
                        type="button"
                        disabled={option.disabled}
                        onClick={() => {
                           onSelect(option.data);
                           onOpenChange(false);
                        }}
                        className={`w-full text-left p-3 transition flex items-center justify-between gap-3 group ${
                           option.disabled
                              ? 'bg-slate-50 opacity-60 cursor-not-allowed'
                              : 'hover:bg-slate-50 cursor-pointer'
                        }`}
                     >
                        <div className="min-w-0 flex-1">
                           <div className="text-sm font-bold text-primary group-hover:text-selected transition-colors break-words leading-snug">
                              {option.name}
                           </div>
                           {option.details && (
                              <div className="text-xs text-secondary mt-0.5 font-medium break-words">
                                 {option.details}
                              </div>
                           )}
                           <div className="text-xs font-mono text-primary/70 mt-0.5 break-all">
                              {option.email}
                           </div>
                        </div>
                        {option.disabled ? (
                           <span className="text-xs font-semibold text-secondary shrink-0">
                              {disabledLabel}
                           </span>
                        ) : (
                           <span className="text-xs font-semibold text-primary group-hover:text-selected opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                              {actionLabel ?? t('common.select')} &rarr;
                           </span>
                        )}
                     </button>
                  ))
               ) : (
                  <div className="p-4 text-center text-xs text-secondary font-medium">{emptyText}</div>
               )}
            </div>
         )}
      </div>
   );
}
