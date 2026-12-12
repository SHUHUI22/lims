/**
 * Shared look of form fields. A field fills the width it is given (w-full): the layout,
 * e.g. two fields side by side, comes from the grid or flex wrapper around it.
 * Placeholder colour and the greyed-out disabled look are included.
 * Add only what a field needs on top, e.g. `${TEXTAREA_CLASS} min-h-[90px]`.
 */

/** Label above a form field. */
export const FIELD_LABEL_CLASS = 'text-xs font-semibold text-secondary';

const FIELD_BASE =
   'w-full rounded-xl border border-light-gray bg-white py-3 text-primary text-sm font-medium transition placeholder:text-secondary/60 focus:border-primary focus:outline-none disabled:bg-field disabled:cursor-not-allowed';

/** Text and number boxes. */
export const INPUT_CLASS = `${FIELD_BASE} px-4`;

/** Date boxes: a pointer cursor and a slightly larger calendar icon. */
export const DATE_INPUT_CLASS = `${INPUT_CLASS} cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:scale-110`;

/** Search boxes with an icon on the left and a clear button on the right. */
export const SEARCH_INPUT_CLASS = `${FIELD_BASE} pl-10 pr-10`;

/** Multi-line boxes. */
export const TEXTAREA_CLASS = `${INPUT_CLASS} resize-none`;

/** Dropdowns: the arrow is drawn by the page, so the browser's own is hidden. */
export const SELECT_CLASS = `${FIELD_BASE} appearance-none cursor-pointer pl-4 pr-10`;

/** Search box in a filter bar above a list (smaller than a form field). */
export const FILTER_INPUT_CLASS =
   'w-full rounded-xl border border-light-gray bg-white pl-10 pr-4 py-2.5 text-xs shadow-2xs placeholder:text-secondary/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';

/** Dropdown in a filter bar above a list: sized to its content so several fit in one bar. */
export const FILTER_SELECT_CLASS =
   'appearance-none cursor-pointer rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2.5 text-xs font-semibold text-primary shadow-2xs focus:border-primary focus:outline-none';

/** Read-only boxes showing pre-filled details that cannot be edited. */
export const READONLY_INPUT_CLASS =
   'w-full rounded-xl border border-light-gray bg-field px-4 py-3 text-primary text-sm font-medium cursor-not-allowed focus:outline-none';

/** Smaller search box in the STAR filter bars. */
export const COMPACT_FILTER_INPUT_CLASS =
   'w-full rounded-xl border border-light-gray bg-white pl-9 pr-4 py-2 text-primary text-xs transition focus:border-primary focus:outline-none';

/** Smaller dropdown in the STAR filter bars. */
export const COMPACT_FILTER_SELECT_CLASS =
   'w-full appearance-none cursor-pointer rounded-xl border border-light-gray bg-white pl-3 pr-8 py-2 text-primary text-xs font-medium transition focus:border-primary focus:outline-none';
