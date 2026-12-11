import { IsArray, IsIn, IsOptional, IsString, IsNumber, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { AUDIT_RESPONSES } from './save-self-audit-draft.dto';

// one answer; null audit_response means not answered yet
export class VerificationAuditItemResponseDto {
   @IsUUID()
   checklist_item_id: string;

   @IsOptional()
   @IsIn(AUDIT_RESPONSES)
   audit_response?: (typeof AUDIT_RESPONSES)[number] | null;

   // uploaded files [{ file_url, original_name }]
   @IsOptional()
   @IsArray()
   audit_evidence_url?: any;

   @IsOptional()
   @IsString()
   remark?: string | null;
}

export class SaveVerificationAuditDraftDto {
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
