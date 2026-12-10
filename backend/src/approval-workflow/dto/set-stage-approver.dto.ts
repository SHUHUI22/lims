import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class SetStageApproverDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   faculty_name: string;

   @Trim()
   @IsString()
   @IsOptional()
   department_name?: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   approver_position_code: string;

   @Trim()
   @IsEmail()
   @IsNotEmpty()
   email: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   full_name: string;

   @IsBoolean()
   @IsOptional()
   is_edit?: boolean;
}
