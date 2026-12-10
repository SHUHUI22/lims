import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CompleteRtpDto {
   @IsDateString()
   completion_date: string;

   @IsString()
   @IsNotEmpty()
   fix_evidence_url: string;

   @IsOptional()
   @IsString()
   completion_remark?: string | null;
}
