import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

// shape of one answer; the items are checked by StarService, not by the validation pipe
export class SafetyComplianceItemResponseDto {
   sc_item_id: string;
   is_violate: boolean | null;
   evidence_url?: string | null;
   remark?: string | null;
}

export class SaveSafetyComplianceDraftDto {
   @IsString()
   @IsNotEmpty()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   responses: SafetyComplianceItemResponseDto[];
}
