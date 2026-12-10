import { IsArray, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { SafetyComplianceItemResponseDto } from './save-sc-draft.dto';

export class SubmitSafetyComplianceDto {
   @IsString()
   @IsNotEmpty()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   responses: SafetyComplianceItemResponseDto[];
}
