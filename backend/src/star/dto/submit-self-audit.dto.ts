import { IsArray, IsNumber, IsOptional, ValidateNested, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { SelfAuditItemResponseDto } from './save-self-audit-draft.dto';

export class SubmitSelfAuditDto {
   @IsUUID()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsArray()
   @ValidateNested({ each: true })
   @Type(() => SelfAuditItemResponseDto)
   responses: SelfAuditItemResponseDto[];
}
