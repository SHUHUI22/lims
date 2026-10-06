import { SelfAuditItemResponseDto } from './save-self-audit-draft.dto';

export class SubmitSelfAuditDto {
   lab_id: string;
   cycle_year?: number;
   responses: SelfAuditItemResponseDto[];
}
