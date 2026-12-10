import axios from 'axios';
import type { TFunction } from 'i18next';
import i18n from '../i18n';

/**
 * Backend responses carry a `code` (e.g. `lab_not_found`, `booking_submitted`).
 * Each code is translated under the `api.*` namespace in en.json / bm.json.
 *
 * When the request never got a response, the code is `network_error`.
 */

/**
 * Generic codes the backend gives an error that was thrown without its own code.
 * They say less than the screen's own fallback message, so the fallback is shown instead.
 */
const FALLBACK_FIRST_CODES = new Set(['bad_request', 'unauthorized', 'not_found', 'conflict']);

/** Returns `api.<code>` if that translation exists, otherwise null. */
export function apiCodeKey(code: unknown): string | null {
   if (typeof code !== 'string' || !code) return null;
   const key = `api.${code}`;
   return i18n.exists(key) ? key : null;
}

/** Reads the backend `code` from an axios error (or response); `network_error` when there was no response. */
export function getApiCode(errOrRes: unknown): string | undefined {
   if (axios.isAxiosError(errOrRes) && !errOrRes.response && !axios.isCancel(errOrRes)) {
      return 'network_error';
   }
   const anyErr = errOrRes as { response?: { data?: { code?: unknown } }; data?: { code?: unknown } };
   const code = anyErr?.response?.data?.code ?? anyErr?.data?.code;
   return typeof code === 'string' ? code : undefined;
}

/** The `api.<code>` key of a response or error, or `fallbackKey` when the code has no translation. */
export function getApiKey(errOrRes: unknown, fallbackKey: string): string {
   return apiCodeKey(getApiCode(errOrRes)) ?? fallbackKey;
}

/** Reads the backend `params` (values for the code's message, e.g. `{ count: 3 }`). */
export function getApiParams(errOrRes: unknown): Record<string, unknown> {
   const anyErr = errOrRes as { response?: { data?: { params?: unknown } }; data?: { params?: unknown } };
   const params = anyErr?.response?.data?.params ?? anyErr?.data?.params;
   return params && typeof params === 'object' ? (params as Record<string, unknown>) : {};
}

/**
 * A message kept as its translation key, so it is translated when shown and
 * follows a language change. Keep this in state for errors that stay on screen.
 */
export type ErrorText = { key: string; params?: Record<string, unknown> };

/**
 * Which message to show for a failed request: the backend code's `api.*` key
 * (with the backend `params`), or `fallbackKey` when the code is missing,
 * unknown or one of the generic FALLBACK_FIRST_CODES.
 */
export function getApiErrorText(err: unknown, fallbackKey: string, params?: Record<string, unknown>): ErrorText {
   const code = getApiCode(err);
   const key = code && !FALLBACK_FIRST_CODES.has(code) ? apiCodeKey(code) : null;
   return key ? { key, params: { ...getApiParams(err), ...params } } : { key: fallbackKey, params };
}

/**
 * The server could not be reached or failed as a whole: every request on the page
 * will fail the same way, so one page-level message is better than one per section.
 */
export function isServerUnavailable(error: ErrorText | null | undefined): boolean {
   return !!error && SERVER_UNAVAILABLE_CODES.some((code) => error.key === `api.${code}`);
}

const SERVER_UNAVAILABLE_CODES = ['network_error', 'internal_error'];

/**
 * Title for an error popup: "Error" when the server could not be reached or failed,
 * so that case always looks the same; otherwise the action's own title (e.g. "Booking Failed").
 */
export function getApiErrorTitle(t: TFunction, err: unknown, title: string): string {
   const code = getApiCode(err);
   return code && SERVER_UNAVAILABLE_CODES.includes(code) ? t('common.error') : title;
}

/** Translates a message given as text or as an ErrorText. */
export function errorTextToString(t: TFunction, message: string | ErrorText): string {
   return typeof message === 'string' ? message : t(message.key, message.params);
}

/** Translated message for a failed request, see getApiErrorText. */
export function getApiErrorMessage(
   t: TFunction,
   err: unknown,
   fallbackKey: string,
   params?: Record<string, unknown>
): string {
   return errorTextToString(t, getApiErrorText(err, fallbackKey, params));
}

/**
 * Same as getApiErrorMessage, using the shared i18n instance instead of a `t`
 * from useTranslation: for data-loading hooks, so `t` need not be a dependency.
 */
export function apiErrorMessage(err: unknown, fallbackKey: string, params?: Record<string, unknown>): string {
   return getApiErrorMessage(i18n.t, err, fallbackKey, params);
}
