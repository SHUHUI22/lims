import { X } from 'lucide-react';
import { useModalDismiss } from '../hooks/useModalDismiss';

type ImagePreviewModalProps = {
   open: boolean;
   src: string;
   alt: string;
   title: string;
   onClose: () => void;
   zIndex?: string;
};

export default function ImagePreviewModal({
   open,
   src,
   alt,
   title,
   onClose,
   zIndex = 'z-[110]',
}: ImagePreviewModalProps) {
   const { layerProps } = useModalDismiss({ open, onClose });

   if (!open) return null;

   return (
      <div
         {...layerProps}
         className={`fixed inset-0 ${zIndex} flex items-center justify-center bg-slate-950/75 px-4`}
         role="presentation"
      >
         <div
            className="relative w-full max-w-2xl rounded-2xl bg-white p-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={title}
         >
            <div className="mb-3 flex items-center justify-between gap-4">
               <h3 className="text-lg font-semibold text-primary">{title}</h3>

               <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-light-gray p-2 text-primary transition hover:bg-red active:scale-95 cursor-pointer"
                  aria-label={title}
               >
                  <X size={18} />
               </button>
            </div>

            <div className="flex min-h-[14rem] items-center justify-center overflow-hidden rounded-2xl border border-light-gray bg-field p-3">
               <img src={src} alt={alt} className="max-h-[60vh] w-auto max-w-full object-contain" />
            </div>
         </div>
      </div>
   );
}
