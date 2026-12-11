import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import StatusModal from '../components/StatusModal';

type Popup = { titleKey: string; messageKey: string; onClose?: () => void };

/**
 * The success popup after an action whose result is not visible on screen
 * (e.g. a booking submitted). Render `successPopup` once in the component.
 *
 * Text is translated when shown, so it follows a language change.
 */
export function useSuccessPopup() {
   const { t } = useTranslation();
   const [popup, setPopup] = useState<Popup | null>(null);

   /** `onClose` runs after the user closes the popup, e.g. to reload or leave the page. */
   const showSuccess = useCallback((titleKey: string, messageKey: string, onClose?: () => void) => {
      setPopup({ titleKey, messageKey, onClose });
   }, []);

   const successPopup = (
      <StatusModal
         open={popup !== null}
         type="success"
         title={popup ? t(popup.titleKey) : ''}
         message={popup ? t(popup.messageKey) : ''}
         onClose={() => {
            const onClose = popup?.onClose;
            setPopup(null);
            onClose?.();
         }}
      />
   );

   return { showSuccess, successPopup };
}
