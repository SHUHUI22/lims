import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class GetCreditRevenueReportDto {
   @IsOptional()
   @IsUUID()
   faculty_id?: string;

   @IsDateString()
   date_from: string;

   @IsDateString()
   date_to: string;
}

