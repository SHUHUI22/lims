import { AcademicPeriodType, AcademicPeriodStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class UpdateAcademicPeriodDto {
   @Trim()
   @IsString()
   @IsOptional()
   period_name?: string;

   @IsEnum(AcademicPeriodType)
   @IsOptional()
   period_type?: AcademicPeriodType;

   @IsDateString()
   @IsOptional()
   start_date?: string;

   @IsDateString()
   @IsOptional()
   end_date?: string;

   @IsEnum(AcademicPeriodStatus)
   @IsOptional()
   status?: AcademicPeriodStatus;
}
