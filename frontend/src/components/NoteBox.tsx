import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle } from 'lucide-react';

type NoteBoxProps = {
   /** Defaults to a warning triangle. */
   icon?: LucideIcon;
   /** 'lg' when the note is the main content of a page, e.g. why a form is unavailable. */
   size?: 'md' | 'lg';
   /** Extra classes, e.g. print:hidden. */
   className?: string;
   children: ReactNode;
};

/** Pale yellow "please note" box with an icon. */
export default function NoteBox({
   icon: Icon = AlertTriangle,
   size = 'md',
   className = '',
   children,
}: NoteBoxProps) {
   const sizeClass =
      size === 'lg' ? 'p-4 rounded-2xl text-sm font-semibold' : 'p-3.5 rounded-xl text-xs font-medium';

   return (
      <div
         className={`flex items-start gap-2.5 border border-yellow/30 bg-light-yellow/30 text-amber-900 leading-relaxed ${sizeClass} ${className}`}
      >
         <Icon size={size === 'lg' ? 18 : 16} className="shrink-0 text-yellow mt-0.5" />
         <div className="min-w-0 flex-1">{children}</div>
      </div>
   );
}
