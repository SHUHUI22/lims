import { useEffect, useRef, type MouseEvent } from 'react';

type Options = {
   open: boolean;
   /** While true (e.g. saving), nothing closes the modal. */
   busy?: boolean;
   onClose: () => void;
};

/**
 * How a form modal closes: Escape closes it; a click on the backdrop closes it only while
 * nothing has been typed, so a stray click does not lose the input; nothing closes it while busy.
 * Spread layerProps on the backdrop and call markDirty from the form's onInput.
 */
export function useModalDismiss({ open, busy = false, onClose }: Options) {
   const layerRef = useRef<HTMLDivElement>(null);
   const dirtyRef = useRef(false);

   // a newly opened modal starts untouched
   useEffect(() => {
      if (open) dirtyRef.current = false;
   }, [open]);

   useEffect(() => {
      if (!open || busy) return;

      const onKeyDown = (e: KeyboardEvent) => {
         if (e.key !== 'Escape') return;
         // only the topmost modal answers, e.g. not a form under a confirm popup
         const layers = document.querySelectorAll('[data-modal-layer]');
         if (layers[layers.length - 1] !== layerRef.current) return;
         onClose();
      };
      document.addEventListener('keydown', onKeyDown);
      return () => document.removeEventListener('keydown', onKeyDown);
   }, [open, busy, onClose]);

   return {
      layerProps: {
         ref: layerRef,
         'data-modal-layer': true,
         onMouseDown: (e: MouseEvent<HTMLDivElement>) => {
            if (e.target === e.currentTarget && !busy && !dirtyRef.current) onClose();
         },
      },
      markDirty: () => {
         dirtyRef.current = true;
      },
   };
}
