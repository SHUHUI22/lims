import type { ReactNode } from 'react';
import { ArrowRight, type LucideIcon } from 'lucide-react';

type Props = {
   icon: LucideIcon;
   title: string;
   message: string;
   /** Summary rows shown in the grey box, e.g. laboratory and submitted time. */
   rows: { label: string; value: ReactNode }[];
   actionLabel: string;
   onAction: () => void;
};

/** Success popup after a STAR stage is submitted (Safety Compliance, Self-Audit, Audit Verification). */
export default function StarSubmittedModal({ icon: Icon, title, message, rows, actionLabel, onAction }: Props) {
   return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-dropdown-fade-in">
         <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl space-y-6 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-light-green text-green">
               <Icon size={44} className="animate-bounce" />
            </div>

            <div className="space-y-2">
               <h2 className="text-2xl font-extrabold text-primary">{title}</h2>
               <p className="text-sm text-secondary leading-relaxed">{message}</p>
            </div>

            <div className="rounded-2xl border border-light-gray bg-field p-4 space-y-2 text-xs text-left">
               {rows.map((row, i) => (
                  <div
                     key={row.label}
                     className={`flex justify-between py-1 ${i < rows.length - 1 ? 'border-b border-light-gray' : ''}`}
                  >
                     <span className="text-secondary">{row.label}:</span>
                     <span className="font-bold text-primary flex items-center gap-1">{row.value}</span>
                  </div>
               ))}
            </div>

            <button
               type="button"
               onClick={onAction}
               className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary hover:bg-selected px-6 py-3.5 text-sm font-bold text-white shadow-lg transition active:scale-95 cursor-pointer"
            >
               <span>{actionLabel}</span>
               <ArrowRight size={16} />
            </button>
         </div>
      </div>
   );
}
