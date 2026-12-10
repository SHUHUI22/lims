import { IsInt, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { Trim } from '../../common/validation/trim.decorator';

export class CreateSurveyQuestionDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   section!: string;

   @Trim()
   @IsString()
   @IsNotEmpty()
   description!: string;

   @IsOptional()
   @IsInt()
   display_order?: number;
}

// every field is optional, but one that is sent must not be empty
export class UpdateSurveyQuestionDto {
   @IsOptional()
   @Trim()
   @IsString()
   @IsNotEmpty()
   section?: string;

   @IsOptional()
   @Trim()
   @IsString()
   @IsNotEmpty()
   description?: string;

   @IsOptional()
   @IsInt()
   display_order?: number;
}

// each rating is checked (present, in range) by SurveysService against the active questions
export class SubmitSurveyDto {
   @IsString()
   @IsNotEmpty()
   booking_id!: string;

   @Trim()
   @IsOptional()
   @IsString()
   comment?: string | null;

   @IsObject()
   ratings!: Record<string, number>;
}
