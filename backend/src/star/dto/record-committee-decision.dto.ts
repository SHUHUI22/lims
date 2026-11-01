import { IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUrl, Max, Min } from 'class-validator';

export class RecordCommitteeDecisionDto {
   @IsString()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsIn(['AWARD_AS_PROPOSED', 'CHANGE_STAR_RATING'])
   decision: 'AWARD_AS_PROPOSED' | 'CHANGE_STAR_RATING';

   @IsOptional()
   @IsNumber()
   @Min(1)
   @Max(6)
   awarded_star?: number;

   @IsDateString()
   meeting_date: string;

   @IsOptional()
   @IsString()
   meeting_minutes?: string;

   @IsOptional()
   @IsString()
   remarks?: string;
}
