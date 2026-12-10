import { IsDateString, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

// Edits send the whole record from the same form, so create and update share one DTO.

export class BreakdownRecordDto {
   @IsDateString()
   date_reported!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   issue!: string;

   @IsOptional()
   @IsString()
   action_taken?: string | null;

   @IsOptional()
   @IsDateString()
   resolved_date?: string | null;

   @IsIn(['PENDING', 'RESOLVED'])
   status!: string;
}

export class MaintenanceRecordDto {
   @IsDateString()
   date!: string;

   @IsIn(['PREVENTIVE', 'CORRECTIVE'])
   type!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   performed_by!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   description!: string;

   @IsIn(['COMPLETED', 'SCHEDULED'])
   status!: string;
}

// sent as multipart form data, so every value arrives as text; an empty file_url means "no file"
export class CalibrationRecordDto {
   @IsDateString()
   date!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   calibrated_by!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   certificate_no!: string;

   @IsDateString()
   next_calibration!: string;

   @IsOptional()
   @IsString()
   file_url?: string;
}
