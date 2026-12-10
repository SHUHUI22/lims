import { AcademicPeriodType, AcademicPeriodStatus } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateAcademicPeriodDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   period_name!: string;

   @IsEnum(AcademicPeriodType)
   @IsNotEmpty()
   period_type!: AcademicPeriodType;

   @IsString()
   @IsNotEmpty()
   start_date!: string;

   @IsString()
   @IsNotEmpty()
   end_date!: string;

   @IsEnum(AcademicPeriodStatus)
   @IsNotEmpty()
   status!: AcademicPeriodStatus;
}
