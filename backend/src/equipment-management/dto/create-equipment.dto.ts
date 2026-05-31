import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { EquipmentStatus } from '@prisma/client';

export class CreateEquipmentDto {
   @IsString()
   @IsNotEmpty()
   equipment_name!: string;

   @IsString()
   @IsNotEmpty()
   tag_number!: string;

   @IsString()
   @IsNotEmpty()
   category!: string;

   @IsString()
   @IsNotEmpty()
   lab_location!: string;

   @IsEnum(EquipmentStatus)
   @IsOptional()
   status?: EquipmentStatus;

   @IsDateString()
   @IsOptional()
   purchase_date?: string;

   @IsString()
   @IsOptional()
   purchase_value?: string;

   @IsString()
   @IsOptional()
   serial_number?: string;

   @IsString()
   @IsOptional()
   max_hours_slot?: string;

   @IsString()
   @IsOptional()
   rate_hour_internal?: string;

   @IsString()
   @IsOptional()
   rate_hour_external?: string;

   @IsString()
   @IsOptional()
   responsible_staff?: string;

   @IsString()
   @IsOptional()
   item_description?: string;
}
