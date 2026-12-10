import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { SelfAuditItemResponseDto } from './save-self-audit-draft.dto';

export class SubmitSelfAuditDto {
   @IsString()
   @IsNotEmpty()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   responses: SelfAuditItemResponseDto[];
}
