import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateLabDto {
   @IsUUID()
   faculty_id!: string;

   @IsUUID()
   department_id!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   lab_name!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   location!: string;
}

// every field is optional, but one that is sent must not be empty
export class UpdateLabDto {
   @IsOptional()
   @IsUUID()
   faculty_id?: string;

   @IsOptional()
   @IsUUID()
   department_id?: string;

   @IsOptional()
   @Trim()
   @IsString()
   @IsNotEmpty()
   lab_name?: string;

   @IsOptional()
   @Trim()
   @IsString()
   @IsNotEmpty()
   location?: string;
}
