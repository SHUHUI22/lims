import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Check } from 'lucide-react';

interface CopyableIdProps {
   id: string | null | undefined;
   length?: number;
   className?: string;
   showCopyButton?: boolean;
}

export const CopyableId: React.FC<CopyableIdProps> = ({
   id,
   length = 8,
   className = '',
   showCopyButton = true,
}) => {
   const { t } = useTranslation();
   const [copied, setCopied] = useState(false);

   if (!id) {
      return <span className="text-secondary">-</span>;
   }

   const displayText =
      id.length > length ? `${id.slice(0, length)}...` : id;

   const handleCopy = (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => {
         setCopied(false);
      }, 1500);
   };

   return (
      <div
         className={`inline-flex items-center gap-1.5 group font-mono text-xs font-semibold text-primary ${className}`}
         onCopy={(e) => {
            e.clipboardData.setData('text/plain', id);
            e.preventDefault();
         }}
      >
         <span
            className="cursor-pointer hover:text-indigo transition-colors"
            title={t('reports.common.click_to_copy', { id })}
            onClick={handleCopy}
         >
            {displayText}
         </span>
         {showCopyButton && (
            <button
               type="button"
               onClick={handleCopy}
               className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-slate-100 rounded text-secondary hover:text-primary transition-all cursor-pointer"
               title={t('reports.common.copy_full_id')}
               aria-label={t('reports.common.copy_full_id')}
            >
               {copied ? (
                  <Check size={12} className="text-teal" />
               ) : (
                  <Copy size={12} />
               )}
            </button>
         )}
      </div>
   );
};

export default CopyableId;

