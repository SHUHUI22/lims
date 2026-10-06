import { IsDateString, IsOptional, IsString } from 'class-validator';

export class CompleteRtpDto {
   @IsDateString()
   completion_date: string;

   @IsOptional()
   @IsString()
   fix_evidence_url?: string | null;

   @IsOptional()
   @IsString()
   completion_remark?: string | null;
}
