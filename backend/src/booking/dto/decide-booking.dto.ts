import { IsIn, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

// a remark is needed only when rejecting; BookingService checks that
export class DecideBookingDto {
   @IsIn(['APPROVE', 'REJECT'])
   action!: 'APPROVE' | 'REJECT';

   @Trim()
   @IsOptional()
   @IsString()
   remark?: string;
}
