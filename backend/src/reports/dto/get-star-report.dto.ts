import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID } from 'class-validator';

export class GetStarReportDto {
   @IsOptional()
   @IsUUID()
   faculty_id?: string;

   @IsOptional()
   @IsUUID()
   lab_id?: string;

   @IsOptional()
   @Type(() => Number)
   @IsInt()
   cycle_year?: number;
}

