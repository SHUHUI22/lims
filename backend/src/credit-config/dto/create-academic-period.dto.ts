import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class CreateAcademicPeriodDto {
   @IsString()
   @IsNotEmpty()
   period_name!: string;

   @IsEnum(['SEMESTER', 'ACADEMIC_YEAR'])
   @IsNotEmpty()
   period_type!: 'SEMESTER' | 'ACADEMIC_YEAR';

   @IsString()
   @IsNotEmpty()
   start_date!: string;

   @IsString()
   @IsNotEmpty()
   end_date!: string;

   @IsEnum(['UPCOMING', 'ACTIVE', 'PASSED'])
   @IsNotEmpty()
   status!: 'UPCOMING' | 'ACTIVE' | 'PASSED';
}
