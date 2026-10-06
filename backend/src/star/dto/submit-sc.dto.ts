import { SafetyComplianceItemResponseDto } from './save-sc-draft.dto';

export class SubmitSafetyComplianceDto {
   lab_id: string;
   cycle_year?: number;
   responses: SafetyComplianceItemResponseDto[];
}
