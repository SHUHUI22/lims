import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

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

   @IsNotEmpty()
   @IsString()
   date_from: string;

   @IsNotEmpty()
   @IsString()
   date_to: string;
}

