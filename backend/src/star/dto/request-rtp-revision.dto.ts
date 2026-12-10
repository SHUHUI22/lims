import { IsNotEmpty, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class RequestRtpRevisionDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   revision_remark: string;
}
