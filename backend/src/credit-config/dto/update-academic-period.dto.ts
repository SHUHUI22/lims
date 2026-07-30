import { IsEnum, IsOptional, IsString } from 'class-validator';

export class UpdateAcademicPeriodDto {
   @IsString()
   @IsOptional()
   period_name?: string;

   @IsEnum(['SEMESTER', 'ACADEMIC_YEAR'])
   @IsOptional()
   period_type?: 'SEMESTER' | 'ACADEMIC_YEAR';

   @IsString()
   @IsOptional()
   start_date?: string;

   @IsString()
   @IsOptional()
   end_date?: string;

   @IsEnum(['UPCOMING', 'ACTIVE', 'PASSED'])
   @IsOptional()
   status?: 'UPCOMING' | 'ACTIVE' | 'PASSED';
}
