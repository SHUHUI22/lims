import { IsDateString, IsOptional, IsString } from 'class-validator';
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

   @IsOptional()
   @IsString()
   responsible_user_id?: string;

   @IsOptional()
   @IsDateString()
   target_date?: string;
}
