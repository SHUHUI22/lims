import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class RequestReauditDto {
   @IsString()
   @IsNotEmpty()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsString()
   @IsNotEmpty()
   reaudit_reason: string;
}
