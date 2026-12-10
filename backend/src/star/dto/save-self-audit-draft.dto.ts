import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

// shape of one answer; the items are checked by StarService, not by the validation pipe
export class SelfAuditItemResponseDto {
   checklist_item_id: string;
   audit_response?: 'YES' | 'NO' | 'N/A' | null;
   audit_evidence_url?: any; // JSON array of uploaded files [{ file_url, original_name }]
   remark?: string | null;
}

export class SaveSelfAuditDraftDto {
   @IsString()
   @IsNotEmpty()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   responses: SelfAuditItemResponseDto[];
}
