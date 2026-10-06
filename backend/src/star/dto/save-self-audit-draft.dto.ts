export class SelfAuditItemResponseDto {
   checklist_item_id: string;
   audit_response?: 'YES' | 'NO' | 'N/A' | null;
   audit_evidence_url?: any; // JSON array of uploaded files [{ file_url, original_name }]
   remark?: string | null;
}

export class SaveSelfAuditDraftDto {
   lab_id: string;
   cycle_year?: number;
   responses: SelfAuditItemResponseDto[];
}
