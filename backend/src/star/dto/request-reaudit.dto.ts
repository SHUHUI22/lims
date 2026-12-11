import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class RequestReauditDto {
   @IsUUID()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @Trim()
   @IsString()
   @IsNotEmpty()
   reaudit_reason: string;
}
