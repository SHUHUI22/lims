import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ResultClassification } from '@prisma/client';
import { Trim } from '../../common/validation/trim.decorator';

// sent as multipart form data; whether a file or remark is needed depends on the
// classification, which ResultsService checks
export class UploadResultDto {
   @IsString()
   @IsNotEmpty()
   booking_id!: string;

   @IsEnum(ResultClassification)
   classification!: ResultClassification;

   @Trim()
   @IsOptional()
   @IsString()
   remark?: string;
}
