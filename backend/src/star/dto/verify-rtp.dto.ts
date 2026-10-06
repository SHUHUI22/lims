import { IsNotEmpty, IsString } from 'class-validator';

export class VerifyRtpDto {
   @IsNotEmpty({ message: 'Verification remark is required' })
   @IsString()
   verification_remark: string;
}
