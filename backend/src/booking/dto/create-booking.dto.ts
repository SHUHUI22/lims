import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, IsUUID } from 'class-validator';
import { BookingMethod } from '@prisma/client';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateBookingDto {
   @IsUUID()
   equipment_id!: string;

   @IsNotEmpty()
   @IsDateString()
   date!: string;

   @IsNotEmpty()
   @IsDateString()
   start_time!: string;

   @IsNotEmpty()
   @IsDateString()
   end_time!: string;

   @IsEnum(BookingMethod)
   @IsNotEmpty()
   booking_method!: BookingMethod;

   @Trim()
   @IsString()
   @IsNotEmpty()
   @MaxLength(255)
   project_title!: string;

   @Trim()
   @IsString()
   @IsOptional()
   supervisor?: string;

   @IsString()
   @IsOptional()
   num_samples?: string;

   @IsUUID()
   @IsOptional()
   processing_slot_id?: string;

   @IsString()
   @IsOptional()
   clear_supporting_documents?: string;
}
