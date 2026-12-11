import { IsArray, IsNumber, IsOptional, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { SafetyComplianceItemResponseDto } from './save-sc-draft.dto';

export class SubmitSafetyComplianceDto {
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
