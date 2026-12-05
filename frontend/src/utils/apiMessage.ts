import type { TFunction } from 'i18next';
import i18n from '../i18n';

/**
 * Backend responses carry a `code` (e.g. `lab_not_found`, `booking_submitted`).
 * Each code is translated under the `api.*` namespace in en.json / bm.json.
 */

/** Returns `api.<code>` if that translation exists, otherwise null. */
export function apiCodeKey(code: unknown): string | null {
   if (typeof code !== 'string' || !code) return null;
   const key = `api.${code}`;
   return i18n.exists(key) ? key : null;
}

/** Reads the backend `code` from an axios error (or response). */
export function getApiCode(errOrRes: unknown): string | undefined {
   const anyErr = errOrRes as { response?: { data?: { code?: unknown } }; data?: { code?: unknown } };
   const code = anyErr?.response?.data?.code ?? anyErr?.data?.code;
   return typeof code === 'string' ? code : undefined;
}

/**
 * Translated message for a failed request: the backend code's `api.*` text,
 * or `fallbackKey` when the code is missing/unknown.
 */
export function getApiErrorMessage(
   t: TFunction,
   err: unknown,
   fallbackKey: string,
   params?: Record<string, unknown>
): string {
   const key = apiCodeKey(getApiCode(err));
   return key ? t(key, params) : t(fallbackKey, params);
}
