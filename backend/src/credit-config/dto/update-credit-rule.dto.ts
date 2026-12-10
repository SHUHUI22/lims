import { CreditValidityType } from '@prisma/client';
import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class UpdateCreditRuleDto {
   @Trim()
   @IsString()
   @IsOptional()
   user_category?: string;

   @IsNumber()
   @Min(0)
   @IsOptional()
   max_credit_limit?: number;

   @IsEnum(CreditValidityType)
   @IsOptional()
   validity_type?: CreditValidityType;

   @IsInt()
   @Min(0)
   @IsOptional()
   max_application?: number;

   @IsOptional()
   @IsInt()
   @Min(0)
   max_lifetime_grants?: number | null;
}
