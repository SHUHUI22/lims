import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString } from 'class-validator';

export class GetStarReportDto {
   @IsOptional()
   @IsString()
   faculty_id?: string;

   @IsOptional()
   @IsString()
   lab_id?: string;

   @IsOptional()
   @Type(() => Number)
   @IsInt()
   cycle_year?: number;
}

