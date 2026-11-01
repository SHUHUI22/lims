import { IsArray, IsOptional, IsString, IsNumber } from 'class-validator';
import { VerificationAuditItemResponseDto } from './save-verification-audit-draft.dto';

export class SubmitVerificationAuditDto {
   @IsString()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   responses: VerificationAuditItemResponseDto[];
}
