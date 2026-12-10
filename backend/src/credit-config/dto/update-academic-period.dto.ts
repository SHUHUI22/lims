import { AcademicPeriodType, AcademicPeriodStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class UpdateAcademicPeriodDto {
   @Trim()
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
