import { IsDateString, IsOptional, IsString } from 'class-validator';

export class GetCreditRevenueReportDto {
   @IsOptional()
   @IsString()
   faculty_id?: string;

   @IsDateString()
   date_from: string;

   @IsDateString()
   date_to: string;
}

