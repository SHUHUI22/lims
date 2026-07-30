import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateCreditRuleDto {
   @IsString()
   @IsNotEmpty()
   user_category!: string;

   @IsNumber()
   @Min(0)
   max_credit_limit!: number;

   @IsEnum(['semester', 'academic_year', 'study_period'])
   validity_type!: 'semester' | 'academic_year' | 'study_period';

   @IsInt()
   @Min(0)
   max_application!: number;

   @IsOptional()
   @IsInt()
   @Min(0)
   max_lifetime_grants?: number | null;
}
