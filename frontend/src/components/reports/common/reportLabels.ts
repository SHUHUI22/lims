import type { TFunction } from 'i18next';
import { ENGLISH_MONTHS_SHORT, MALAY_MONTHS_SHORT, isMalayLanguage } from '../../../utils/dateUtils';

/**
 * The reports API sends chart labels in English next to a code (`type`, `status`,
 * `key` or `section`). Each code maps to the translation shown instead.
 */
const LABEL_KEYS: Record<string, string> = {
   // charging type
   TIME: 'equipment.common.per_hour',
   SAMPLE: 'equipment.common.per_sample',
   // equipment status
   ACTIVE: 'common.active',
   MAINTENANCE: 'reports.equipment.status_under_maintenance',
   CALIBRATION: 'reports.equipment.status_under_calibration',
   IN_BREAKDOWN: 'equipment.common.breakdown',
   // maintenance type
   PREVENTIVE: 'equipment.maintenance.preventive',
   CORRECTIVE: 'equipment.maintenance.corrective',
   // user type
   UG_STUDENT: 'dashboard.undergraduate',
   PG_COURSEWORK_STUDENT: 'dashboard.postgraduate_coursework',
   PG_RESEARCH_STUDENT: 'dashboard.postgraduate_research',
   STAFF: 'roles.staff',
   EXTERNAL_USER: 'roles.external_user',
   // credit utilisation
   GRANTED: 'reports.credit_revenue.ratio_granted',
   CONSUMED: 'reports.credit_revenue.ratio_consumed',
   REMAINING_ACTIVE: 'reports.credit_revenue.ratio_remaining_active',
   EXPIRED: 'common.status_expired',
   // STAR status chart
   SAFETY_COMPLIANCE: 'star.stages.stage_1_name',
   SELF_AUDIT: 'star.stages.stage_2_name',
   VERIFICATION_AUDIT: 'star.stages.stage_3_name',
   COMMITTEE_DECISION: 'star.stages.stage_4_name',
   COMPLETED: 'common.status_completed',
   NOT_STARTED: 'common.not_started',
   // booking ranking
   LABORATORIES: 'reports.booking.most_booked_laboratories',
   EQUIPMENT: 'reports.booking.most_booked_equipment',
};

/** Translated label for a reports API code, or `fallback` (the API's English text) if unknown. */
export const reportLabel = (t: TFunction, code: unknown, fallback = ''): string => {
   const key = typeof code === 'string' ? LABEL_KEYS[code] : undefined;
   return key ? t(key) : fallback || (typeof code === 'string' ? code : '');
};

/** A month label from the reports API ("Nov 2026", "Sept 2026") in the given language (defaults to the active one). */
export const formatMonthLabel = (label: string, lang?: string): string => {
   const m = /^([A-Za-z]{3,4}) (\d{4})$/.exec((label ?? '').trim());
   if (!m) return label;
   const idx = ENGLISH_MONTHS_SHORT.findIndex((x) => x.toLowerCase() === m[1].slice(0, 3).toLowerCase());
   if (idx < 0) return label;
   return `${(isMalayLanguage(lang) ? MALAY_MONTHS_SHORT : ENGLISH_MONTHS_SHORT)[idx]} ${m[2]}`;
};

/** Chart rows with `month` in the given language (defaults to the active one). */
export const localizeMonths = <T extends { month: string }>(rows: T[] | undefined, lang?: string): T[] =>
   (rows ?? []).map((r) => ({ ...r, month: formatMonthLabel(r.month, lang) }));

/** Chart rows with `name` translated from the code in `codeField`. */
export const localizeNames = <T extends { name: string }>(t: TFunction, rows: T[] | undefined, codeField: keyof T): T[] =>
   (rows ?? []).map((r) => ({ ...r, name: reportLabel(t, r[codeField], r.name) }));

/** Credit balance user category text the reports API sends (no code), mapped to its translation. */
const CREDIT_USER_CATEGORY_KEYS: Record<string, string> = {
   Undergraduate: 'dashboard.undergraduate',
   'PG Coursework': 'dashboard.postgraduate_coursework',
   'PG Research': 'dashboard.postgraduate_research',
   Staff: 'roles.staff',
   Other: 'reports.credit_revenue.category_other',
};

/** Credit balance user category in the active language, or the API text if unknown. */
export const creditUserCategoryLabel = (t: TFunction, category: string): string => {
   const key = CREDIT_USER_CATEGORY_KEYS[category];
   return key ? t(key) : category;
};

/** STAR stage / status text the reports API sends (no code), mapped to its translation. */
const STAR_STATUS_KEYS: Record<string, string> = {
   'Not Started': 'common.not_started',
   Completed: 'common.status_completed',
   Expired: 'common.status_expired',
   'Stage 1: Safety Compliance': 'star.stages.stage_1_safety_compliance',
   'Stage 2: 10-Element Audit': 'star.stages.stage_2_self_audit',
   'Stage 3: Audit Verification': 'star.stages.stage_3_audit_verification',
   'Stage 4: Committee Decision': 'star.stages.stage_4_committee_decision',
};

/** STAR current stage / status in the active language, or the API text if unknown. */
export const starStatusLabel = (t: TFunction, status: string): string => {
   const key = STAR_STATUS_KEYS[status];
   return key ? t(key) : status;
};

/** STAR element name by element code (A–J), or the API name if there is no translation. */
export const starElementName = (t: TFunction, code: string, fallback: string): string =>
   t(`star.elements.${(code || '').toLowerCase()}_name`, { defaultValue: fallback });

/** Committee decision by its code, or the API label. */
export const starDecisionLabel = (
   t: TFunction,
   decision: string | null | undefined,
   fallback: string | null | undefined
): string =>
   decision === 'AWARD_AS_PROPOSED'
      ? t('star.committee.award_as_proposed')
      : decision === 'CHANGE_STAR_RATING'
        ? t('star.committee.change_star_rating')
        : fallback || '';

/** Safety compliance item text in the active language (`sc_item` is Malay, `sc_item_en` English). */
export const scItemText = (item: { sc_item?: string | null; sc_item_en?: string | null }, lang?: string): string =>
   (isMalayLanguage(lang) ? item.sc_item || item.sc_item_en : item.sc_item_en || item.sc_item) || '';
