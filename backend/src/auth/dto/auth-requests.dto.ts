import { IsNotEmpty, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class LoginDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   email!: string;

   @IsString()
   @IsNotEmpty()
   password!: string;
}

export class ForgotPasswordDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   email!: string;
}

export class ResetPasswordDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   token!: string;

   @IsString()
   @IsNotEmpty()
   newPassword!: string;
}

export class PersonaLoginDto {
   @IsString()
   @IsNotEmpty()
   persona_id!: string;
}
