import type { TFunction } from 'i18next';

/**
 * A UM position code (e.g. DEPUTY_DEAN_UG) as a title in the active language,
 * or the code in words ("Deputy Dean Ug") when there is no translation for it.
 */
export function positionTitle(t: TFunction, code: string): string {
   const fallback = code
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
   return t(`credit.positions.${code.toLowerCase()}`, { defaultValue: fallback });
}
