import { IsNotEmpty, IsString } from 'class-validator';

export class RequestRtpRevisionDto {
   @IsNotEmpty({ message: 'Revision remark/reason is required' })
   @IsString()
   revision_remark: string;
}
