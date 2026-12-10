import { Transform } from 'class-transformer';

// trims a text value before it is validated, so "   " counts as empty for @IsNotEmpty
// (do not use on passwords)
export const Trim = () =>
   Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
