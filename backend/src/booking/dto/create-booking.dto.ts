import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BookingMethod } from '@prisma/client';

export class CreateBookingDto {
   @IsString()
   @IsNotEmpty()
   equipment_id!: string;

   @IsNotEmpty()
   @IsString()
   date!: string;

   @IsNotEmpty()
   @IsString()
   start_time!: string;

   @IsNotEmpty()
   @IsString()
   end_time!: string;

   @IsEnum(BookingMethod)
   @IsNotEmpty()
   booking_method!: BookingMethod;

   @IsString()
   @IsNotEmpty()
   project_title!: string;

   @IsString()
   @IsOptional()
   supervisor?: string;

   @IsString()
   @IsOptional()
   num_samples?: string;

   @IsString()
   @IsOptional()
   processing_slot_id?: string;

   @IsString()
   @IsOptional()
   clear_supporting_documents?: string;
}
