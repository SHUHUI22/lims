import { IsDateString, IsOptional, IsString } from 'class-validator';

export class GetBookingReportDto {
   @IsOptional()
   @IsString()
   faculty_id?: string;

   @IsOptional()
   @IsString()
   lab_id?: string;

   @IsOptional()
   @IsString()
   equipment_id?: string;

   @IsDateString()
   date_from: string;

   @IsDateString()
   date_to: string;
}

