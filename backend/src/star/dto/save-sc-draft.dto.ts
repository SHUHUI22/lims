import { IsArray, IsBoolean, IsNumber, IsOptional, IsString, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';

// one answer; null is_violate means not answered yet
export class SafetyComplianceItemResponseDto {
   @IsUUID()
   sc_item_id: string;

   @IsOptional()
   @IsBoolean()
   is_violate: boolean | null;

   // a path, or JSON text { file_url, original_name }
   @IsOptional()
   @IsString()
   evidence_url?: string | null;

   @IsOptional()
   @IsString()
   remark?: string | null;
}

export class SaveSafetyComplianceDraftDto {
   @IsUUID()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   @ValidateNested({ each: true })
   @Type(() => SafetyComplianceItemResponseDto)
   responses: SafetyComplianceItemResponseDto[];
}
