import { IsDateString, IsOptional, IsString } from 'class-validator';

// create and edit send the same fields from the same form
export class BlockedScheduleDto {
   @IsDateString()
   start_time!: string;

   @IsDateString()
   end_time!: string;

   @IsOptional()
   @IsString()
   reason?: string | null;
}
