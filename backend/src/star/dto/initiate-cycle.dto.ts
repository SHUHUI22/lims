import { IsInt, IsOptional } from 'class-validator';

// the cycle year defaults to the current year when not sent
export class InitiateCycleDto {
   @IsOptional()
   @IsInt()
   year?: number;
}
