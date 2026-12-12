import { useTranslation } from 'react-i18next';

type Props = {
   snapshots: { history_id?: string | null; attempt: number }[];
   selected: number | null;
   onSelect: (attempt: number) => void;
};

/** Tab bar under the header of the archived-attempt popups, one tab per archived attempt. */
export function ArchivedAttemptTabs({ snapshots, selected, onSelect }: Props) {
   const { t } = useTranslation();
   if (snapshots.length === 0) return null;

   return (
      <div className="px-6 py-2.5 bg-primary/5 border-b border-light-gray/80 flex items-center gap-3 shrink-0 overflow-x-auto">
         <span className="text-xs font-bold text-secondary tracking-wider shrink-0">
            {t('star.common.select_attempt', 'Archived Attempts')}:
         </span>
         <div className="flex items-center gap-1.5 bg-field p-1 rounded-xl border border-light-gray/60 shrink-0">
            {snapshots.map((snap) => (
               <button
                  key={snap.history_id || snap.attempt}
                  type="button"
                  onClick={() => onSelect(snap.attempt)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                     selected === snap.attempt
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-secondary hover:text-primary hover:bg-white/80'
                  }`}
               >
                  {t('star.common.attempt', 'Attempt')} {snap.attempt}
               </button>
            ))}
         </div>
      </div>
   );
}

export default ArchivedAttemptTabs;
