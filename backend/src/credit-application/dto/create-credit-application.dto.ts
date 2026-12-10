import { IsEmail, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateCreditApplicationDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   @MaxLength(255)
   project_title: string;

   @IsNumber({ maxDecimalPlaces: 2 })
   @IsPositive()
   @Type(() => Number)
   requested_amount: number;

   @Trim()
   @IsString()
   @IsNotEmpty()
   justification: string;

   @Trim()
   @IsString()
   @IsOptional()
   supervisor_name?: string;

   @Trim()
   @IsEmail()
   @IsOptional()
   supervisor_email?: string;
}
