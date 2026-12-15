import type { AvailabilityResponse } from '../services/booking';

// Equipment charged by sample is booked inside its processing slots, each with a sample capacity.
// Shared by the booking calendar and the Manage Availability calendar, so both show the same.

type ProcessingSlot = NonNullable<AvailabilityResponse['slots']>[number];
type SlotBooking = AvailabilityResponse['bookings'][number];

const atTime = (day: Date, hhmm: string): Date => {
   const d = new Date(day);
   const [h, m] = hhmm.split(':');
   d.setHours(Number(h), Number(m), 0, 0);
   return d;
};

/** The processing slot that fully contains the calendar cell, or undefined (cell is outside every slot). */
export const findProcessingSlot = (
   slots: ProcessingSlot[] | undefined,
   day: Date,
   cellStart: Date,
   cellEnd: Date,
): ProcessingSlot | undefined =>
   slots?.find(
      (s) => cellStart >= atTime(day, s.start_time) && cellEnd <= atTime(day, s.end_time),
   );

/** Samples already booked in a processing slot on that day. */
export const bookedSamplesInSlot = (bookings: SlotBooking[], day: Date, slotId: string): number => {
   const pad = (n: number) => n.toString().padStart(2, '0');
   const dayStr = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
   return bookings
      .filter((b) => b.date === dayStr && b.processing_slot_id === slotId)
      .reduce((sum, b) => sum + (b.num_samples ?? 0), 0);
};
