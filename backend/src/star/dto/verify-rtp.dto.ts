import { IsNotEmpty, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class VerifyRtpDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   verification_remark: string;
}
