import { IsEmail, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCreditApplicationDto {
   @IsString()
   @IsNotEmpty()
   @MaxLength(255)
   project_title: string;

   @IsNumber({ maxDecimalPlaces: 2 })
   @IsPositive()
   @Type(() => Number)
   requested_amount: number;

   @IsString()
   @IsNotEmpty()
   justification: string;

   @IsString()
   @IsOptional()
   supervisor_name?: string;

   @IsEmail()
   @IsOptional()
   supervisor_email?: string;
}
