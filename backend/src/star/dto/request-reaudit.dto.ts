import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class RequestReauditDto {
   @IsString()
   @IsNotEmpty()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @Trim()
   @IsString()
   @IsNotEmpty()
   reaudit_reason: string;
}
