import { IsArray, IsIn, IsNumber, IsOptional, IsString, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';

export const AUDIT_RESPONSES = ['YES', 'NO', 'N/A'] as const;

// one answer; null audit_response means not answered yet
export class SelfAuditItemResponseDto {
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

export class SaveSelfAuditDraftDto {
   @IsUUID()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   @ValidateNested({ each: true })
   @Type(() => SelfAuditItemResponseDto)
   responses: SelfAuditItemResponseDto[];
}
