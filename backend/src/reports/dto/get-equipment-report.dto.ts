import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class GetEquipmentReportDto {
   @IsOptional()
   @IsUUID()
   faculty_id?: string;

   @IsOptional()
   @IsUUID()
   lab_id?: string;

   @IsOptional()
   @IsUUID()
   equipment_id?: string;

   @IsDateString()
   date_from: string;

   @IsDateString()
   date_to: string;
}

