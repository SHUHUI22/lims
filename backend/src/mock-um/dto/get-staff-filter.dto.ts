import { IsOptional, IsString } from 'class-validator';

// all filters are optional text; @IsString turns a repeated filter (?search=a&search=b) into a 400
// instead of a server error
export class GetStaffFilterDto {
   @IsOptional()
   @IsString()
   faculty_name?: string;

   @IsOptional()
   @IsString()
   department_name?: string;

   @IsOptional()
   @IsString()
   // a UmPositionCode such as HOD or DEAN
   position_code?: string;

   @IsOptional()
   @IsString()
   search?: string;
}
