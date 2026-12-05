import type { TFunction } from 'i18next';
import i18n from '../i18n';
import type { NotificationRow } from '../services/notification';

/**
 * Notification text in the active language: `notification.<message_code>` filled
 * with `message_params`, or the stored English `message` when there is no code
 * (older notifications) or no translation for it.
 */
export function notificationMessage(t: TFunction, n: NotificationRow): string {
   const key = n.message_code ? `notification.${n.message_code}` : '';
   if (!key || !i18n.exists(key)) return n.message;
   const params: Record<string, unknown> = { ...(n.message_params ?? {}) };
   // Coded values that are themselves translated
   if (typeof params.workflow === 'string') params.workflow = t(`credit.config.workflow_${params.workflow}_title`);
   if (typeof params.classification === 'string') params.classification = t(`results.common.${params.classification}`);
   return t(key, params);
}
