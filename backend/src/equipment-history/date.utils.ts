/** Serialize a Date object to a YYYY-MM-DD string. */
export const toDateString = (date: Date): string => date.toISOString().split('T')[0];
