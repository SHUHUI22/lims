import { IsOptional } from 'class-validator';
import type { UmPositionCode, UmUserCategory } from '../data/um-users.mock';

// all filters are optional; @IsOptional keeps them through the validation pipe's whitelist
export class GetUsersFilterDto {
   @IsOptional()
   user_category?: UmUserCategory;

   @IsOptional()
   faculty_name?: string;

   @IsOptional()
   department_name?: string;

   @IsOptional()
   position_code?: UmPositionCode | string;

   @IsOptional()
   search?: string;

   @IsOptional()
   is_active?: boolean;
}
