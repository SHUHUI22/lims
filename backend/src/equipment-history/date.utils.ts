import { BadRequestException } from '@nestjs/common';

/** Serialize a Date object to a YYYY-MM-DD string. */
export const toDateString = (date: Date): string => date.toISOString().split('T')[0];

/** Throws a 400 with `code` when `later` is a day before `earlier` (both given); the same day is allowed. */
export function assertNotBefore(later: string | null | undefined, earlier: string | null | undefined, code: string): void {
   if (later && earlier && toDateString(new Date(later)) < toDateString(new Date(earlier))) {
      throw new BadRequestException({ code });
   }
}
