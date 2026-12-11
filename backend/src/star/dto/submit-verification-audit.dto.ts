import { IsArray, IsOptional, IsNumber, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { VerificationAuditItemResponseDto } from './save-verification-audit-draft.dto';

export class SubmitVerificationAuditDto {
   @IsUUID()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   @ValidateNested({ each: true })
   @Type(() => VerificationAuditItemResponseDto)
   responses: VerificationAuditItemResponseDto[];
}
