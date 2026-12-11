import { IsDateString, IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class SaveRtpPlanDto {
   @Trim()
   @IsOptional()
   @IsString()
   issue_description?: string;

   @Trim()
   @IsOptional()
   @IsString()
   corrective_action?: string;

   // empty clears the person in charge
   @ValidateIf((o: SaveRtpPlanDto) => Boolean(o.responsible_user_id))
   @IsUUID()
   responsible_user_id?: string;

   @IsOptional()
   @IsDateString()
   target_date?: string;
}
