import { IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

// the contact number's format is checked by ProfileService, which gives it its own message
export class UpdateProfileDto {
   // Optional: an empty value clears the contact number
   @Trim()
   @IsOptional()
   @IsString()
   contact_number?: string;
}
