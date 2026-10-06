import { IsArray, IsOptional, IsString, IsNumber } from 'class-validator';

export class VerificationAuditItemResponseDto {
   @IsString()
   checklist_item_id: string;

   @IsOptional()
   @IsString()
   audit_response?: 'YES' | 'NO' | 'N/A' | null;

   @IsOptional()
   audit_evidence_url?: any; // JSON array of uploaded files [{ file_url, original_name }]

   @IsOptional()
   @IsString()
   remark?: string | null;
}

export class SaveVerificationAuditDraftDto {
   @IsString()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   responses: VerificationAuditItemResponseDto[];
}
