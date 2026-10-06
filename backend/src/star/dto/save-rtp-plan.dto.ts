import { IsDateString, IsOptional, IsString } from 'class-validator';

export class SaveRtpPlanDto {
   @IsOptional()
   @IsString()
   issue_description?: string;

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
