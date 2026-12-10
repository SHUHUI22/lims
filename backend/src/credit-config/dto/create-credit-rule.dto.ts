import { CreditValidityType } from '@prisma/client';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateCreditRuleDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   user_category!: string;

   @IsNumber()
   @Min(0)
   max_credit_limit!: number;

   @IsEnum(CreditValidityType)
   validity_type!: CreditValidityType;

   @IsInt()
   @Min(0)
   max_application!: number;

   @IsOptional()
   @IsInt()
   @Min(0)
   max_lifetime_grants?: number | null;
}
