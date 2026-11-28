import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SetStageApproverDto {
   @IsString()
   @IsNotEmpty()
   faculty_name: string;

   @IsString()
   @IsOptional()
   department_name?: string;

   @IsString()
   @IsNotEmpty()
   approver_position_code: string;

   @IsEmail()
   @IsNotEmpty()
   email: string;

   @IsString()
   @IsNotEmpty()
   full_name: string;

   @IsBoolean()
   @IsOptional()
   is_edit?: boolean;
}
