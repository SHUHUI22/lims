import { IsOptional, IsString } from 'class-validator';

export class AssignAuditorDto {
   @IsOptional()
   @IsString()
   auditor_user_id?: string | null;
}
