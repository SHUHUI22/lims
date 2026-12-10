import { IsDateString } from 'class-validator';

// query of GET /equipment-booking/:equipmentId/availability, e.g. ?start_date=2026-09-07&end_date=2026-09-11
export class AvailabilityQueryDto {
   @IsDateString()
   start_date!: string;

   @IsDateString()
   end_date!: string;
}
