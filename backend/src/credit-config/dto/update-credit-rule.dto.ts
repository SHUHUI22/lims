import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateCreditRuleDto {
   @IsString()
   @IsOptional()
   user_category?: string;

   @IsNumber()
   @Min(0)
   @IsOptional()
   max_credit_limit?: number;

   @IsEnum(['semester', 'academic_year', 'study_period'])
   @IsOptional()
   validity_type?: 'semester' | 'academic_year' | 'study_period';

   @IsInt()
   @Min(0)
   @IsOptional()
   max_application?: number;

   @IsOptional()
   @IsInt()
   @Min(0)
   max_lifetime_grants?: number | null;
}
