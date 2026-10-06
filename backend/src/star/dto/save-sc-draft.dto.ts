export class SafetyComplianceItemResponseDto {
   sc_item_id: string;
   is_violate: boolean | null;
   evidence_url?: string | null;
   remark?: string | null;
}

export class SaveSafetyComplianceDraftDto {
   lab_id: string;
   cycle_year?: number;
   responses: SafetyComplianceItemResponseDto[];
}
