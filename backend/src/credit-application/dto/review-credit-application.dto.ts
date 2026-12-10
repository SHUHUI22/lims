import { IsEnum, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { Trim } from '../../common/validation/trim.decorator';

export enum ReviewDecision {
   APPROVED = 'APPROVED',
   REJECTED = 'REJECTED',
}

export class ReviewCreditApplicationDto {
   @IsEnum(ReviewDecision)
   decision: ReviewDecision;

   @IsNumber({ maxDecimalPlaces: 2 })
   @IsPositive()
   @IsOptional()
   @Type(() => Number)
   approved_amount?: number;

   @Trim()
   @IsString()
   @IsOptional()
   remarks?: string;
}
