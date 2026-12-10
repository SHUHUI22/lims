import { IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUrl } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class RecordCommitteeDecisionDto {
   @IsString()
   lab_id: string;

   @IsOptional()
   @IsNumber()
   cycle_year?: number;

   @IsIn(['AWARD_AS_PROPOSED', 'CHANGE_STAR_RATING'])
   decision: 'AWARD_AS_PROPOSED' | 'CHANGE_STAR_RATING';

   // The 1-6 range and two decimal places are checked by StarService, which gives its own message
   @IsOptional()
   @IsNumber()
   awarded_star?: number;

   @IsDateString()
   meeting_date: string;

   @Trim()
   @IsOptional()
   @IsString()
   meeting_minutes?: string;

   @Trim()
   @IsOptional()
   @IsString()
   remarks?: string;
}
