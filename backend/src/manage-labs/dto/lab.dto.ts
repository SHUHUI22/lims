import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateLabDto {
   @IsString()
   @IsNotEmpty()
   faculty_id!: string;

   @IsString()
   @IsNotEmpty()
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
   @IsString()
   @IsNotEmpty()
   faculty_id?: string;

   @IsOptional()
   @IsString()
   @IsNotEmpty()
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
