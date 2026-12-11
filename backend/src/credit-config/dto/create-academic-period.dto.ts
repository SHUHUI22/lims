import { AcademicPeriodType, AcademicPeriodStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateAcademicPeriodDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   period_name!: string;

   @IsEnum(AcademicPeriodType)
   @IsNotEmpty()
   period_type!: AcademicPeriodType;

   @IsDateString()
   @IsNotEmpty()
   start_date!: string;

   @IsDateString()
   @IsNotEmpty()
   end_date!: string;

   @IsEnum(AcademicPeriodStatus)
   @IsNotEmpty()
   status!: AcademicPeriodStatus;
}
