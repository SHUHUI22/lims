import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

// email format and password strength are checked in AuthService, which gives them their own messages
export class RegisterDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   full_name!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   email!: string;

   @IsOptional()
   @IsString()
   contact_number?: string;

   @IsString()
   @IsNotEmpty()
   password!: string;

   @IsOptional()
   @IsString()
   confirm_password?: string;
}
