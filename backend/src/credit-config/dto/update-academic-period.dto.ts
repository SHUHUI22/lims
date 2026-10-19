import { AcademicPeriodType, AcademicPeriodStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class UpdateAcademicPeriodDto {
   @IsString()
   @IsOptional()
   period_name?: string;

   @IsEnum(AcademicPeriodType)
   @IsOptional()
   period_type?: AcademicPeriodType;

   @IsString()
   @IsOptional()
   start_date?: string;

   @IsString()
   @IsOptional()
   end_date?: string;

   @IsEnum(AcademicPeriodStatus)
   @IsOptional()
   status?: AcademicPeriodStatus;
}
