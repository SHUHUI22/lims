import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import StatusModal from '../components/StatusModal';
import { errorTextToString, getApiErrorText, isServerUnavailable, type ErrorText } from '../utils/apiMessage';

type Popup = { titleKey: string; message: ErrorText };

/**
 * The error popup for a failed action (save, submit, upload, delete) and for an
 * action that is not allowed. Render `errorPopup` once in the component.
 *
 * The title is "Error" when the server could not be reached, otherwise the given title.
 * Text is translated when shown, so it follows a language change.
 */
export function useErrorPopup() {
   const { t } = useTranslation();
   const [popup, setPopup] = useState<Popup | null>(null);

   /** A request failed: message from the backend code, or `fallbackKey`. */
   const showActionError = useCallback((err: unknown, titleKey: string, fallbackKey: string) => {
      setPopup({ titleKey, message: getApiErrorText(err, fallbackKey) });
   }, []);

   /** A message that is not a failed request, e.g. "past slots cannot be edited". */
   const showErrorMessage = useCallback((titleKey: string, messageKey: string, params?: Record<string, unknown>) => {
      setPopup({ titleKey, message: { key: messageKey, params } });
   }, []);

   const errorPopup = (
      <StatusModal
         open={popup !== null}
         type="error"
         title={popup ? (isServerUnavailable(popup.message) ? t('common.error') : t(popup.titleKey)) : ''}
         message={popup ? errorTextToString(t, popup.message) : ''}
         onClose={() => setPopup(null)}
      />
   );

   return { showActionError, showErrorMessage, errorPopup };
}
