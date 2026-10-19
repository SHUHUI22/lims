import { IsEnum, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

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

   @IsString()
   @IsOptional()
   remarks?: string;
}
