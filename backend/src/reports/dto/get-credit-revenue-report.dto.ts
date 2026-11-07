import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GetCreditRevenueReportDto {
   @IsOptional()
   @IsString()
   faculty_id?: string;

   @IsNotEmpty()
   @IsString()
   date_from: string;

   @IsNotEmpty()
   @IsString()
   date_to: string;
}

